// © 2026 김용현
// 산맥이 비를 만든다: 계절풍과 체라푼지 (사회 ① 20쪽, 26쪽 생각 열기, 28쪽 계절풍)
// 무대: 벵골만에서 티베트고원까지 남북 단면(캔버스). 바람을 따라 움직이는 공기 덩이(수증기 양 = 색 농도),
//   산을 오르며 생기는 구름과 비, 단면 아래 위치별 비 막대(쌓임). 무대 머리에 읽는 수치 셋.
// 계산은 model.js(순수 함수, 난수 없음). 공기 덩이 그림의 흩어짐만 씨앗 고정 난수.
// 칠판 모드: dc:layout 신호에서 boardK 로 캔버스 글자, 선, 여백을 키워 다시 그린다. 무대 머리 글자는 CSS var(--bk).
// 규칙(EMBED_RULES.md): DOM 은 h() 로만, 검색은 root 안에서만.
import { createShell, addBlock, boardK } from '../../src/shared/shell.js';
import { h, icon, clear } from '../../src/shared/dom.js';
import './style.css';
import {
  L, DX, COAST, ZONES, CHERRA_X, CREST_X, SEASONS, Q_DRY, REF_BIN_MAX,
  ground, profile, summary, bins, accumFrac, floodLevel, RECORDS, ratio,
} from './model.js';

const SEASON_SEC = 18;      // 화면에서 한 철이 지나는 시간(초)
const BIN = 50;             // 막대 한 칸(km)
const Z_MAX = 9000;         // 단면 세로 눈금 끝(m)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const FONT = 'Pretendard, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const FLOOD_WORD = { low: '낮아요', mid: '높아지고 있어요', high: '홍수 위험' };
const fmt = (v) => (v < 0.05 ? '0' : v < 1 ? v.toFixed(1) : Math.round(v).toLocaleString('ko-KR'));

export default function mount(root) {
  const { stage, panel } = createShell(root, 's1-u2-mountain-rain');
  stage.classList.add('mr-stage');
  const st = { season: 'summer', h: 1, t: 0, playing: false, done: false, cmp: false };

  // ---------- 무대 머리: 읽는 수치 셋 ----------
  const read = (key, label) => {
    const val = h('b', { class: 'mr-read-v' }, '0');
    const fill = h('span', { class: 'mr-read-fill' });
    const sub = h('span', { class: 'mr-read-sub' });
    const el = h('div', { class: `mr-read mr-read-${key}` },
      h('span', { class: 'mr-read-k' }, label),
      h('div', { class: 'mr-read-row' }, val, sub),
      h('span', { class: 'mr-read-bar', 'aria-hidden': 'true' }, fill));
    return { el, val, fill, sub };
  };
  const rCherra = read('cherra', '체라푼지에 내린 비');
  const rLee = read('lee', '산 너머에 내린 비');
  const rFlood = read('flood', '방글라데시 저지 물 높이');
  const floodIcon = h('span', { class: 'mr-flood-icon', 'aria-hidden': 'true' });
  rFlood.val.before(floodIcon);
  const reads = h('div', { class: 'mr-reads' }, rCherra.el, rLee.el, rFlood.el);
  const unit = h('p', { class: 'mr-unit' }, h('span', { class: 'mr-model' }, '모형 값'), '산이 그대로인 여름 한 철에 체라푼지에 내린 비를 100으로 봤어요');
  const canvas = h('canvas', { class: 'mr-canvas', role: 'img', 'aria-label': '벵골만에서 티베트고원까지 남북 단면, 바람을 따라 움직이는 공기 덩이와 비, 위치별 비 막대' });
  const canvasBox = h('div', { class: 'mr-canvas-box' }, canvas);
  const live = h('p', { class: 'dc-sr-only', 'aria-live': 'polite' });
  stage.append(h('div', { class: 'mr-head' }, reads, unit), canvasBox, live);
  const ctx = canvas.getContext('2d');

  // ---------- 조작 패널 ----------
  addBlock(panel, h('div', { class: 'mr-q' },
    h('span', { class: 'dc-badge-key' }, '생각 열기'),
    h('p', { class: 'mr-q-text' }, '만약 히말라야산맥이 없다면 비는 어디에 내릴까요?'),
    h('p', { class: 'mr-q-sub' }, '산 높이를 바꿔 가며 여름 바람을 불게 해 보세요.')));

  const segBtns = [];
  const seasonSeg = h('div', { class: 'ds-seg', role: 'group', 'aria-label': '계절' },
    Object.entries(SEASONS).map(([k, s]) => {
      const b = h('button', { type: 'button', class: 'ds-seg-btn mr-seg-btn', 'aria-pressed': String(k === st.season), on: { click: () => setSeason(k) } },
        h('span', { class: 'mr-seg-main' }, s.label), h('span', { class: 'mr-seg-sub' }, k === 'summer' ? '바다에서 육지로' : '육지에서 바다로'));
      segBtns.push([k, b]);
      return b;
    }));
  addBlock(panel, h('div', { class: 'ds-ctl' }, h('h2', { class: 'ds-h2' }, '계절풍'), seasonSeg));

  const hOut = h('output', { class: 'ds-out' });
  const hRange = h('input', { class: 'ds-range', type: 'range', min: '0', max: '100', step: '5', value: '100', 'aria-label': '산 높이', on: { input: () => { st.h = Number(hRange.value) / 100; recompute(); } } });
  addBlock(panel, h('div', { class: 'ds-ctl' },
    h('label', { class: 'ds-label' }, '산 높이', hOut), hRange,
    h('div', { class: 'mr-range-ends', 'aria-hidden': 'true' }, h('span', {}, '산이 없다면'), h('span', {}, '지금 높이'))));

  const playBtn = h('button', { type: 'button', class: 'ds-btn ds-primary', on: { click: togglePlay } });
  const resetBtn = h('button', { type: 'button', class: 'ds-btn', on: { click: reset } }, icon('reset'), '처음으로');
  addBlock(panel, h('div', { class: 'ds-row mr-actions' }, playBtn, resetBtn));

  const tOut = h('output', { class: 'ds-out' });
  const tRange = h('input', { class: 'ds-range', type: 'range', min: '0', max: '1000', step: '10', value: '0', 'aria-label': '한 철 가운데 지나간 때', on: { input: () => { st.t = Number(tRange.value) / 1000; st.playing = false; refillParcels(); syncPlay(); if (st.t >= 1) finish(); refresh(); } } });
  addBlock(panel, h('div', { class: 'ds-ctl' }, h('label', { class: 'ds-label' }, '한 철 가운데 지나간 때', tOut), tRange));

  const result = h('p', { class: 'mr-result' });
  const resultBox = addBlock(panel, h('div', { class: 'ds-note mr-result-box' }, h('span', { class: 'mr-em' }, '모형에서 본 것'), result,
    h('p', { class: 'mr-hedge' }, '모형에서는 이렇게 돼요. 실제로는 어떨지 이야기해 봐요.')));

  const cmpCard = h('div', { class: 'mr-cmp', id: `mr-cmp-${Math.random().toString(36).slice(2, 8)}`, hidden: true });
  const cmpBtn = h('button', { type: 'button', class: 'ds-btn mr-cmp-btn', 'aria-expanded': 'false', 'aria-controls': cmpCard.id, on: { click: () => { st.cmp = !st.cmp; syncCmp(); } } });
  buildCmp();
  addBlock(panel, h('div', { class: 'ds-ctl' }, cmpBtn, cmpCard));

  const em = (t) => h('span', { class: 'mr-em' }, t);
  const li = (...c) => h('li', { class: 'mr-li' }, ...c);
  addBlock(panel, h('div', { class: 'ds-note' }, em('그림 읽는 법'), h('ul', { class: 'mr-list' },
    li('동그라미 하나가 바람을 타고 가는 공기 덩이예요. 파랄수록 수증기가 많고, 연한 모래색이면 말라 있어요.'),
    li('공기 덩이가 산을 따라 올라가면 식어서 구름이 되고 비가 내려요. 산을 넘어 내려갈 때는 비가 내리지 않아요.'),
    li('아래 막대는 그 자리에 내린 비가 쌓인 양이에요.'))));
  addBlock(panel, h('div', { class: 'ds-note' }, em('생각해 보기'), h('ul', { class: 'mr-list' },
    li('여름과 겨울에 바람의 방향과 비가 어떻게 다른가요?'),
    li('체라푼지와 아삼 지역에 내린 많은 비는 갠지스강 하류의 방글라데시에 어떤 영향을 줄까요?'),
    li('산 높이를 0으로 했을 때 바뀐 것 두 가지를 찾아 말해 보세요.'))));
  addBlock(panel, h('div', { class: 'ds-note mr-small' }, em('모형과 단순화'), h('ul', { class: 'mr-list' },
    li('단순화한 모형이에요. 수치는 원리를 보여 주려고 정한 값이에요.'),
    li('공기 덩이는 오른 높이만큼 수증기의 일부를 비로 떨어뜨리고, 평평한 땅에서는 조금씩, 내려갈 때는 내리지 않게 했어요. 바다 위에서는 수증기가 다시 채워져요.'),
    li('산 높이를 바꾸면 저지보다 높은 땅(체라푼지가 있는 산지, 히말라야산맥, 티베트고원)을 모두 같은 비율로 낮춰요.'),
    li('단면은 약 1,000km를 간추린 그림이고 높이는 크게 늘려 그렸어요. 실제 체라푼지는 히말라야 본 산맥 남쪽의 낮은 산지(교과서 사진 속 안내판 해발 1,364m)에 있어요.'),
    li('선생님 참고(지도서 73쪽 예시 답안): 히말라야산맥이 없다면 인도양의 습한 공기가 북쪽으로 넘어와 중앙아시아의 건조 기후가 바뀔 수 있고, 중국과 인도 사이 자연 장벽이 사라져 교류가 많아질 수 있어요.'))));
  addBlock(panel, h('div', { class: 'ds-note mr-small mr-src' }, em('자료 출처'), h('ul', { class: 'mr-list' },
    li('체라푼지 강수 기록 26,470mm(1860년 8월부터 이듬해 7월까지), 체라푼지 설명: 중학교 사회 ① 교과서 20쪽.'),
    li('체라푼지 안내판(연평균 강수량 11,931.7mm, 1973~2006년, 해발 1,364m): 교과서 20쪽 사진.'),
    li('서울 연 강수량 1,417.9mm: 기상청 기후 평년값(1991~2020년).'),
    li('계절풍 뜻: 교과서 28쪽. 생각 열기: 교과서 26쪽.'))));

  // ---------- 상태 ----------
  let prof = profile(st.season, st.h);
  let binVals = bins(prof, BIN);
  let sum = summary(st.season, st.h);
  function recompute() {
    prof = profile(st.season, st.h);
    binVals = bins(prof, BIN);
    sum = summary(st.season, st.h);
    refresh(true);
  }
  function setSeason(k) {
    if (k === st.season) return;
    st.season = k; st.t = 0; st.done = false; st.playing = false;
    for (const [kk, b] of segBtns) b.setAttribute('aria-pressed', String(kk === k));
    parcels.length = 0;
    recompute(); syncPlay();
  }
  function togglePlay() {
    if (st.t >= 1) { st.t = 0; parcels.length = 0; }
    st.playing = !st.playing;
    syncPlay(); refresh(true);
  }
  function reset() {
    st.t = 0; st.playing = false; st.done = false; parcels.length = 0;
    syncPlay(); refresh(true);
  }
  function finish() { st.t = 1; st.playing = false; st.done = true; syncPlay(); }
  function syncPlay() {
    clear(playBtn);
    if (st.playing) playBtn.append(icon('pause'), '멈추기');
    else playBtn.append(icon('play'), st.t >= 1 ? '다시 불기' : st.t > 0 ? '이어서 불기' : '바람 불게 하기');
  }
  function syncCmp() {
    cmpCard.hidden = !st.cmp;
    cmpBtn.setAttribute('aria-expanded', String(st.cmp));
    clear(cmpBtn);
    cmpBtn.append(icon(st.cmp ? 'close' : 'page'), st.cmp ? '견주기 닫기' : '교과서와 견주기');
  }
  function buildCmp() {
    const max = RECORDS.cherraRecord;
    const row = (k, v, note, cls) => h('div', { class: 'mr-cmp-row' },
      h('div', { class: 'mr-cmp-k' }, h('span', {}, k), h('b', { class: 'mr-cmp-v' }, `${v.toLocaleString('ko-KR')}mm`)),
      h('span', { class: 'mr-cmp-bar', 'aria-hidden': 'true' }, h('span', { class: `mr-cmp-fill ${cls}`, style: { width: `${(v / max) * 100}%` } })),
      note ? h('span', { class: 'mr-cmp-note' }, note) : null);
    cmpCard.append(
      h('p', { class: 'mr-cmp-t' }, '1년 동안 내린 비'),
      row('체라푼지 기록', RECORDS.cherraRecord, '1860년 8월부터 이듬해 7월까지, 세계에서 가장 많은 강수량 (교과서 20쪽)', 'mr-fill-a'),
      row('체라푼지 연평균', RECORDS.cherraSign, '교과서 20쪽 사진 속 안내판, 1973~2006년', 'mr-fill-b'),
      row('서울 연평균', RECORDS.seoul, '기상청 평년값, 1991~2020년', 'mr-fill-c'),
      h('p', { class: 'mr-cmp-sum' }, `체라푼지 기록은 서울 한 해 비의 약 ${Math.round(ratio(RECORDS.cherraRecord, RECORDS.seoul))}배예요.`));
    syncCmp();
  }

  // ---------- 공기 덩이 ----------
  const R = rng(20);
  const parcels = [];   // { x(km), a(0~1 높이 몫), j(흔들림 위상) }
  const SPEED = L / (0.25 * SEASON_SEC);   // 앞머리가 한 철의 앞 25% 동안 단면을 건넌다(model.FRONT 와 같음)
  const RATE = 9;       // 초당 새 공기 덩이
  let spawnAcc = 0;
  const startX = () => (SEASONS[st.season].from === 'south' ? 0 : L);
  const dir = () => (SEASONS[st.season].from === 'south' ? 1 : -1);
  function newParcel(x) { return { x, a: R(), j: R() * Math.PI * 2 }; }
  function refillParcels() {
    parcels.length = 0;
    if (st.t <= 0) return;
    const front = Math.min(L, (st.t / 0.25) * L);
    const n = Math.round((front / SPEED) * RATE);
    for (let k = 0; k < n; k++) { const d = R() * front; parcels.push(newParcel(dir() > 0 ? d : L - d)); }
  }
  function qAt(x) {
    const i = clamp(Math.floor(x / DX), 0, prof.q.length - 1);
    return prof.q[i];
  }

  // ---------- 그리기 ----------
  let simClock = 0;   // 재생 중에만 흐르는 시계(빗줄기, 흔들림). 멈추면 그림도 멈춘다
  const view = { W: 0, H: 0, dpr: 1, k: 1, x0: 0, x1: 0, yTop: 0, y0: 0, ppm: 0, barTop: 0, barBot: 0 };
  let css = {};
  function readCss() {
    const cs = getComputedStyle(stage);
    const g = (n, d) => (cs.getPropertyValue(n).trim() || d);
    css = { rain: g('--climate-rain', '#3d8bef'), ink: g('--text-strong', '#1a1e25'), muted: g('--text-muted', '#646d7a'), line: g('--line-strong', 'rgba(16,24,40,.16)'), warn: g('--critical', '#b42318'), surface: g('--surface', '#fff') };
  }
  function resize() {
    const r = canvasBox.getBoundingClientRect();
    view.W = Math.max(280, r.width); view.H = Math.max(220, r.height);
    view.dpr = Math.min(2, window.devicePixelRatio || 1);
    view.k = boardK(root);
    canvas.width = Math.round(view.W * view.dpr); canvas.height = Math.round(view.H * view.dpr);
    canvas.style.width = `${view.W}px`; canvas.style.height = `${view.H}px`;
    const k = view.k;
    const fs = 12 * k;
    view.x0 = Math.round(fs * 4.6); view.x1 = view.W - Math.round(10 * k);
    view.yTop = Math.round(fs * 3.2);
    const barH = Math.round(clamp(view.H * 0.2, 48 * k, 120 * k));
    view.barBot = view.H - Math.round(fs * 1.9);
    view.barTop = view.barBot - barH;
    view.y0 = view.barTop - Math.round(fs * 4.4);   // 해수면 (아래에 지역 이름 한 줄, 막대 제목 한 줄)
    view.ppm = (view.y0 - view.yTop) / Z_MAX;
    readCss();
    draw();
  }
  const xOf = (km) => view.x0 + (km / L) * (view.x1 - view.x0);
  const yOf = (z) => view.y0 - z * view.ppm;
  const fs12 = () => 12 * view.k;
  const font = (px, w = 400) => `${w} ${Math.round(px * view.k)}px ${FONT}`;

  function vaporColor(q, al) {
    const t = clamp((q - Q_DRY) / (SEASONS.summer.q0 - Q_DRY), 0, 1);
    const dry = [214, 190, 140], wet = [24, 92, 196];
    const c = dry.map((v, i) => Math.round(lerp(v, wet[i], t)));
    return `rgba(${c[0]},${c[1]},${c[2]},${al})`;
  }
  function groundColor(z) {
    if (z > 5600) return '#eef1f4';
    if (z > 3800) return '#b9a582';
    if (z > 1200) return '#9aa86e';
    return '#8fbf74';
  }

  function draw() {
    const { W, H, dpr, k } = view;
    const c = ctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    const now = simClock;

    // 하늘
    const sky = c.createLinearGradient(0, view.yTop, 0, view.y0);
    sky.addColorStop(0, st.season === 'summer' ? '#cfe0f0' : '#dfe6ee'); sky.addColorStop(1, '#f6f9fc');
    c.fillStyle = sky; c.fillRect(view.x0, view.yTop - 6 * k, view.x1 - view.x0, view.y0 - view.yTop + 6 * k);

    // 높이 눈금
    c.font = font(11); c.textBaseline = 'middle'; c.textAlign = 'right';
    const step = k > 1.6 ? 4000 : 2000;
    for (let z = 0; z <= Z_MAX; z += step) {
      const y = yOf(z);
      c.strokeStyle = 'rgba(16,24,40,0.08)'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(view.x0, y); c.lineTo(view.x1, y); c.stroke();
      c.fillStyle = css.muted; c.fillText(z.toLocaleString('ko-KR'), view.x0 - 6 * k, y);
    }
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.fillText('(m)', 4 * k, view.yTop - 12 * k);

    // 땅과 바다
    const pts = [];
    for (let km = 0; km <= L; km += 2) pts.push([xOf(km), yOf(ground(km, st.h))]);
    const gg = c.createLinearGradient(0, yOf(7000), 0, view.y0);
    gg.addColorStop(0, '#f2f4f6'); gg.addColorStop(0.18, '#e9ecef'); gg.addColorStop(0.36, '#b9a582'); gg.addColorStop(0.75, '#9aa86e'); gg.addColorStop(1, '#8fbf74');
    c.fillStyle = gg;
    c.beginPath(); c.moveTo(xOf(COAST), view.y0 + 10 * k);
    for (const [x, y] of pts) if (x >= xOf(COAST) - 1) c.lineTo(x, Math.min(y, view.y0 - 2));
    c.lineTo(view.x1, view.y0 + 10 * k); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(60,70,50,0.45)'; c.lineWidth = 1.2 * k;
    c.beginPath(); let started = false;
    for (const [x, y] of pts) { if (x < xOf(COAST) - 1) continue; if (!started) { c.moveTo(x, Math.min(y, view.y0 - 2)); started = true; } else c.lineTo(x, Math.min(y, view.y0 - 2)); }
    c.stroke();
    c.fillStyle = '#8ab8de'; c.fillRect(view.x0, view.y0 - 2, xOf(COAST) - view.x0, 12 * k);
    c.fillStyle = '#5f7f55'; c.fillRect(xOf(COAST), view.y0 + 8 * k, view.x1 - xOf(COAST), 2 * k);

    // 방글라데시 저지 물(홍수)
    const fNow = sum.flood * accumFrac((ZONES.lowland[0] + ZONES.lowland[1]) / 2, st.t, st.season);
    if (fNow > 0.01) {
      const wh = clamp(fNow, 0, 1.2) * 16 * k;
      const wx0 = xOf(ZONES.lowland[0]), wx1 = xOf(ZONES.lowland[1]);
      c.fillStyle = 'rgba(61,139,239,0.45)';
      c.fillRect(wx0, view.y0 - 2 - wh, wx1 - wx0, wh);
      c.strokeStyle = 'rgba(30,90,180,0.8)'; c.lineWidth = 1.5 * k;
      c.beginPath(); c.moveTo(wx0, view.y0 - 2 - wh); c.lineTo(wx1, view.y0 - 2 - wh); c.stroke();
    }

    // 구름과 빗줄기 (그 자리에 바람 앞머리가 닿았을 때만)
    const refPeak = REF_BIN_MAX / (BIN / DX);
    for (let i = 0; i < prof.rain.length; i += 2) {
      const r = prof.rain[i] + (prof.rain[i + 1] || 0);
      const xkm = prof.xs[i] + DX;
      if (r <= 0 || accumFrac(xkm, st.t, st.season) <= 0 || st.t >= 1) continue;
      const inten = clamp(r / 2 / refPeak, 0, 1);
      if (inten < 0.1) continue;
      const gz = ground(xkm, st.h);
      const cy = yOf(gz + 1300 + 500 * inten);
      const cx = xOf(xkm);
      const rad = (5 + 10 * Math.sqrt(inten)) * k;
      c.fillStyle = `rgba(150,160,172,${0.35 + 0.45 * inten})`;
      c.beginPath(); c.arc(cx, cy, rad, 0, Math.PI * 2); c.arc(cx + rad * 0.8, cy + rad * 0.2, rad * 0.75, 0, Math.PI * 2); c.fill();
      // 빗줄기
      const n = Math.round(inten * 5);
      c.strokeStyle = css.rain; c.lineWidth = Math.max(1, 1.2 * k);
      for (let s = 0; s < n; s++) {
        const ph = ((now * 1.6 + s / n + i * 0.137) % 1);
        const yTopR = cy + rad * 0.6, yBot = yOf(gz);
        const y = lerp(yTopR, yBot, ph);
        const xx = cx - rad * 0.6 + (s / Math.max(1, n - 1)) * rad * 1.6;
        c.beginPath(); c.moveTo(xx, y); c.lineTo(xx - 2 * k, Math.min(yBot, y + 7 * k)); c.stroke();
      }
    }

    // 공기 덩이
    for (const p of parcels) {
      const gz = ground(p.x, st.h);
      const z = gz + 350 + p.a * 1700;
      const y = yOf(z) + Math.sin(now * 2 + p.j) * 2 * k;
      const q = qAt(p.x);
      c.fillStyle = vaporColor(q, 0.85);
      c.beginPath(); c.arc(xOf(p.x), y, 4.2 * k, 0, Math.PI * 2); c.fill();
    }

    // 이름표
    const label = (text, xkm, y, opts = {}) => {
      c.font = font(opts.size || 12, opts.w || 700); c.textAlign = opts.align || 'center'; c.textBaseline = 'middle';
      const tw = c.measureText(text).width;
      let x = xOf(xkm);
      if (opts.align !== 'left' && opts.align !== 'right') x = clamp(x, view.x0 + tw / 2 + 4 * k, view.x1 - tw / 2 - 4 * k);
      c.lineWidth = 4 * k; c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineJoin = 'round';
      c.strokeText(text, x, y); c.fillStyle = opts.color || css.ink; c.fillText(text, x, y);
    };
    const below = view.y0 + 10 * k + fs12() * 0.9;
    label('벵골만', COAST / 2, below);
    label('방글라데시', (ZONES.lowland[0] + ZONES.lowland[1]) / 2, below);
    label('티베트고원', 925, Math.min(yOf(ground(925, st.h)) - 26 * k, below));
    const hz = ground(CREST_X - 40, st.h);
    label(st.h < 0.2 ? '히말라야산맥 자리' : '히말라야산맥', CREST_X - 30, Math.min(yOf(Math.max(hz, 0)) - 26 * k, below));
    // 체라푼지 핀
    const cz = ground(CHERRA_X, st.h);
    const px = xOf(CHERRA_X), py = yOf(cz);
    c.fillStyle = css.ink; c.beginPath(); c.arc(px, py, 4 * k, 0, Math.PI * 2); c.fill();
    c.strokeStyle = css.ink; c.lineWidth = 1.2 * k; c.beginPath(); c.moveTo(px, py - 4 * k); c.lineTo(px, py - 34 * k); c.stroke();
    label('체라푼지', CHERRA_X, py - 44 * k);
    // 남북
    c.font = font(11); c.fillStyle = css.muted; c.textBaseline = 'middle';
    c.textAlign = 'left'; c.fillText('남쪽', view.x0 + 4 * k, view.yTop + 4 * k);
    c.textAlign = 'right'; c.fillText('북쪽', view.x1 - 4 * k, view.yTop + 4 * k);

    // 바람 화살표 띠
    const S = SEASONS[st.season];
    const ay = view.yTop - 18 * k;
    const ax0 = xOf(L * 0.3), ax1 = xOf(L * 0.7);
    c.strokeStyle = css.ink; c.fillStyle = css.ink; c.lineWidth = 2 * k;
    const [fx, tx] = S.from === 'south' ? [ax0, ax1] : [ax1, ax0];
    c.font = font(13, 700); c.textAlign = 'center'; c.textBaseline = 'middle';
    const text = `${S.label}: ${S.wind}`;
    const twd = c.measureText(text).width;
    const mid = (ax0 + ax1) / 2;
    const gap = twd / 2 + 10 * k;
    c.beginPath(); c.moveTo(fx, ay); c.lineTo(mid - Math.sign(tx - fx) * gap, ay); c.moveTo(mid + Math.sign(tx - fx) * gap, ay); c.lineTo(tx, ay); c.stroke();
    const d = Math.sign(tx - fx);
    c.beginPath(); c.moveTo(tx, ay); c.lineTo(tx - d * 9 * k, ay - 5 * k); c.lineTo(tx - d * 9 * k, ay + 5 * k); c.closePath(); c.fill();
    c.fillText(text, mid, ay);

    // 위치별 비 막대
    const bt = view.barTop, bb = view.barBot;
    c.fillStyle = 'rgba(16,24,40,0.03)'; c.fillRect(view.x0, bt, view.x1 - view.x0, bb - bt);
    c.font = font(11); c.fillStyle = css.muted; c.textAlign = 'right'; c.textBaseline = 'middle';
    for (const v of [0, 50, 100]) {
      const y = bb - (v / 100) * (bb - bt);
      c.strokeStyle = 'rgba(16,24,40,0.1)'; c.lineWidth = 1; c.beginPath(); c.moveTo(view.x0, y); c.lineTo(view.x1, y); c.stroke();
      c.fillText(String(v), view.x0 - 6 * k, y);
    }
    c.textAlign = 'left'; c.textBaseline = 'bottom'; c.fillStyle = css.ink; c.font = font(11.5, 600);
    c.fillText('자리마다 내린 비 (모형 값, 쌓여요)', view.x0 + 4 * k, bt - 4 * k);
    const bw = (view.x1 - view.x0) / binVals.length;
    c.fillStyle = css.rain;
    for (let b = 0; b < binVals.length; b++) {
      const v = (binVals[b] / REF_BIN_MAX) * accumFrac((b + 0.5) * BIN, st.t, st.season);
      if (v <= 0) continue;
      const hh = Math.min(1.05, v) * (bb - bt);
      c.fillRect(view.x0 + b * bw + bw * 0.12, bb - hh, bw * 0.76, hh);
    }
    c.strokeStyle = css.muted; c.lineWidth = 1; c.beginPath(); c.moveTo(view.x0, bb); c.lineTo(view.x1, bb); c.stroke();
    c.font = font(10.5); c.fillStyle = css.muted; c.textAlign = 'left'; c.textBaseline = 'top';
    c.fillText('간추린 단면이에요. 가로 약 1,000km, 높이는 크게 늘려 그렸어요.', view.x0, bb + 5 * k);
  }

  // ---------- 수치와 글 ----------
  let lastLive = '';
  function refresh(force) {
    hOut.textContent = st.h === 1 ? '100% (지금 높이)' : st.h === 0 ? '0% (산이 없다면)' : `${Math.round(st.h * 100)}%`;
    hRange.value = String(Math.round(st.h * 100));
    tRange.value = String(Math.round(st.t * 1000));
    tOut.textContent = st.t >= 1 ? '한 철 끝' : `${Math.round(st.t * 100)}%`;
    const cNow = sum.cherra * accumFrac(CHERRA_X - 25, st.t, st.season);
    const lNow = sum.lee * accumFrac((ZONES.lee[0] + ZONES.lee[1]) / 2, st.t, st.season);
    const fNow = sum.flood * accumFrac((ZONES.lowland[0] + ZONES.lowland[1]) / 2, st.t, st.season);
    rCherra.val.textContent = fmt(cNow);
    rCherra.fill.style.width = `${clamp(cNow, 0, 100)}%`;
    rCherra.sub.textContent = '';
    rLee.val.textContent = fmt(lNow);
    rLee.fill.style.width = `${clamp(lNow, 0, 100)}%`;
    rLee.sub.textContent = '티베트고원 쪽';
    const lv = floodLevel(fNow);
    rFlood.val.textContent = FLOOD_WORD[lv];
    rFlood.el.classList.toggle('mr-hot', lv === 'high');
    clear(floodIcon);
    if (lv === 'high') floodIcon.append(warnIcon());
    rFlood.fill.style.width = `${clamp(fNow * 100, 0, 100)}%`;
    rFlood.sub.textContent = '';
    // 모형에서 본 것: 한 철이 끝나야 보인다
    resultBox.hidden = !st.done;
    if (st.done) result.textContent = resultText();
    const msg = `${SEASONS[st.season].label}, 산 높이 ${Math.round(st.h * 100)}%, ${st.t >= 1 ? '한 철 끝' : `한 철의 ${Math.round(st.t * 100)}%`}. 체라푼지에 내린 비 ${fmt(cNow)}, 산 너머에 내린 비 ${fmt(lNow)}, 방글라데시 저지 물 높이 ${FLOOD_WORD[lv]}.`;
    if ((force || !st.playing) && msg !== lastLive) { live.textContent = msg; lastLive = msg; }
    if (!st.playing) draw();
  }
  function resultText() {
    if (st.season === 'winter') return '겨울에는 육지에서 바다로 마른 바람이 불어, 산이 있든 없든 비가 거의 내리지 않았어요.';
    if (st.h >= 0.95) return '바다에서 온 습한 바람이 산지를 오르며 식어, 체라푼지 쪽 비탈에 비가 몰렸어요. 산을 넘은 공기는 말라서 산 너머에는 비가 거의 없었어요.';
    if (st.h <= 0.05) return `산이 없으니 비가 한곳에 몰리지 않고 넓게 약하게 내렸어요. 체라푼지 자리의 비는 ${fmt(sum.cherra)}로 줄고, 습한 바람이 안쪽까지 들어가 산 너머에도 ${fmt(sum.lee)}만큼 내렸어요.`;
    return `산이 낮아지니 체라푼지 자리의 비가 ${fmt(sum.cherra)}로 줄고, 더 많은 수증기가 산을 넘어 안쪽으로 들어갔어요.`;
  }
  function warnIcon() {
    return h('svg', { class: 'ds-icon mr-warn', viewBox: '0 0 24 24' },
      h('path', { d: 'M12 3 2 21h20L12 3z' }), h('line', { x1: 12, y1: 10, x2: 12, y2: 14 }), h('line', { x1: 12, y1: 17.5, x2: 12, y2: 17.6 }));
  }

  // ---------- 움직임 ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!root.isConnected) return;
    if (st.playing) {
      simClock += dt;
      st.t = Math.min(1, st.t + dt / SEASON_SEC);
      spawnAcc += dt * RATE;
      while (spawnAcc >= 1) { spawnAcc -= 1; parcels.push(newParcel(startX())); }
      for (const p of parcels) p.x += dir() * SPEED * dt * (0.9 + 0.2 * p.a);
      for (let i = parcels.length - 1; i >= 0; i--) if (parcels[i].x < -5 || parcels[i].x > L + 5) parcels.splice(i, 1);
      if (st.t >= 1) finish();
      refresh(st.t >= 1);
      draw();
    }
    requestAnimationFrame(frame);
  }

  if (typeof ResizeObserver === 'function') new ResizeObserver(() => resize()).observe(canvasBox);
  root.addEventListener('dc:layout', () => { resize(); });
  syncPlay();
  resize();
  refresh(true);
  requestAnimationFrame(frame);
}

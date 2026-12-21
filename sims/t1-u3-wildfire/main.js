// © 2026 김용현
// 산불은 어떻게 번질까: 확산과 대응 (통합사회 1, 63쪽 역량 탐구 (나) 늘어나는 산불 피해, 어떻게 대응할까?)
//   무대: 위에서 본 가상 지역 60 x 40 칸(캔버스). 왼쪽 산지 숲, 가운데 밭과 마을, 오른쪽 바다. 머리에 읽는 수치 넷과 지금 상황,
//   오른쪽에 범례, 아래에 실행 기록 표(최근 5번).
//   칸은 색과 함께 무늬, 밝기로 나눈다: 숲(중간 밝기 초록 + 나무 점), 밭(옅은 회색 + 고랑), 타는 곳(밝은 호박색 + 불꽃),
//   탄 자리(어두운 먹색 + 엇갈린 금), 마을(집 모양), 물(물결).
//   조작: 지도에서 불씨 자리 고르기(방향키와 Enter도), 바람, 마른 정도, 불이 난 때, 대응 장비 두 가지, 불씨 놓기(주요 버튼).
//   계산은 model.js(순수 함수, 씨앗 고정 난수). 칠판 모드에서는 dc:layout 신호에서 boardK 로 캔버스 글자와 선을 키워 다시 그린다.
// 규칙(EMBED_RULES.md): DOM 은 h()/s() 로만, 검색은 root 안에서만.
import { createShell, addBlock, boardK } from '../../src/shared/shell.js';
import { h, s, icon, clear } from '../../src/shared/dom.js';
import './style.css';
import {
  COLS, ROWS, CELL_M, KIND, FIRE, BAN_M, DEFAULTS, CELL_HA, VILLAGE_C,
  createLand, canIgnite, inBan, ignite, step, runTo, summarize, fireArea, hourAt, isNight, fmtDuration, fmtClock, colOf, rowOf,
} from './model.js';

const STEP_MS = 150;     // 화면에서 10분이 지나는 시간
const WIND_ITEMS = [['west', '서풍', '서쪽에서'], ['north', '북풍', '북쪽에서'], ['east', '동풍', '동쪽에서'], ['south', '남풍', '남쪽에서']];
const WINDK_ITEMS = [['none', '없음'], ['weak', '약함'], ['strong', '강함']];
const DRY_ITEMS = [['moist', '촉촉함'], ['normal', '보통'], ['dry', '매우 마름']];
const TIME_ITEMS = [['day', '낮', '오후 1시'], ['night', '밤', '오후 10시']];
const WIND_NAME = Object.fromEntries(WIND_ITEMS.map(([k, n]) => [k, n]));
const WINDK_NAME = Object.fromEntries(WINDK_ITEMS);
const DRY_NAME = Object.fromEntries(DRY_ITEMS);
const TIME_NAME = { day: '낮', night: '밤' };
const BY_NAME = { cctv: 'AI CCTV', none: '사람이 연기를 보고', village: '마을에 불이 닿아서' };
// 탄 넓이는 정수로(약 169ha). 1ha 가 안 되면 「1ha 미만」
const ha = (cells) => { const v = cells * CELL_HA; return !cells ? '0ha' : v < 1 ? '1ha 미만' : `약 ${Math.round(v).toLocaleString('ko-KR')}ha`; };
const FONT = 'Pretendard, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
// 알림 아이콘(공통 ICONS 에 없어 여기서 만든다)
const MARKS = {
  warn: [['path', { d: 'M12 3 L22 20 L2 20 Z' }], ['line', { x1: 12, y1: 9.5, x2: 12, y2: 14 }], ['line', { x1: 12, y1: 17, x2: 12, y2: 17.01 }]],
  fire: [['path', { d: 'M12 3c1 4 5 6 5 11a5 5 0 0 1-10 0c0-3 2-4 2-7 1.5 1 2.5 2.5 2.5 4 1-2 1-5 .5-8z' }]],
};
const mark = (name) => s('svg', { class: 'ds-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, MARKS[name].map(([t, a]) => s(t, a)));
let uid = 0;

// ───────── 색 (자료 카드는 밝게 고정, 역할 변수에서 읽어 섞는다) ─────────
function parseColor(str) {
  const t = (str || '').trim();
  let m = /^#([0-9a-f]{6})$/i.exec(t);
  if (m) return [0, 2, 4].map((k) => parseInt(m[1].slice(k, k + 2), 16));
  m = /^#([0-9a-f]{3})$/i.exec(t);
  if (m) return [0, 1, 2].map((k) => parseInt(m[1][k] + m[1][k], 16));
  m = /rgba?\(([^)]+)\)/.exec(t);
  if (m) return m[1].split(/[ ,/]+/).slice(0, 3).map(Number);
  return [128, 128, 128];
}
const mix = (a, b, t) => `rgb(${a.map((v, k) => Math.round(v * t + b[k] * (1 - t))).join(',')})`;

export default function mount(root) {
  const { stage, panel } = createShell(root, 't1-u3-wildfire');
  const pid = `wf${++uid}`;
  const land = createLand();

  const st = {
    s: { ...DEFAULTS },
    run: null,
    phase: 'pick',          // pick 불씨 고르는 중, run 번지는 중, pause 멈춤, end 끝
    cursor: 20 * COLS + 34,
    focused: false,
    timer: 0,
    records: [],
    no: 0,
    result: null,
    view: 'map',
  };

  // ───────── 무대 ─────────
  stage.classList.add('wf-stage');
  const read = (label) => {
    const v = h('b', { class: 'wf-read-v' }, '');
    return { el: h('div', { class: 'wf-read' }, h('span', { class: 'wf-read-k' }, label), v), v };
  };
  const rTime = read('지난 시간'), rArea = read('탄 넓이'), rFind = read('발견까지 걸린 시간'), rVil = read('마을 피해');
  const statusEl = h('p', { class: 'wf-status' });
  const hoverEl = h('p', { class: 'wf-hover', 'aria-hidden': 'true' });
  // 지도와 기록 표는 자료 카드 머리의 탭으로 바꿔 본다(지도를 크게 두려고). 상황 글(왼쪽)과 탭(오른쪽)은 한 줄
  const tabMap = h('button', { type: 'button', class: 'ds-seg-btn', role: 'tab', on: { click: () => setView('map') } }, '지도');
  const tabRec = h('button', { type: 'button', class: 'ds-seg-btn', role: 'tab', on: { click: () => setView('rec') } }, '실행 기록');
  const head = h('div', { class: 'wf-head' },
    h('div', { class: 'wf-reads' }, rTime.el, rArea.el, rFind.el, rVil.el),
    h('div', { class: 'wf-bar' }, statusEl,
      h('div', { class: 'ds-seg wf-tabs', role: 'tablist', 'aria-label': '지도와 실행 기록' }, tabMap, tabRec)));

  const canvas = h('canvas', {
    class: 'wf-canvas', tabindex: '0', role: 'application',
    'aria-label': '지역 지도. 방향키로 칸을 옮기고 Enter나 Space로 불씨 자리를 골라요. 불씨는 밭에만 놓을 수 있어요',
    'aria-describedby': `${pid}-live`,
  });
  const live = h('p', { class: 'dc-sr-only', id: `${pid}-live`, 'aria-live': 'polite' });
  const mapWrap = h('div', { class: 'wf-mapwrap' }, canvas);
  const legend = h('ul', { class: 'wf-legend', 'aria-label': '지도 보기' });
  const mapBox = h('div', { class: 'wf-mapbox', role: 'tabpanel' }, mapWrap, h('div', { class: 'wf-side' }, legend, hoverEl));

  const recBox = h('div', { class: 'wf-recbox dc-scroll', tabindex: '0', 'aria-label': '실행 기록 표' });
  const recCard = h('section', { class: 'wf-rec', role: 'tabpanel', 'aria-label': '실행 기록', hidden: true },
    h('div', { class: 'wf-rec-head' }, h('h2', { class: 'wf-rec-title' }, '실행 기록'), h('span', { class: 'wf-rec-sub' }, '조건을 하나씩 바꿔 견줘 보세요. 최근 5번까지 남아요.')),
    recBox);
  stage.append(head, mapBox, recCard, live);
  const ctx = canvas.getContext('2d');

  // ───────── 패널 ─────────
  addBlock(panel, h('div', { class: 'wf-q' },
    h('span', { class: 'dc-badge-key' }, '역량 탐구'),
    h('p', { class: 'wf-q-text' }, '늘어나는 산불 피해, 어떻게 대응할까?'),
    h('p', { class: 'wf-q-sub' }, '밭에서 쓰레기를 태우다 불씨가 번지면 어떻게 될까요? 조건을 하나씩 바꿔 가며 불씨를 놓아 보세요.')));

  const spotEl = h('p', { class: 'wf-spot' });
  const btnMain = h('button', { type: 'button', class: 'ds-btn ds-primary wf-main', on: { click: onMain } });
  const btnSkip = h('button', { type: 'button', class: 'ds-btn', on: { click: skipToEnd } }, icon('next'), '끝까지 보기');
  const btnReset = h('button', { type: 'button', class: 'ds-btn', on: { click: resetMap } }, icon('reset'), '지도 되돌리기');
  const resultEl = h('div', { class: 'wf-result', hidden: true, 'aria-live': 'polite' });
  addBlock(panel, h('div', { class: 'ds-ctl wf-act' },
    h('h2', { class: 'ds-h2' }, '불씨 자리'), spotEl, btnMain, h('div', { class: 'ds-row' }, btnSkip, btnReset), resultEl));

  // 고르기 묶음 만들기
  const segs = [];   // [설정 이름, 값, 단추]
  function seg(key, label, items, sub) {
    return h('div', { class: 'ds-seg', role: 'group', 'aria-label': label },
      items.map(([v, name, small]) => {
        const b = h('button', { type: 'button', class: `ds-seg-btn${small && sub ? ' wf-seg2' : ''}`, on: { click: () => setOpt(key, v) } },
          small && sub ? [h('span', { class: 'wf-seg-main' }, name), h('span', { class: 'wf-seg-sub' }, small)] : name);
        segs.push([key, v, b]);
        return b;
      }));
  }
  const windDirSeg = seg('wind', '바람이 불어오는 쪽', WIND_ITEMS, false);
  addBlock(panel, h('div', { class: 'ds-ctl' },
    h('h2', { class: 'ds-h2' }, '바람 세기'), seg('windK', '바람 세기', WINDK_ITEMS),
    h('h2', { class: 'ds-h2 wf-h2-gap' }, '바람이 불어오는 쪽'), windDirSeg));
  addBlock(panel, h('div', { class: 'ds-ctl' }, h('h2', { class: 'ds-h2' }, '숲과 풀이 마른 정도'), seg('dry', '숲과 풀이 마른 정도', DRY_ITEMS)));
  addBlock(panel, h('div', { class: 'ds-ctl' }, h('h2', { class: 'ds-h2' }, '불이 난 때'), seg('time', '불이 난 때', TIME_ITEMS, true)));

  function toggle(key, title, sub) {
    const el = h('button', { type: 'button', class: 'wf-toggle', role: 'switch', 'aria-checked': 'false', on: { click: () => setOpt(key, !st.s[key]) } },
      h('span', { class: 'wf-toggle-t' }, title, h('small', { class: 'wf-toggle-sub' }, sub)),
      h('span', { class: 'wf-switch', 'aria-hidden': 'true' }, h('span', { class: 'wf-switch-dot' })));
    return el;
  }
  const swCctv = toggle('cctv', 'AI CCTV', '인공지능 학습과 연계된 폐회로 텔레비전으로 24시간 산불을 감시해요');
  const swDrone = toggle('drone', '드론 열화상 카메라', '밤에도 불이 번지고 옮겨 가는 모습을 확인해요');
  addBlock(panel, h('div', { class: 'ds-ctl' }, h('h2', { class: 'ds-h2' }, '대응 장비'), swCctv, swDrone));

  addBlock(panel, h('button', { type: 'button', class: 'ds-btn', on: { click: resetAll } }, icon('reset'), '처음부터 다시 (기록도 지워요)'));

  addBlock(panel, h('div', { class: 'ds-note wf-small wf-src' },
    h('b', { class: 'wf-src-t' }, '교과서 63쪽'),
    '산림청은 대형 산불 위험이 큰 강원특별자치도와 동해안 지역을 중심으로 인공지능(AI) 학습과 연계되는 폐회로 텔레비전(CCTV)을 활용해 24시간 산불 감시와 예방 능력 강화에 나섰다.',
    '산림 인접 지역의 쓰레기나 논두렁, 밭두렁 태우기 등 부주의로 인한 산불이 계속 발생하고 있어, 산림으로부터 100m 이내 소각을 전면 금지했다(2023년 전국 산불 방지 종합 대책).',
    '드론에 열화상 카메라를 장착하여 야간에도 산불의 확산과 이동을 확인하고, 드론 산불 진화대도 운영한다.',
    h('b', { class: 'wf-src-t' }, '자료 출처'),
    '단순화한 모형이에요. 수치는 원리를 보여 주려고 정한 값이에요. 지역은 지어낸 곳이고 한 칸은 50m x 50m(0.25ha), 10분마다 한 걸음 나아가요. 타는 칸은 둘레 칸에 불을 옮기는데, 바람이 부는 쪽, 더 마른 때, 오르막일수록 잘 옮겨요. 바람이 불면 두 칸 앞까지 불똥이 튀기도 해요. 길과 물에는 불이 붙지 않아요. 장비가 없으면 불이 꽤 커져야(밤에는 더 커져야) 사람이 알아채고, AI CCTV가 있으면 작은 불도 찾아요. 진화대는 발견 30분 뒤 닿아 마을에 가까운 불부터 끄고, 밤에는 불 가장자리를 찾기 어려워 덜 끄지만 드론 열화상 카메라가 있으면 밤에도 잘 꺼요. 같은 조건이면 늘 같은 결과가 나와요.'));

  function setView(v) {
    st.view = v;
    mapBox.hidden = v !== 'map';
    recCard.hidden = v !== 'rec';
    tabMap.setAttribute('aria-selected', String(v === 'map'));
    tabRec.setAttribute('aria-selected', String(v === 'rec'));
    if (v === 'map') requestAnimationFrame(() => { fit(); drawMap(); });
  }

  // ───────── 설정 ─────────
  function setOpt(key, v) {
    if (st.phase === 'run' || st.phase === 'pause') return;
    if (st.phase === 'end') toPick();
    st.s[key] = v;
    render();
  }
  function toPick() {
    stopTimer();
    st.run = null; st.result = null; st.phase = 'pick';
  }

  // ───────── 동작 ─────────
  function onMain() {
    if (st.phase === 'pick') start();
    else if (st.phase === 'run') { stopTimer(); st.phase = 'pause'; render(); }
    else if (st.phase === 'pause') { st.phase = 'run'; startTimer(); render(); }
    else if (st.phase === 'end') { toPick(); render(); canvas.focus(); }
  }
  function start() {
    if (!canIgnite(land, st.s.spot)) return;
    st.run = ignite(land, st.s);
    st.phase = 'run';
    live.textContent = `${fmtClock(hourAt(st.s, 0))}, 밭에서 태운 불씨가 번지기 시작했어요`;
    startTimer();
    render();
  }
  function startTimer() {
    stopTimer();
    st.timer = setInterval(tick, STEP_MS);
  }
  function stopTimer() { if (st.timer) clearInterval(st.timer); st.timer = 0; }
  function tick() {
    if (!root.isConnected) { stopTimer(); return; }
    const before = st.run.detectedAt;
    step(land, st.run);
    if (before == null && st.run.detectedAt != null) live.textContent = findText();
    if (st.run.done) finish(); else render();
  }
  function skipToEnd() {
    if (!st.run) return;
    stopTimer();
    runTo(land, st.run);
    finish();
  }
  function finish() {
    stopTimer();
    st.phase = 'end';
    const r = summarize(land, st.run);
    st.result = r;
    st.records.push({ no: ++st.no, s: { ...st.s }, r });
    if (st.records.length > 5) st.records.shift();
    live.textContent = endText(r);
    render();
  }
  function resetMap() { toPick(); render(); }
  function resetAll() {
    toPick();
    st.s = { ...DEFAULTS };
    st.records = []; st.no = 0;
    render();
  }

  // ───────── 글 ─────────
  function spotText(i) {
    const d = land.distForest[i];
    return `숲에서 약 ${Math.round(d / 10) * 10}m (${d <= BAN_M ? '100m 안' : '100m 밖'})`;
  }
  function cellText(i) {
    const k = land.kind[i];
    const f = st.run ? st.run.fire[i] : FIRE.NONE;
    const where = `${colOf(i) + 1}열 ${rowOf(i) + 1}행`;
    const fireT = f === FIRE.BURNING ? ', 타는 중' : f === FIRE.BURNT ? ', 탄 자리' : '';
    if (k === KIND.FOREST) return `${where}, 숲, 높이 약 ${Math.round(land.elev[i] / 10) * 10}m${fireT}`;
    if (k === KIND.FIELD) return `${where}, 밭, ${spotText(i)}${fireT}${st.s.spot === i ? ', 불씨 자리' : ''}`;
    if (k === KIND.VILLAGE) return `${where}, 마을${fireT}`;
    if (k === KIND.ROAD) return `${where}, 길 (불이 붙지 않아요)`;
    return `${where}, ${colOf(i) > 45 ? '바다' : '개울'} (불이 붙지 않아요)`;
  }
  function findText() {
    const r = st.run;
    const m = r.detectedAt * 10;
    if (r.detectedBy === 'cctv') return `불이 난 지 ${fmtDuration(m)} 만에 AI CCTV가 불을 찾았어요. 30분 뒤 진화대가 닿아요`;
    if (r.detectedBy === 'village') return `불이 마을에 닿아서야 불이 난 것을 알았어요. 불이 난 지 ${fmtDuration(m)} 지났어요`;
    return `불이 난 지 ${fmtDuration(m)} 만에 사람이 연기를 보고 신고했어요. 30분 뒤 진화대가 닿아요`;
  }
  function endText(r) {
    if (r.timedOut) return `72시간이 지나도 불이 다 꺼지지 않았어요. 지금까지 ${ha(r.cells)}가 탔어요`;
    if (r.detectMin == null) return `아무도 알아채기 전에 불이 저절로 꺼졌어요. ${ha(r.cells)}가 탔어요`;
    return `${fmtDuration(r.minutes)} 만에 불이 꺼졌어요. ${ha(r.cells)}가 탔어요`;
  }
  const eqText = (x) => [x.cctv && 'AI CCTV', x.drone && '드론'].filter(Boolean).join(', ') || '없음';
  const windText = (x) => (x.windK === 'none' ? '바람 없음' : `${WIND_NAME[x.wind]} ${WINDK_NAME[x.windK]}`);

  // ───────── 지도 그리기 ─────────
  let W = 800, H = 520, dpr = 1;
  let geo = { z: 12, ox: 0, oy: 0 };
  let col = null;
  function readColors() {
    const cs = getComputedStyle(stage);
    const g = (n) => parseColor(cs.getPropertyValue(n));
    const P = { d1: g('--data-1'), d2: g('--data-2'), d3: g('--data-3'), d4: g('--data-4'), sf: g('--surface'), ink: g('--text-strong'), muted: g('--text-muted'), sea: g('--map-sea'), coast: g('--map-coast') };
    const white = [255, 255, 255];
    col = {
      forest: mix(P.d1, P.sf, 0.34), forestHi: mix(P.d1, P.sf, 0.46), tree: mix(P.d1, P.ink, 0.82), contour: mix(P.d1, P.ink, 0.55),
      field: mix(P.d4, P.sf, 0.12), furrow: mix(P.d4, P.sf, 0.55), ban: mix(P.d4, P.sf, 0.5), banLine: mix(P.ink, P.sf, 0.75),
      village: mix(P.d4, P.sf, 0.2), house: mix(P.ink, P.sf, 0.7), houseFill: mix(white, P.sf, 1),
      road: mix(P.d4, P.sf, 0.6), roadLine: mix(white, P.sf, 1),
      water: mix(P.sea, P.coast, 0.55), wave: mix(P.coast, P.ink, 0.8),
      burn: mix(P.d2, white, 0.92), burnDeep: mix(P.d2, P.ink, 0.62), flame: mix(white, P.d2, 0.78),
      burnt: mix(P.d3, P.sf, 0.86), burntMark: mix(white, P.d3, 0.55),
      ink: mix(P.ink, P.sf, 1), muted: mix(P.muted, P.sf, 1), halo: mix(P.sf, P.sf, 1), surface: mix(P.sf, P.sf, 1),
    };
  }

  /** 칸 하나(또는 범례 견본) 그리기. look: forest field ban village road water burning burnt */
  function drawCell(g, look, x, y, z, i = 0) {
    const detail = z >= 6;
    const v = (i * 2654435761) >>> 0;   // 칸마다 조금씩 다른 자리(나무 점, 불꽃)
    if (look === 'forest') {
      g.fillStyle = col.forest; g.fillRect(x, y, z, z);
      if (detail) {
        const ox = ((v % 5) - 2) * 0.05 * z, oy = (((v >> 3) % 5) - 2) * 0.05 * z;
        g.fillStyle = col.tree;
        g.beginPath(); g.arc(x + z * 0.5 + ox, y + z * 0.5 + oy, z * 0.2, 0, Math.PI * 2); g.fill();
      }
    } else if (look === 'field' || look === 'ban') {
      g.fillStyle = col.field; g.fillRect(x, y, z, z);
      if (detail) {
        g.strokeStyle = col.furrow; g.lineWidth = Math.max(1, z * 0.07);
        g.beginPath();
        for (const t of [0.34, 0.66]) { g.moveTo(x + z * 0.18, y + z * t); g.lineTo(x + z * 0.82, y + z * t); }
        g.stroke();
      }
      if (look === 'ban') {
        // 숲에서 100m 안: 빗금
        g.save(); g.beginPath(); g.rect(x, y, z, z); g.clip();
        g.strokeStyle = col.ban; g.lineWidth = Math.max(1, z * 0.08);
        g.beginPath();
        for (let t = -z; t < z; t += Math.max(4, z * 0.45)) { g.moveTo(x + t, y + z); g.lineTo(x + t + z, y); }
        g.stroke(); g.restore();
      }
    } else if (look === 'village') {
      g.fillStyle = col.village; g.fillRect(x, y, z, z);
      if (detail) house(g, x, y, z, col.houseFill, col.house);
    } else if (look === 'road') {
      g.fillStyle = col.road; g.fillRect(x, y, z, z);
    } else if (look === 'water') {
      g.fillStyle = col.water; g.fillRect(x, y, z, z);
      if (detail) {
        g.strokeStyle = col.wave; g.lineWidth = Math.max(1, z * 0.07);
        g.beginPath(); g.moveTo(x + z * 0.15, y + z * 0.55);
        g.quadraticCurveTo(x + z * 0.32, y + z * 0.35, x + z * 0.5, y + z * 0.55);
        g.quadraticCurveTo(x + z * 0.68, y + z * 0.75, x + z * 0.85, y + z * 0.55);
        g.stroke();
      }
    } else if (look === 'burning') {
      g.fillStyle = col.burn; g.fillRect(x, y, z, z);
      flame(g, x, y, z, v);
    } else if (look === 'burnt' || look === 'burntVillage') {
      g.fillStyle = col.burnt; g.fillRect(x, y, z, z);
      if (look === 'burntVillage' && detail) house(g, x, y, z, col.burnt, col.burntMark);
      else if (z >= 5) {
        g.strokeStyle = col.burntMark; g.lineWidth = Math.max(1, z * 0.08);
        g.beginPath();
        g.moveTo(x + z * 0.28, y + z * 0.3); g.lineTo(x + z * 0.72, y + z * 0.7);
        g.moveTo(x + z * 0.72, y + z * 0.3); g.lineTo(x + z * 0.28, y + z * 0.7);
        g.stroke();
      }
    }
  }
  function house(g, x, y, z, fill, stroke) {
    const cx = x + z / 2, w = z * 0.3, top = y + z * 0.2, eave = y + z * 0.45, bot = y + z * 0.8;
    g.beginPath();
    g.moveTo(cx, top); g.lineTo(cx + w, eave); g.lineTo(cx + w * 0.78, eave); g.lineTo(cx + w * 0.78, bot);
    g.lineTo(cx - w * 0.78, bot); g.lineTo(cx - w * 0.78, eave); g.lineTo(cx - w, eave); g.closePath();
    g.fillStyle = fill; g.fill();
    g.strokeStyle = stroke; g.lineWidth = Math.max(1, z * 0.08); g.lineJoin = 'round'; g.stroke();
  }
  function flame(g, x, y, z, v = 0) {
    if (z < 5) return;
    const lean = ((v % 3) - 1) * 0.05 * z;
    const cx = x + z * 0.5, b = y + z * 0.86, t = y + z * 0.12, w = z * 0.3;
    g.beginPath();
    g.moveTo(cx + lean, t);
    g.bezierCurveTo(cx + w * 0.5, t + z * 0.22, cx + w * 1.2, t + z * 0.36, cx + w, b - z * 0.14);
    g.bezierCurveTo(cx + w * 0.8, b, cx - w * 0.8, b, cx - w, b - z * 0.14);
    g.bezierCurveTo(cx - w * 1.1, t + z * 0.38, cx - w * 0.3, t + z * 0.3, cx + lean, t);
    g.closePath();
    g.fillStyle = col.flame; g.fill();
    g.strokeStyle = col.burnDeep; g.lineWidth = Math.max(1, z * 0.08); g.lineJoin = 'round'; g.stroke();
  }
  function lookOf(i) {
    const k = land.kind[i];
    const f = st.run ? st.run.fire[i] : FIRE.NONE;
    if (f === FIRE.BURNING) return 'burning';
    if (f === FIRE.BURNT) return k === KIND.VILLAGE ? 'burntVillage' : 'burnt';
    if (k === KIND.FOREST) return 'forest';
    if (k === KIND.FIELD) return inBan(land, i) ? 'ban' : 'field';
    return ['forest', 'field', 'village', 'road', 'water'][k];
  }

  function textHalo(g, txt, x, y, size, weight = 700, align = 'center', color = col.ink) {
    g.font = `${weight} ${size}px ${FONT}`;
    g.textAlign = align; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = Math.max(3, size * 0.28); g.strokeStyle = col.halo;
    g.strokeText(txt, x, y);
    g.fillStyle = color; g.fillText(txt, x, y);
  }

  function drawMap() {
    if (!col) readColors();
    const k = boardK(root);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const g = ctx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const z = Math.max(4, Math.floor(Math.min(W / COLS, H / ROWS) * 4) / 4);
    const ox = Math.floor((W - z * COLS) / 2), oy = 0;
    geo = { z, ox, oy };
    // 칸
    for (let i = 0; i < COLS * ROWS; i++) drawCell(g, lookOf(i), ox + colOf(i) * z, oy + rowOf(i) * z, z, i);
    // 등고선(200m마다, 숲에서만)
    g.strokeStyle = col.contour; g.lineWidth = Math.max(1, 1.1 * k); g.globalAlpha = 0.55;
    g.beginPath();
    const band = (i) => Math.floor(land.elev[i] / 200);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      if (land.kind[i] !== KIND.FOREST) continue;
      if (c + 1 < COLS && land.kind[i + 1] === KIND.FOREST && band(i + 1) !== band(i)) { g.moveTo(ox + (c + 1) * z, oy + r * z); g.lineTo(ox + (c + 1) * z, oy + (r + 1) * z); }
      if (r + 1 < ROWS && land.kind[i + COLS] === KIND.FOREST && band(i + COLS) !== band(i)) { g.moveTo(ox + c * z, oy + (r + 1) * z); g.lineTo(ox + (c + 1) * z, oy + (r + 1) * z); }
    }
    g.stroke(); g.globalAlpha = 1;
    // 숲에서 100m 경계(점선)
    g.strokeStyle = col.banLine; g.lineWidth = Math.max(1.5, 2 * k); g.setLineDash([5 * k, 4 * k]);
    g.beginPath();
    let banTop = null;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      if (!inBan(land, i)) continue;
      const right = i + 1, down = i + COLS, up = i - COLS;
      if (c + 1 < COLS && land.kind[right] !== KIND.FOREST && !inBan(land, right)) {
        g.moveTo(ox + (c + 1) * z, oy + r * z); g.lineTo(ox + (c + 1) * z, oy + (r + 1) * z);
        if (r === 1) banTop = c + 1;
      }
      if (r + 1 < ROWS && !inBan(land, down) && land.kind[down] !== KIND.FOREST) { g.moveTo(ox + c * z, oy + (r + 1) * z); g.lineTo(ox + (c + 1) * z, oy + (r + 1) * z); }
      if (r > 0 && !inBan(land, up) && land.kind[up] !== KIND.FOREST) { g.moveTo(ox + c * z, oy + r * z); g.lineTo(ox + (c + 1) * z, oy + r * z); }
    }
    g.stroke(); g.setLineDash([]);
    // 이름표
    const fs = Math.round(Math.max(11, Math.min(14 * k, z * 2)));
    textHalo(g, '산지 (숲)', ox + 9 * z, oy + 2 * z, fs);
    textHalo(g, '밭', ox + 33 * z, oy + 7 * z, fs);
    textHalo(g, '마을', ox + VILLAGE_C.c * z + z / 2, oy + (VILLAGE_C.r + 5) * z, fs);
    textHalo(g, '바다', ox + 56.5 * z, oy + 30 * z, fs);
    if (banTop != null) textHalo(g, '숲에서 100m', ox + banTop * z + 4 * k, oy + 1.4 * z, Math.round(fs * 0.85), 700, 'left', col.ink);
    // 바람 표시(바다 위)
    drawWind(g, ox + 56.5 * z, oy + 5 * z, Math.min(2.6 * z, 30 * k), fs);
    // 축척(바다 위 아래쪽)
    const sbx = ox + 55.5 * z, sby = oy + (ROWS - 2.2) * z;
    g.strokeStyle = col.ink; g.lineWidth = Math.max(1.5, 2 * k);
    g.beginPath(); g.moveTo(sbx, sby - 4 * k); g.lineTo(sbx, sby); g.lineTo(sbx + 2 * z, sby); g.lineTo(sbx + 2 * z, sby - 4 * k); g.stroke();
    textHalo(g, '100m', sbx + z, sby - 9 * k, Math.round(fs * 0.8), 600);
    // 불씨 자리
    const sp = st.s.spot;
    if (sp >= 0) {
      const x = ox + (colOf(sp) + 0.5) * z, y = oy + (rowOf(sp) + 0.5) * z, R = Math.max(z * 1.15, 9 * k);
      g.lineWidth = Math.max(2, 2.5 * k);
      g.strokeStyle = col.surface; g.beginPath(); g.arc(x, y, R + g.lineWidth, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = col.ink; g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.moveTo(x - R * 0.5, y); g.lineTo(x + R * 0.5, y); g.moveTo(x, y - R * 0.5); g.lineTo(x, y + R * 0.5); g.stroke();
    }
    // 키보드 자리
    if (st.focused && st.phase === 'pick') {
      const c = st.cursor % COLS, r = Math.floor(st.cursor / COLS);
      g.strokeStyle = col.surface; g.lineWidth = 6;
      g.strokeRect(ox + c * z - 2, oy + r * z - 2, z + 4, z + 4);
      g.strokeStyle = col.ink; g.lineWidth = 3;
      g.strokeRect(ox + c * z - 2, oy + r * z - 2, z + 4, z + 4);
    }
  }
  function drawWind(g, cx, cy, R, fs) {
    g.fillStyle = col.surface; g.strokeStyle = col.muted; g.lineWidth = 1.2;
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill(); g.stroke();
    textHalo(g, '북', cx, cy - R - fs * 0.6, Math.round(fs * 0.75), 600, 'center', col.muted);
    const s0 = st.s;
    if (s0.windK === 'none') {
      textHalo(g, '바람', cx, cy - fs * 0.35, Math.round(fs * 0.75), 600);
      textHalo(g, '없음', cx, cy + fs * 0.55, Math.round(fs * 0.75), 600);
      return;
    }
    const to = { west: [1, 0], north: [0, 1], east: [-1, 0], south: [0, -1] }[s0.wind];
    const L = R * 0.72, wdt = s0.windK === 'strong' ? Math.max(3, R * 0.16) : Math.max(2, R * 0.09);
    const x0 = cx - to[0] * L, y0 = cy - to[1] * L, x1 = cx + to[0] * L, y1 = cy + to[1] * L;
    g.strokeStyle = col.ink; g.fillStyle = col.ink; g.lineWidth = wdt; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1 - to[0] * R * 0.25, y1 - to[1] * R * 0.25); g.stroke();
    const a = Math.atan2(to[1], to[0]), hl = R * 0.42;
    g.beginPath(); g.moveTo(x1, y1);
    g.lineTo(x1 - hl * Math.cos(a - 0.5), y1 - hl * Math.sin(a - 0.5));
    g.lineTo(x1 - hl * Math.cos(a + 0.5), y1 - hl * Math.sin(a + 0.5));
    g.closePath(); g.fill(); g.lineCap = 'butt';
    textHalo(g, `${WIND_NAME[s0.wind]} ${WINDK_NAME[s0.windK]}`, cx, cy + R + fs * 0.75, Math.round(fs * 0.8), 700);
  }

  // 범례
  const LEGEND = [
    ['forest', '숲 (선은 높이 200m마다)'], ['field', '밭'], ['ban', '숲에서 100m 안 밭'], ['village', '마을'],
    ['road', '길'], ['water', '바다, 개울'], ['burning', '타는 곳'], ['burnt', '탄 자리'], ['spot', '불씨 자리'],
  ];
  function drawLegend() {
    if (!col) readColors();
    clear(legend);
    const k = boardK(root);
    const z = Math.round(18 * k);
    for (const [look, name] of LEGEND) {
      const cv = h('canvas', { class: 'wf-lsw', width: z * dpr, height: z * dpr, 'aria-hidden': 'true', style: { width: `${z}px`, height: `${z}px` } });
      const g = cv.getContext('2d');
      if (g) {
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (look === 'spot') {
          drawCell(g, 'field', 0, 0, z);
          g.strokeStyle = col.ink; g.lineWidth = Math.max(1.5, 2 * k);
          const R = z * 0.36;
          g.beginPath(); g.arc(z / 2, z / 2, R, 0, Math.PI * 2); g.stroke();
          g.beginPath(); g.moveTo(z / 2 - R * 0.5, z / 2); g.lineTo(z / 2 + R * 0.5, z / 2); g.moveTo(z / 2, z / 2 - R * 0.5); g.lineTo(z / 2, z / 2 + R * 0.5); g.stroke();
        } else drawCell(g, look, 0, 0, z, 7);
      }
      legend.append(h('li', { class: 'wf-litem' }, cv, h('span', {}, name)));
    }
    if (st.phase === 'pick') legend.append(h('li', { class: 'wf-litem wf-lnote' }, '점선 안쪽 밭은 숲에서 100m 안이에요'));
  }

  // ───────── 지도 조작 ─────────
  const cellAt = (e) => {
    const b = canvas.getBoundingClientRect();
    const px = (e.clientX - b.left) * (W / b.width) - geo.ox, py = (e.clientY - b.top) * (H / b.height) - geo.oy;
    const c = Math.floor(px / geo.z), r = Math.floor(py / geo.z);
    return c >= 0 && c < COLS && r >= 0 && r < ROWS ? r * COLS + c : -1;
  };
  function pick(i) {
    if (st.phase === 'end') toPick();
    if (st.phase !== 'pick') { live.textContent = '불이 번지는 동안에는 불씨 자리를 바꿀 수 없어요'; return; }
    if (!canIgnite(land, i)) { live.textContent = `${cellText(i)}. 불씨는 밭에만 놓을 수 있어요`; hoverEl.textContent = `${cellText(i)}. 불씨는 밭에만 놓을 수 있어요`; return; }
    st.s.spot = i;
    live.textContent = `불씨 자리를 골랐어요. ${spotText(i)}`;
    render();
  }
  canvas.addEventListener('click', (e) => {
    const i = cellAt(e);
    if (i < 0) return;
    st.cursor = i;
    pick(i);
  });
  canvas.addEventListener('pointermove', (e) => { const i = cellAt(e); hoverEl.textContent = i < 0 ? '' : cellText(i); });
  canvas.addEventListener('pointerleave', () => { hoverEl.textContent = ''; });
  canvas.addEventListener('keydown', (e) => {
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (mv) {
      e.preventDefault();
      st.focused = true;
      const c = Math.min(COLS - 1, Math.max(0, (st.cursor % COLS) + mv[0]));
      const r = Math.min(ROWS - 1, Math.max(0, Math.floor(st.cursor / COLS) + mv[1]));
      st.cursor = r * COLS + c;
      live.textContent = cellText(st.cursor);
      hoverEl.textContent = cellText(st.cursor);
      drawMap();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pick(st.cursor);
    }
  });
  canvas.addEventListener('focus', () => { st.focused = true; hoverEl.textContent = cellText(st.cursor); drawMap(); });
  canvas.addEventListener('blur', () => { st.focused = false; hoverEl.textContent = ''; drawMap(); });

  // ───────── 기록 표 ─────────
  function drawRecords() {
    clear(recBox);
    if (!st.records.length) {
      recBox.append(h('p', { class: 'wf-rec-empty' }, '불이 꺼지면 설정과 결과가 한 줄씩 쌓여요.'));
      return;
    }
    const cols = ['차례', '바람', '마른 정도', '불씨 자리 (숲에서)', '불이 난 때', '대응 장비', '발견까지', '탄 넓이', '마을 피해'];
    const head = h('tr', {}, cols.map((t, j) => h('th', { scope: 'col', class: j ? 'wf-th' : 'wf-th wf-th-nw' }, t)));
    const body = h('tbody', {});
    const lastNo = st.records[st.records.length - 1].no;
    for (const { no, s: x, r } of st.records) {
      body.append(h('tr', { class: no === lastNo ? 'wf-tr-last' : '' },
        h('th', { scope: 'row', class: 'wf-td wf-num' }, String(no)),
        h('td', { class: 'wf-td' }, windText(x)),
        h('td', { class: 'wf-td' }, DRY_NAME[x.dry]),
        h('td', { class: 'wf-td' }, land.distForest[x.spot] <= BAN_M ? '100m 안' : '100m 밖'),
        h('td', { class: 'wf-td' }, TIME_NAME[x.time]),
        h('td', { class: 'wf-td' }, eqText(x)),
        h('td', { class: 'wf-td wf-num' }, r.detectMin == null ? '못 찾음' : fmtDuration(r.detectMin)),
        h('td', { class: 'wf-td wf-num' }, ha(r.cells)),
        h('td', { class: 'wf-td' }, r.village ? `집 ${r.village}칸` : '없음')));
    }
    recBox.append(h('table', { class: 'dc-table wf-table' }, h('thead', {}, head), body));
  }

  // ───────── 화면 고치기 ─────────
  function render() {
    const run = st.run, x = st.s;
    const busy = st.phase === 'run' || st.phase === 'pause';
    // 읽는 수치
    rTime.v.textContent = run ? fmtDuration(run.step * 10) : '0분';
    rArea.v.textContent = run ? ha(fireArea(run)) : '0ha';
    rFind.v.textContent = !run ? '불씨 전' : run.detectedAt != null ? fmtDuration(run.detectedAt * 10) : (run.done ? '못 찾음' : '아직 못 찾음');
    let vil = 0;
    if (run) for (let i = 0; i < run.fire.length; i++) if (run.fire[i] !== FIRE.NONE && land.kind[i] === KIND.VILLAGE) vil++;
    rVil.v.textContent = !run ? '불씨 전' : vil ? `집 ${vil}칸 탐` : '없음';
    rVil.el.classList.toggle('wf-read-hit', vil > 0);
    // 지금 상황
    clear(statusEl);
    if (st.phase === 'pick') {
      statusEl.append(x.spot < 0
        ? '지도에서 밭 한 칸을 눌러 쓰레기를 태운 곳(불씨 자리)을 고르세요'
        : `불씨 자리: ${spotText(x.spot)}. 조건을 고른 뒤 「불씨 놓기」를 누르세요`);
    } else {
      const clock = fmtClock(hourAt(x, run.step));
      const night = isNight(x, run.step);
      statusEl.append(h('b', { class: 'wf-clock' }, `${clock}${night ? ' (밤)' : ''}`), ' ');
      if (st.phase === 'end') statusEl.append(endText(st.result));
      else if (run.detectedAt == null) statusEl.append('불이 번지고 있어요. 아직 아무도 알아채지 못했어요');
      else if (run.step <= run.arriveAt) statusEl.append(findText());
      else statusEl.append(`진화대가 마을에 가까운 불부터 끄고 있어요${night && !x.drone ? '. 밤이라 불 가장자리를 찾기 어려워요' : ''}`);
      if (st.phase === 'pause') statusEl.append(' (멈춤)');
    }
    // 패널: 불씨 자리와 버튼
    spotEl.textContent = x.spot < 0 ? '아직 고르지 않았어요. 지도에서 밭을 눌러 고르세요.' : spotText(x.spot);
    spotEl.classList.toggle('wf-spot-none', x.spot < 0);
    clear(btnMain);
    if (st.phase === 'pick') btnMain.append(mark('fire'), '불씨 놓기');
    else if (st.phase === 'run') btnMain.append(icon('pause'), '잠깐 멈추기');
    else if (st.phase === 'pause') btnMain.append(icon('play'), '이어서 보기');
    else btnMain.append(icon('reset'), '같은 조건으로 다시');
    btnMain.disabled = st.phase === 'pick' && x.spot < 0;
    btnSkip.disabled = !busy;
    btnReset.disabled = st.phase === 'pick';
    // 결과
    clear(resultEl);
    resultEl.hidden = st.phase !== 'end';
    if (st.phase === 'end') {
      const r = st.result;
      const by = r.detectedBy ? BY_NAME[r.detectedBy] : null;
      resultEl.append(
        h('p', { class: 'wf-res-main' }, endText(r)),
        land.distForest[st.run.s.spot] > BAN_M && r.forest === 0 ? h('p', { class: 'wf-res-fact' }, '숲으로는 번지지 않았어요.') : null,
        h('dl', { class: 'ds-stat wf-res-stat' },
          h('dt', { class: 'ds-stat-k' }, '발견'), h('dd', { class: 'ds-stat-v' }, r.detectMin == null ? '못 찾음' : `${fmtDuration(r.detectMin)}, ${by}`),
          h('dt', { class: 'ds-stat-k' }, '탄 숲'), h('dd', { class: 'ds-stat-v' }, ha(r.forest)),
          h('dt', { class: 'ds-stat-k' }, '탄 밭'), h('dd', { class: 'ds-stat-v' }, ha(r.field)),
          h('dt', { class: 'ds-stat-k' }, '마을 피해'), h('dd', { class: 'ds-stat-v' }, r.village ? `집 ${r.village}칸 탐` : '없음')),
        h('button', { type: 'button', class: 'ds-btn', on: { click: () => setView('rec') } }, icon('grid'), '실행 기록 표 보기'),
        h('p', { class: 'wf-rule' },
          h('b', { class: 'wf-rule-t' }, '교과서 63쪽'),
          '산림 인접 지역에서 쓰레기나 논두렁, 밭두렁을 태우다 일어나는 산불이 계속 생기고 있어요. 그래서 산림으로부터 100m 이내에서는 소각을 전면 금지해요.'));
    }
    // 설정 단추
    for (const [key, v, b] of segs) {
      b.setAttribute('aria-pressed', String(x[key] === v));
      b.disabled = busy || (key === 'wind' && x.windK === 'none');
    }
    for (const [sw, key] of [[swCctv, 'cctv'], [swDrone, 'drone']]) { sw.setAttribute('aria-checked', String(!!x[key])); sw.disabled = busy; }
    canvas.setAttribute('aria-label', st.phase === 'pick'
      ? '지역 지도. 방향키로 칸을 옮기고 Enter나 Space로 불씨 자리를 골라요. 불씨는 밭에만 놓을 수 있어요'
      : `지역 지도. ${rTime.v.textContent} 지났어요. 탄 넓이 ${rArea.v.textContent}, 마을 피해 ${rVil.v.textContent}`);
    clear(tabRec);
    tabRec.append(st.records.length ? `실행 기록 ${st.records.length}줄` : '실행 기록');
    drawMap();
    drawLegend();
    drawRecords();
  }

  // 무대 크기 맞추기
  function fit() {
    const b = mapWrap.getBoundingClientRect();
    const w = Math.round(b.width), hh = Math.round(b.height);
    const d = Math.min(2, globalThis.devicePixelRatio || 1);
    if (w > 0 && hh > 0 && (w !== W || hh !== H || d !== dpr)) { W = w; H = hh; dpr = d; drawMap(); }
  }
  if (typeof ResizeObserver === 'function') new ResizeObserver(fit).observe(mapWrap);
  root.addEventListener('dc:layout', () => { col = null; render(); requestAnimationFrame(fit); });
  setView('map');
  render();
}

// © 2026 김용현
// 고도 엘리베이터: 적도의 저지와 고산 도시 (사회 ① 84, 86~87쪽, 20~21쪽 / 통합사회 1 56쪽)
//   무대 위: 적도 부근 안데스 동서 단면(높이만 맞춘 그림). 왼쪽 엘리베이터 칸의 사람을 위아래로 끌면
//            그 높이의 연평균 기온(모형), 옷차림, 둘레 모습이 바뀌고, 같은 높이의 도시 핀이 강조된다.
//   무대 아래: 마나우스와 고른 고산 도시의 기후 그래프를 한 눈금에 겹쳐 본다(기온 빨강 선, 강수량 파랑 막대,
//            마나우스는 실선과 꽉 찬 막대, 고산 도시는 점선과 빈 막대). 표로도 볼 수 있다.
//   먼저 예상: 「적도 가까운 두 도시, 어디가 더 살기 좋은 기온일까요?」를 고른 뒤 엘리베이터가 열린다.
//   「교과서와 견주기」를 누르면 교과서 문장과 예상을 견준다.
//   SVG 두 장은 실제 표시 크기로 viewBox 를 잡고(ResizeObserver), 칠판 모드에서는 boardK 배로 여백과 글자를 키워 다시 그린다.
// 규칙(EMBED_RULES.md): DOM 은 h()/s() 로만, 검색은 root 안에서만, 자료는 정적 import.
import { createShell, addBlock, boardK } from '../../src/shared/shell.js';
import { h, s, icon, clear } from '../../src/shared/dom.js';
import {
  tempAt, nearestCity, clothingAt, zoneAt, clampHeight, climateScale, summary, profileAt,
  PROFILE, COAST_X, LAPSE, H_MAX, PREDICT_ANSWER,
} from './model.js';
import { CITIES, SOURCES } from './data/cities.js';
import './style.css';

const LOW = CITIES.find((c) => c.lowland);
const HIGH = CITIES.filter((c) => !c.lowland);
const byId = (id) => CITIES.find((c) => c.id === id);
const fmtM = (m) => `${Math.round(m).toLocaleString('ko-KR')}m`;
const fmtT = (t) => `${t.toFixed(1)}℃`;
const Z_MIN = -500, Z_MAX = 6000;   // 단면 세로 범위(m). 눈금은 0~5,000m

const CLOTHES = {
  short: '반소매 옷 (더워서 얇은 옷을 입어요)',
  long: '얇은 긴소매 옷',
  jacket: '겉옷 한 벌 (우리나라 봄 날씨쯤)',
  coat: '두꺼운 겉옷 (망토)',
  thick: '아주 두꺼운 옷, 모자와 목도리',
};
const ZONES = {
  lowland: { name: '저지', text: '아마존강 유역에는 세계 최대의 열대 우림이 있어요. 일 년 내내 덥고 비가 많아요.' },
  slope: { name: '산비탈', text: '안데스 산지로 오르는 비탈이에요. 올라갈수록 서늘해져요.' },
  alpine: { name: '고산 기후 지역 (2,000~4,000m)', text: '연중 날씨가 온화해요. 고산 도시가 모여 있고, 밭농사를 하고 가축을 길러요.' },
  high: { name: '4,000m가 넘는 곳', text: '엘 알토처럼 4,000m가 넘는 곳에 자리 잡은 도시도 있어요. 더 서늘해요.' },
};
const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
let uid = 0;

export default function mount(root) {
  const { stage, panel } = createShell(root, 's1-u5-altitude', { dark: true });
  root.classList.add('alt-root');
  const pid = `alt${++uid}`;
  const st = { h: LOW.elev, guess: null, started: false, city: 'bogota', table: false, compared: false, anim: 0 };
  const SCALE = climateScale(CITIES);

  // ---------- 무대 ----------
  stage.classList.add('alt-stage');
  const secTitle = h('div', { class: 'alt-head' },
    h('div', { class: 'alt-head-text' },
      h('p', { class: 'alt-title' }, '적도 부근 안데스 산지 동서 단면'),
      h('p', { class: 'alt-sub' }, '높이만 맞춘 그림이에요. 다섯 도시를 한 단면에 모았고 거리는 줄였어요.')));
  let SW = 900, SH = 420;
  const secSvg = h('svg', { class: 'alt-svg', viewBox: `0 0 ${SW} ${SH}`, role: 'img', 'aria-label': '안데스 단면과 엘리베이터' });
  const secBox = h('div', { class: 'alt-sec' }, secSvg);
  const lockBanner = h('p', { class: 'alt-banner' }, '조작판에서 먼저 예상을 골라 주세요');
  secBox.append(lockBanner);

  const graphName = h('p', { class: 'alt-title alt-gtitle' });
  const legend = h('div', { class: 'alt-legend' });
  const citySeg = h('div', { class: 'ds-seg alt-cityseg', role: 'group', 'aria-label': '견줄 고산 도시' },
    HIGH.map((c) => h('button', { type: 'button', class: 'ds-seg-btn', dataset: { city: c.id }, on: { click: () => { st.city = c.id; drawGraph(); syncPanel(); } } }, c.name)));
  const tableBtn = h('button', { type: 'button', class: 'ds-btn alt-tablebtn', 'aria-pressed': 'false', on: { click: () => { st.table = !st.table; drawGraph(); } } }, icon('grid'), '표로 보기');
  const graphHead = h('div', { class: 'alt-ghead' },
    h('div', { class: 'alt-ghead-l' }, graphName, legend),
    h('div', { class: 'alt-ghead-r' }, citySeg, tableBtn));
  let GW = 900, GH = 260;
  const gSvg = h('svg', { class: 'alt-svg', viewBox: `0 0 ${GW} ${GH}`, role: 'img' });
  const gTable = h('div', { class: 'alt-table-wrap dc-scroll', hidden: true });
  const lockIcon = s('svg', { class: 'ds-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' },
    s('rect', { x: 5, y: 11, width: 14, height: 10, rx: 2 }), s('path', { d: 'M8 11V7a4 4 0 0 1 8 0v4' }));
  const gLock = h('div', { class: 'alt-locked dc-stat--locked' }, h('p', { class: 'dc-lock' }, lockIcon, '예상을 고르면 기후 그래프가 보여요'));
  const graphBox = h('div', { class: 'alt-graph' }, gSvg, gTable, gLock);
  stage.append(secTitle, secBox, graphHead, graphBox);

  // ---------- 조작판 ----------
  // 1. 예상
  const optBtns = [LOW, byId('bogota')].map((c, i) => h('button', {
    type: 'button', class: 'dc-option', 'aria-pressed': 'false', dataset: { city: c.id },
    on: { click: () => { st.guess = c.id; syncPanel(); } },
  }, h('span', { class: 'dc-option-no' }, String(i + 1)), h('span', { class: 'alt-opt-t' }, c.name, h('small', { class: 'alt-opt-s' }, `${c.country}, 해발 약 ${fmtM(Math.round(c.elev / 10) * 10)}`))));
  const startBtn = h('button', { type: 'button', class: 'ds-btn ds-primary alt-wide', disabled: true, on: { click: start } }, '골랐어요, 엘리베이터 타기');
  const guessBlock = addBlock(panel, h('div', { class: 'ds-ctl alt-guess' },
    h('h2', { class: 'ds-h2' }, '먼저 예상해 보세요'),
    h('p', { class: 'alt-q' }, '적도 가까운 두 도시, 어디가 더 살기 좋은 기온일까요?'),
    h('div', { class: 'alt-opts' }, optBtns), startBtn));
  const guessDone = addBlock(panel, h('p', { class: 'alt-guess-done ds-wide', hidden: true }));
  // 교과서와 견주기: 엘리베이터로 2,000m 넘게 올라가 본 뒤에 누를 수 있다 (해 보기 전에 답을 드러내지 않는다)
  const cmpBtn = h('button', { type: 'button', class: 'ds-btn ds-primary alt-wide', disabled: true, on: { click: compare } }, icon('page'), '교과서와 견주기');
  const cmpHint = h('p', { class: 'alt-small' }, '해발 2,000m 넘게 올라가 보면 누를 수 있어요.');
  const cmpOut = h('div', { class: 'alt-cmp', hidden: true });
  const cmpBlock = addBlock(panel, h('div', { class: 'ds-ctl ds-wide', hidden: true }, cmpBtn, cmpHint, cmpOut));

  // 2. 높이
  const hOut = h('output', { class: 'ds-out' });
  const range = h('input', { class: 'ds-range', type: 'range', min: 0, max: H_MAX, step: 50, value: st.h, 'aria-label': '해발 고도', disabled: true, on: { input: () => { stopAnim(); setH(+range.value, true); } } });
  const goBtns = [...CITIES].sort((a, b) => a.elev - b.elev).map((c) => h('button', {
    type: 'button', class: 'ds-btn alt-go', disabled: true, dataset: { city: c.id },
    on: { click: () => { if (!c.lowland) st.city = c.id; animTo(c.elev); drawGraph(); } },
  }, h('span', { class: 'alt-go-n' }, c.name), h('span', { class: 'alt-go-m' }, fmtM(c.elev))));
  const heightBlock = addBlock(panel, h('div', { class: 'ds-ctl' },
    h('label', { class: 'ds-label' }, h('span', { class: 'ds-h2' }, '엘리베이터 높이'), hOut), range,
    h('p', { class: 'alt-small' }, '도시로 가기'),
    h('div', { class: 'alt-gos' }, goBtns)));

  // 3. 이 높이에서
  const tBig = h('b', { class: 'dc-figure alt-tbig' });
  const dl = (k, cls) => [h('dt', { class: 'ds-stat-k' }, k), h('dd', { class: `ds-stat-v ${cls}` })];
  const readout = addBlock(panel, h('div', { class: 'ds-ctl alt-read' },
    h('h2', { class: 'ds-h2' }, '이 높이에서'),
    h('div', { class: 'alt-tline' }, tBig, h('span', { class: 'alt-tk' }, '연평균 기온', h('span', { class: 'alt-model' }, '모형 수치'))),
    h('dl', { class: 'ds-stat alt-stat' },
      dl('가장 가까운 도시', 'alt-r-city'), dl('그 도시 관측 연평균', 'alt-r-obs'), dl('옷차림', 'alt-r-cloth'), dl('여기는', 'alt-r-zone')),
    h('p', { class: 'alt-small alt-r-zonetext' })));
  const $ = (sel) => panel.querySelector(sel);

  // 4. 교과서와 견주기

  // 5. 출처
  const li = (...c) => h('li', { class: 'alt-li' }, ...c);
  addBlock(panel, h('div', { class: 'ds-note alt-src' },
    h('b', {}, '자료 출처'),
    h('ul', { class: 'alt-list' },
      li('단순화한 모형이에요. 수치는 원리를 보여 주려고 정한 값이에요. 「연평균 기온(모형)」은 마나우스(해발 92m, 연평균 27.4℃)에서 100m 오를 때마다 ', `${LAPSE}℃씩 낮아진다고 셈했어요.`),
      li('단면은 높이만 맞춘 그림이에요. 실제로 다섯 도시는 한 줄 위에 있지 않아요.'),
      ...SOURCES.map((t) => li(`기후 그래프 ${t}`)),
      li('선생님께: 감률 0.5℃는 네 고산 도시의 관측 연평균을 마나우스와 견주어 맞춘 값이에요(대류권 평균 0.65℃보다 작음). 라파스는 골짜기 안쪽이라 모형보다 2~3℃ 따뜻해요.'))));

  // ---------- 단면 그리기 ----------
  let geo = null;   // 마지막으로 그린 좌표계 (끌기에서 씀)
  let dyn = null;   // 다시 그리지 않고 옮기는 요소들
  function drawSection() {
    const k = boardK(root);
    clear(secSvg);
    secSvg.setAttribute('viewBox', `0 0 ${SW} ${SH}`);
    const axisW = 64 * k, shaftW = Math.min(96 * k, SW * 0.14), gap = 10 * k;
    const top = 26 * k, bottom = 8 * k;
    const x0 = axisW + shaftW + gap * 2, x1 = SW - 10 * k;
    const yOf = (z) => top + ((Z_MAX - z) / (Z_MAX - Z_MIN)) * (SH - top - bottom);
    const xOf = (x) => x0 + x * (x1 - x0);
    const shaftX = axisW + gap;
    geo = { yOf, top, bottom, shaftX, shaftW, x0, x1, k };

    const defs = h('defs', {}, s('clipPath', { id: `${pid}-clip` }, h('rect', { x: x0, y: 0, width: x1 - x0, height: SH })));
    const gBack = h('g', {});
    // 고산 기후 띠 (2,000~4,000m)
    gBack.append(h('rect', { x: x0, y: yOf(4000), width: x1 - x0, height: yOf(2000) - yOf(4000), class: 'alt-band' }));
    // 눈금
    for (let z = 0; z <= 5000; z += 1000) {
      gBack.append(h('line', { x1: x0, x2: x1, y1: yOf(z), y2: yOf(z), class: z === 0 ? 'alt-zero' : 'alt-grid' }));
      gBack.append(h('text', { x: axisW - 6 * k, y: yOf(z), class: 'alt-tick' }, z.toLocaleString('ko-KR')));
    }
    gBack.append(h('text', { x: axisW - 6 * k, y: top - 10 * k, class: 'alt-tick alt-unit' }, '(m)'));
    gBack.append(h('line', { x1: axisW, x2: axisW, y1: yOf(5000), y2: yOf(0), class: 'alt-axis' }));
    // 바다
    const g = h('g', { 'clip-path': `url(#${pid}-clip)` });
    g.append(h('rect', { x: x0, y: yOf(0), width: xOf(COAST_X + 0.02) - x0, height: SH - yOf(0), class: 'alt-sea' }));
    // 땅
    const pts = PROFILE.map(([x, z]) => `${xOf(x).toFixed(1)},${yOf(z).toFixed(1)}`);
    g.append(h('polygon', { points: `${xOf(0)},${SH} ${pts.join(' ')} ${xOf(1)},${SH}`, class: 'alt-land' }));
    g.append(h('polyline', { points: pts.join(' '), class: 'alt-ground' }));
    g.append(h('text', { x: xOf(0.004), y: yOf(0) - 8 * k, class: 'alt-place alt-place-start' }, '태평양'));
    // 열대 우림 (저지의 나무)
    const trees = h('g', { class: 'alt-trees' });
    const step = 15 * k;
    for (let px = xOf(0.7); px < x1 - 4 * k; px += step) {
      const z = profileAt((px - x0) / (x1 - x0));
      const y = yOf(z), r = 6.5 * k;
      trees.append(h('line', { x1: px, x2: px, y1: y, y2: y - r, class: 'alt-trunk' }), h('circle', { cx: px, cy: y - r - r * 0.6, r, class: 'alt-tree' }));
    }
    g.append(trees);
    const fsP = 13 * k, rainX = xOf(0.755), rainY = yOf(profileAt(0.755)) - 22 * k;
    g.append(h('text', { x: rainX, y: rainY, class: 'alt-place' }, '열대 우림'));
    const bandY = yOf(4000) + 16 * k, bandW = fsP * 10.5;
    g.append(h('text', { x: x1 - 6 * k, y: bandY, class: 'alt-place alt-place-end alt-band-t' }, '고산 기후 2,000~4,000m'));
    const fixedBoxes = [
      { x0: x1 - 6 * k - bandW, x1, y0: bandY - fsP, y1: bandY + 4 * k },
      { x0: rainX - fsP * 2.4, x1: rainX + fsP * 2.4, y0: rainY - fsP, y1: rainY + 4 * k },
      { x0: xOf(0), x1: xOf(0) + fsP * 3.3, y0: yOf(0) - 8 * k - fsP, y1: yOf(0) },
    ];
    // 밭과 가축 (고산 기후 지역, 통합사회 1 56쪽 라파스: 밭농사, 가축)
    const fields = h('g', { class: 'alt-fields' });
    for (const [xa, xb] of [[0.465, 0.478], [0.48, 0.492], [0.62, 0.632], [0.635, 0.646]]) {
      const ya = yOf(profileAt(xa)), yb = yOf(profileAt(xb));
      fields.append(h('polygon', { points: `${xOf(xa)},${ya} ${xOf(xb)},${yb} ${xOf(xb)},${yb + 5 * k} ${xOf(xa)},${ya + 5 * k}`, class: 'alt-field' }));
    }
    g.append(fields);
    g.append(alpaca(xOf(0.302), yOf(4058), k));
    secSvg.append(defs, gBack, g);

    // 도시 핀
    const pins = h('g', {});
    const pinEls = new Map();
    // 이름표 자리: 서로 겹치지 않는 첫 후보를 고른다 (칠판 모드에서 글자가 커져도 겹치지 않게)
    const fsN = 14 * k, fsM = 12 * k;
    const placed = [...fixedBoxes];
    const hit = (a) => placed.some((b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0);
    const order = ['elalto', 'lapaz', 'quito', 'bogota', 'manaus'];
    for (const id of order) {
      const c = byId(id);
      const cx = xOf(c.x), cy = yOf(c.elev), dotY = cy - 12 * k;
      const w = Math.max(c.name.replace(/\s/g, '').length * fsN * 1.02 + (c.name.includes(' ') ? fsN * 0.3 : 0), fmtM(c.elev).length * fsM * 0.6) + 4 * k;
      const hh = fsN + fsM + 4 * k;
      const cand = [];
      const pref = { elalto: ['end', 'start', 'middle'], lapaz: ['start', 'end', 'middle'], quito: ['end', 'start', 'middle'], bogota: ['start', 'end', 'middle'], manaus: ['middle', 'end', 'start'] }[id];
      // 위(하늘) 먼저, 안 되면 땅 속 아래쪽 (글자 둘레 흰 테로 읽힌다)
      for (const up of [8, 34, 62, 92, -(24 + hh / k), -(48 + hh / k)]) for (const a of pref) cand.push([a, up]);
      let pick = null;
      for (const [a, up] of cand) {
        const ax = a === 'start' ? cx + 7 * k : a === 'end' ? cx - 7 * k : cx;
        const bx0 = a === 'start' ? ax : a === 'end' ? ax - w : ax - w / 2;
        const box = { x0: bx0, x1: bx0 + w, y0: dotY - up * k - hh, y1: dotY - up * k };
        if (up < 0 && box.y1 > SH - 4) continue;
        if (box.x0 < x0 || box.x1 > x1 || box.y0 < 2) continue;
        if (!hit(box)) { pick = { a, ax, box }; break; }
      }
      if (!pick) { const ax = cx; pick = { a: 'middle', ax, box: { x0: cx - w / 2, x1: cx + w / 2, y0: dotY - 8 * k - hh, y1: dotY - 8 * k } }; }
      placed.push(pick.box);
      const below = pick.box.y0 > dotY;
      const ty = pick.box.y1 - 2 * k;
      const ly = below ? pick.box.y0 - 1 * k : pick.box.y1 + 1 * k;
      const lx = pick.a === 'middle' ? cx : pick.a === 'start' ? pick.box.x0 + 2 * k : pick.box.x1 - 2 * k;
      const pg = h('g', { class: 'alt-pin' },
        h('rect', { x: cx - 7 * k, y: cy - 7 * k, width: 6 * k, height: 7 * k, class: 'alt-house' }),
        h('rect', { x: cx + 1 * k, y: cy - 10 * k, width: 6 * k, height: 10 * k, class: 'alt-house' }),
        h('polyline', { points: `${cx},${below ? cy : dotY} ${cx},${ly}${pick.a === 'middle' ? '' : ` ${lx},${ly}`}`, class: 'alt-pin-line' }),
        h('circle', { cx, cy: dotY, r: 3.5 * k, class: 'alt-pin-dot' }),
        h('text', { x: lx, y: ty - fsM - 2 * k, class: 'alt-pin-name', 'text-anchor': pick.a }, c.name),
        h('text', { x: lx, y: ty, class: 'alt-pin-m', 'text-anchor': pick.a }, fmtM(c.elev)));
      pins.append(pg);
      pinEls.set(c.id, pg);
    }
    secSvg.append(pins);

    // 엘리베이터 통로
    const shaft = h('g', { class: 'alt-shaft' },
      h('rect', { x: shaftX, y: yOf(5000) - cabinH(geo) - 4 * k, width: shaftW, height: yOf(0) - yOf(5000) + cabinH(geo) + 4 * k, class: 'alt-shaft-bg' }),
      h('line', { x1: shaftX + 5 * k, x2: shaftX + 5 * k, y1: yOf(5000) - cabinH(geo) - 4 * k, y2: yOf(0), class: 'alt-rail' }),
      h('line', { x1: shaftX + shaftW - 5 * k, x2: shaftX + shaftW - 5 * k, y1: yOf(5000) - cabinH(geo) - 4 * k, y2: yOf(0), class: 'alt-rail' }),
      h('text', { x: shaftX + shaftW / 2, y: top - 10 * k, class: 'alt-shaft-t' }, '엘리베이터'));
    secSvg.append(shaft);
    // 지금 높이 선, 칸, 기온 말풍선
    const level = h('line', { x1: shaftX + shaftW, x2: x1, class: 'alt-level' });
    const cabin = h('g', { class: 'alt-cabin', tabindex: st.started ? 0 : -1, role: 'slider', 'aria-label': '엘리베이터 높이', 'aria-valuemin': 0, 'aria-valuemax': H_MAX });
    const bubble = h('g', { class: 'alt-bubble' });
    secSvg.append(level, cabin, bubble);
    dyn = { level, cabin, bubble, pinEls };
    cabin.addEventListener('keydown', onKey);
    placeDynamic();
  }

  function alpaca(x, y, k) {
    // 옆모습 알파카 한 마리. 교과서 11쪽 안데스 산지 여행 글의 「알파카」
    const u = 1.15 * k;
    const g = h('g', { class: 'alt-alpaca' });
    for (const dx of [-4.2, -2.4, 2.2, 4]) g.append(h('line', { x1: x + dx * u, x2: x + dx * u, y1: y - 5 * u, y2: y, class: 'alt-alpaca-leg' }));
    g.append(h('ellipse', { cx: x, cy: y - 6.5 * u, rx: 6 * u, ry: 3 * u, class: 'alt-alpaca-body' }));
    g.append(h('path', { d: `M${x + 3.6 * u},${y - 8 * u} L${x + 4.6 * u},${y - 15 * u} L${x + 6.6 * u},${y - 15 * u} L${x + 6.2 * u},${y - 8.5 * u} Z`, class: 'alt-alpaca-body' }));
    g.append(h('ellipse', { cx: x + 6.3 * u, cy: y - 15.4 * u, rx: 2.1 * u, ry: 1.3 * u, class: 'alt-alpaca-body' }));
    g.append(h('line', { x1: x + 5 * u, x2: x + 4.7 * u, y1: y - 16.3 * u, y2: y - 18.2 * u, class: 'alt-alpaca-leg' }));
    return g;
  }

  /** 엘리베이터 칸 높이: 5,000m 에 서도 통로 위(6,000m 선) 안에 들어오게 */
  const cabinH = (gm) => Math.min(70 * gm.k, (gm.yOf(5000) - gm.yOf(Z_MAX)) * 0.92);

  /** 높이에 따라 칸, 선, 핀 강조, 말풍선만 옮긴다 (매 프레임) */
  function placeDynamic() {
    if (!geo || !dyn) return;
    const { yOf, shaftX, shaftW, k, x1 } = geo;
    const y = yOf(st.h);
    dyn.level.setAttribute('y1', y); dyn.level.setAttribute('y2', y);
    dyn.level.setAttribute('x2', x1);
    // 칸
    const cw = shaftW - 14 * k, ch = cabinH(geo);
    const cx = shaftX + 7 * k, cy = y - ch;
    clear(dyn.cabin);
    dyn.cabin.append(h('rect', { x: cx, y: cy, width: cw, height: ch, rx: 4 * k, class: 'alt-cabin-box' }));
    dyn.cabin.append(person(cx + cw / 2, y - 3 * k, ch * 0.86, clothingAt(tempAt(st.h)), k));
    dyn.cabin.setAttribute('aria-valuenow', String(st.h));
    dyn.cabin.setAttribute('aria-valuetext', `해발 ${fmtM(st.h)}, 연평균 기온 약 ${fmtT(tempAt(st.h))}`);
    dyn.cabin.setAttribute('tabindex', st.started ? '0' : '-1');
    dyn.cabin.classList.toggle('is-off', !st.started);
    // 기온 말풍선 (칸 오른쪽, 선 위)
    clear(dyn.bubble);
    const t = `${fmtT(tempAt(st.h))}`;
    // 엘리베이터 통로 안: 칸 위에 자리가 있으면 위, 없으면 칸 아래
    const bx = shaftX + shaftW / 2, need = 50 * k;
    const above = cy - need > yOf(5000) - 4 * k;
    const by = above ? cy - 8 * k : y + 42 * k;
    dyn.bubble.append(
      h('text', { x: bx, y: by - 23 * k, class: 'alt-bub-m' }, `해발 ${fmtM(st.h)}`),
      h('text', { x: bx, y: by, class: 'alt-bub-t' }, t));
    // 같은 높이 도시
    const near = nearestCity(st.h, CITIES);
    for (const [id, el] of dyn.pinEls) el.classList.toggle('is-near', near.near && near.city.id === id);
  }

  /** 사람 그림: 발 위치 (fx, fy), 키 hh. 옷차림 단계에 따라 소매, 겉옷, 모자, 목도리 */
  function person(fx, fy, hh, cloth, k) {
    const g = h('g', { class: `alt-person alt-c-${cloth}` });
    const u = hh / 10;
    const headR = u * 1.05, neck = fy - u * 7.6;
    const sw = Math.max(1.6, 1.6 * k);
    // 다리
    g.append(h('line', { x1: fx - u * 0.7, x2: fx - u * 0.8, y1: fy - u * 3.6, y2: fy, class: 'alt-leg', 'stroke-width': u * 0.9 }));
    g.append(h('line', { x1: fx + u * 0.7, x2: fx + u * 0.8, y1: fy - u * 3.6, y2: fy, class: 'alt-leg', 'stroke-width': u * 0.9 }));
    // 팔(살)
    g.append(h('line', { x1: fx - u * 1.7, x2: fx - u * 2.3, y1: neck + u * 0.6, y2: fy - u * 3.9, class: 'alt-skin-l', 'stroke-width': u * 0.7 }));
    g.append(h('line', { x1: fx + u * 1.7, x2: fx + u * 2.3, y1: neck + u * 0.6, y2: fy - u * 3.9, class: 'alt-skin-l', 'stroke-width': u * 0.7 }));
    // 몸(옷)
    g.append(h('rect', { x: fx - u * 1.7, y: neck, width: u * 3.4, height: u * 4.2, rx: u * 0.5, class: 'alt-shirt' }));
    // 소매
    const sleeve = cloth === 'short' ? 1.2 : 3.4;
    for (const dir of [-1, 1]) {
      const xa = fx + dir * u * 1.7, ya = neck + u * 0.6;
      const t = sleeve / 3.4;
      g.append(h('line', { x1: xa, y1: ya, x2: xa + dir * u * 0.6 * t, y2: ya + (fy - u * 3.9 - ya) * t, class: cloth === 'short' || cloth === 'long' ? 'alt-sleeve' : 'alt-coat-l', 'stroke-width': u * 0.95 }));
    }
    // 겉옷
    if (cloth === 'jacket' || cloth === 'coat' || cloth === 'thick') {
      const len = cloth === 'jacket' ? 4.4 : 5.8;
      g.append(h('path', { d: `M${fx - u * 1.9},${neck} h${u * 1.3} v${u * len} h${-u * 1.3} z M${fx + u * 1.9},${neck} h${-u * 1.3} v${u * len} h${u * 1.3} z`, class: 'alt-coat' }));
    }
    // 목도리
    if (cloth === 'coat' || cloth === 'thick') g.append(h('rect', { x: fx - u * 1.3, y: neck - u * 0.4, width: u * 2.6, height: u * 0.8, rx: u * 0.3, class: 'alt-scarf' }));
    // 머리
    g.append(h('circle', { cx: fx, cy: neck - headR - u * 0.2, r: headR, class: 'alt-skin', 'stroke-width': sw * 0.4 }));
    if (cloth === 'thick') g.append(h('path', { d: `M${fx - headR * 1.05},${neck - headR - u * 0.3} a${headR * 1.05},${headR * 1.05} 0 0 1 ${headR * 2.1},0 z`, class: 'alt-hat' }));
    return g;
  }

  // ---------- 기후 그래프 ----------
  function drawGraph() {
    const city = byId(st.city);
    graphName.textContent = '기후 그래프';
    clear(legend);
    legend.append(
      h('span', { class: 'alt-key' }, keySw(false), LOW.name),
      h('span', { class: 'alt-key' }, keySw(true), city.name));
    for (const b of citySeg.children) b.setAttribute('aria-pressed', String(b.dataset.city === st.city));
    tableBtn.setAttribute('aria-pressed', String(st.table));
    tableBtn.disabled = !st.started;
    for (const b of citySeg.children) b.disabled = !st.started;
    gLock.hidden = st.started;
    gSvg.style.visibility = st.started && !st.table ? 'visible' : 'hidden';
    gTable.hidden = !st.started || !st.table;
    const sa = summary(LOW), sb = summary(city);
    gSvg.setAttribute('aria-label', `${LOW.name}: 연평균 ${sa.mean}℃, 가장 따뜻한 달과 추운 달 차이 ${sa.range}℃, 연 강수량 ${sa.rain.toLocaleString('ko-KR')}mm. ${city.name}: 연평균 ${sb.mean}℃, 차이 ${sb.range}℃, 연 강수량 ${sb.rain.toLocaleString('ko-KR')}mm.`);
    if (!st.started) { clear(gSvg); return; }
    if (st.table) { drawTable(city); return; }

    const k = boardK(root);
    clear(gSvg);
    gSvg.setAttribute('viewBox', `0 0 ${GW} ${GH}`);
    const left = 46 * k, right = 54 * k, top = 26 * k, bottom = 26 * k;
    const px0 = left, px1 = GW - right, py0 = top, py1 = GH - bottom;
    const { tMin, tMax, rMax, steps } = SCALE;
    const yT = (t) => py1 - ((t - tMin) / (tMax - tMin)) * (py1 - py0);
    const yR = (r) => py1 - (r / rMax) * (py1 - py0);
    const bw = (px1 - px0) / 12;
    const xm = (i) => px0 + bw * (i + 0.5);
    const g = h('g', {});
    for (let j = 0; j <= steps; j++) {
      const t = tMin + j * 10, y = yT(t);
      g.append(h('line', { x1: px0, x2: px1, y1: y, y2: y, class: t === 0 ? 'alt-zero' : 'alt-grid' }));
      g.append(h('text', { x: px0 - 6 * k, y, class: 'alt-tick alt-tick-t' }, String(t)));
      g.append(h('text', { x: px1 + 6 * k, y, class: 'alt-tick alt-tick-r' }, String(j * (rMax / steps))));
    }
    g.append(h('text', { x: px0 - 6 * k, y: py0 - 12 * k, class: 'alt-tick alt-tick-t alt-axt-t' }, '기온(℃)'));
    g.append(h('text', { x: px1 + 6 * k, y: py0 - 12 * k, class: 'alt-tick alt-tick-r alt-axt-r' }, '강수량(mm)'));
    const every = bw < 30 * k ? 2 : 1;
    for (let i = 0; i < 12; i++) if (i % every === 0) g.append(h('text', { x: xm(i), y: py1 + 15 * k, class: 'alt-month' }, i === 11 || (every === 2 && i === 10) ? `${i + 1}(월)` : String(i + 1)));
    // 강수 막대 (각진 네모)
    const barW = Math.max(3, bw * 0.34);
    for (let i = 0; i < 12; i++) {
      g.append(h('rect', { x: xm(i) - barW - 1, y: yR(LOW.rain[i]), width: barW, height: py1 - yR(LOW.rain[i]), class: 'alt-rain' }));
      g.append(h('rect', { x: xm(i) + 1, y: yR(city.rain[i]), width: barW, height: py1 - yR(city.rain[i]), class: 'alt-rain-hollow' }));
    }
    // 기온 선
    const line = (c, cls) => h('polyline', { points: c.temp.map((t, i) => `${xm(i).toFixed(1)},${yT(t).toFixed(1)}`).join(' '), class: cls });
    g.append(line(LOW, 'alt-temp'), line(city, 'alt-temp alt-temp-dash'));
    for (let i = 0; i < 12; i++) {
      g.append(h('circle', { cx: xm(i), cy: yT(LOW.temp[i]), r: 3.4 * k, class: 'alt-temp-dot' }));
      g.append(h('rect', { x: xm(i) - 3 * k, y: yT(city.temp[i]) - 3 * k, width: 6 * k, height: 6 * k, class: 'alt-temp-sq' }));
    }
    // 선 이름표 (1월 점 위)
    // 선 이름표: 6월과 7월 사이(막대가 낮은 때) 선 위
    const mx = (xm(5) + xm(6)) / 2;
    g.append(h('text', { x: mx, y: yT((LOW.temp[5] + LOW.temp[6]) / 2) - 9 * k, class: 'alt-line-name' }, LOW.name));
    g.append(h('text', { x: mx, y: yT((city.temp[5] + city.temp[6]) / 2) - 9 * k, class: 'alt-line-name' }, city.name));
    gSvg.append(g);
  }
  function keySw(hollow) {
    return s('svg', { class: 'alt-key-sw', viewBox: '0 0 34 16', 'aria-hidden': 'true' },
      s('rect', { x: 2, y: 4, width: 8, height: 12, class: hollow ? 'alt-rain-hollow' : 'alt-rain' }),
      s('line', { x1: 14, x2: 33, y1: 6, y2: 6, class: hollow ? 'alt-temp alt-temp-dash' : 'alt-temp' }));
  }
  function drawTable(city) {
    clear(gTable);
    const th = (t) => h('th', { scope: 'col', class: 'alt-cell' }, t);
    const td = (t) => h('td', { class: 'alt-cell' }, t);
    const rh = (t) => h('th', { scope: 'row', class: 'alt-cell' }, t);
    const tb = h('tbody', {});
    for (let i = 0; i < 12; i++) {
      tb.append(h('tr', {}, rh(`${i + 1}월`),
        td(LOW.temp[i].toFixed(1)), td(LOW.rain[i].toFixed(1)),
        td(city.temp[i].toFixed(1)), td(city.rain[i].toFixed(1))));
    }
    const sa = summary(LOW), sb = summary(city);
    tb.append(h('tr', { class: 'alt-tr-sum' }, rh('일 년'),
      td(`평균 ${sa.mean}`), td(`합 ${sa.rain.toLocaleString('ko-KR')}`),
      td(`평균 ${sb.mean}`), td(`합 ${sb.rain.toLocaleString('ko-KR')}`)));
    gTable.append(h('table', { class: 'dc-table alt-table' },
      h('thead', {}, h('tr', {}, th('월'), th(`${LOW.name} 기온(℃)`), th(`${LOW.name} 강수량(mm)`), th(`${city.name} 기온(℃)`), th(`${city.name} 강수량(mm)`))),
      tb));
  }

  // ---------- 조작판 맞추기 ----------
  const live = h('p', { class: 'dc-sr-only', 'aria-live': 'polite' });
  panel.append(live);
  let liveTimer = 0;
  function syncPanel() {
    for (const b of optBtns) b.setAttribute('aria-pressed', String(b.dataset.city === st.guess));
    startBtn.disabled = !st.guess;
    guessBlock.hidden = st.started;
    guessDone.hidden = !st.started;
    if (st.started) {
      clear(guessDone);
      guessDone.append('내 예상: ', h('b', {}, byId(st.guess).name));
    }
    lockBanner.hidden = st.started;
    range.disabled = !st.started;
    for (const b of goBtns) b.disabled = !st.started;
    cmpBlock.hidden = !st.started;
    if (st.h >= 2000) st.climbed = true;
    cmpBtn.disabled = !st.climbed;
    cmpHint.hidden = !!st.climbed || st.compared;
    readout.classList.toggle('is-off', !st.started);
    hOut.textContent = fmtM(st.h);
    range.value = st.h;
    const t = tempAt(st.h);
    tBig.textContent = fmtT(t);
    const near = nearestCity(st.h, CITIES);
    $('.alt-r-city').textContent = near.near ? `${near.city.name} (${fmtM(near.city.elev)})` : `${near.city.name} (${fmtM(Math.abs(near.diff))} ${near.diff > 0 ? '위' : '아래'})`;
    $('.alt-r-obs').textContent = `${summary(near.city).mean.toFixed(1)}℃`;
    $('.alt-r-cloth').textContent = CLOTHES[clothingAt(t)];
    const z = ZONES[zoneAt(st.h)];
    $('.alt-r-zone').textContent = z.name;
    $('.alt-r-zonetext').textContent = z.text;
    for (const b of goBtns) b.setAttribute('aria-pressed', String(near.near && near.city.id === b.dataset.city && Math.abs(near.diff) < 1));
  }
  function announce() {
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
      const near = nearestCity(st.h, CITIES);
      live.textContent = `해발 ${fmtM(st.h)}, 연평균 기온 약 ${fmtT(tempAt(st.h))}. 가장 가까운 도시 ${near.city.name}.`;
    }, 400);
  }
  function setH(v, snap) {
    st.h = snap ? clampHeight(v) : Math.max(0, Math.min(H_MAX, v));
    placeDynamic();
    syncPanel();
    announce();
  }

  // ---------- 조작 ----------
  function start() {
    if (!st.guess) return;
    st.started = true;
    syncPanel();
    drawGraph();
    placeDynamic();
    dyn?.cabin.focus();
  }
  function stopAnim() { if (st.anim) cancelAnimationFrame(st.anim); st.anim = 0; }
  function animTo(target) {
    stopAnim();
    const from = st.h;
    if (reduceMotion() || typeof requestAnimationFrame !== 'function') { setH(target, false); return; }
    const t0 = performance.now(), dur = Math.min(1100, 350 + Math.abs(target - from) * 0.15);
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const e = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
      setH(from + (target - from) * e, false);
      if (p < 1) st.anim = requestAnimationFrame(tick); else { st.anim = 0; setH(target, false); }
    };
    st.anim = requestAnimationFrame(tick);
  }
  function onKey(e) {
    if (!st.started) return;
    const big = e.shiftKey ? 500 : 50;
    const map = { ArrowUp: big, ArrowRight: big, ArrowDown: -big, ArrowLeft: -big, PageUp: 500, PageDown: -500 };
    if (e.key in map) { e.preventDefault(); stopAnim(); setH(st.h + map[e.key], true); }
    else if (e.key === 'Home') { e.preventDefault(); stopAnim(); setH(0, true); }
    else if (e.key === 'End') { e.preventDefault(); stopAnim(); setH(H_MAX, true); }
  }
  // 끌기: 엘리베이터 통로 안을 누르고 위아래로
  let dragging = false;
  const hFromEvent = (e) => {
    const b = secSvg.getBoundingClientRect();
    const sy = (e.clientY - b.top) * (SH / b.height);
    const { yOf } = geo;
    const z = Z_MAX - ((sy - geo.top) / (yOf(Z_MIN) - geo.top)) * (Z_MAX - Z_MIN);
    return z;
  };
  const inShaft = (e) => {
    const b = secSvg.getBoundingClientRect();
    const sx = (e.clientX - b.left) * (SW / b.width);
    return geo && sx >= geo.shaftX - 6 && sx <= geo.shaftX + geo.shaftW + 6;
  };
  secSvg.addEventListener('pointerdown', (e) => {
    if (!st.started || !geo || !inShaft(e)) return;
    dragging = true; stopAnim();
    secSvg.setPointerCapture?.(e.pointerId);
    setH(hFromEvent(e), true);
    e.preventDefault();
  });
  secSvg.addEventListener('pointermove', (e) => {
    if (!dragging) { secSvg.classList.toggle('is-grab', !!(st.started && geo && inShaft(e))); return; }
    setH(hFromEvent(e), true);
  });
  const endDrag = () => { dragging = false; };
  secSvg.addEventListener('pointerup', endDrag);
  secSvg.addEventListener('pointercancel', endDrag);

  function compare() {
    st.compared = true;
    cmpBtn.hidden = true;
    cmpHint.hidden = true;
    cmpOut.hidden = false;
    clear(cmpOut);
    const right = st.guess === PREDICT_ANSWER;
    const mark = s('svg', { class: 'ds-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' },
      right ? s('polyline', { points: '4 12 10 18 20 6' }) : s('path', { d: 'M12 8v5M12 16.5v.5M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z' }));
    const fb = h('div', { class: `dc-feedback ${right ? 'dc-feedback--ok' : 'dc-feedback--hint'}`, role: 'status' }, mark,
      right ? '내 예상이 교과서와 같아요.' : '교과서는 고산 도시 쪽이 사람이 살기에 알맞다고 해요.');
    const q = (text, page) => h('blockquote', { class: 'alt-quote' }, h('p', { class: 'alt-quote-t' }, text), h('p', { class: 'alt-quote-p' }, page));
    cmpOut.append(fb,
      q('적도 주변 안데스 산지의 해발 고도 2,000~4,000m 지역에는 연중 날씨가 온화한 고산 기후가 나타난다. 이 지역은 무더운 평지보다 인간 생활에 적합하여 예로부터 잉카 문명 등이 발달하였고, 현재에도 콜롬비아와 볼리비아, 에콰도르의 수도를 비롯한 많은 고산 도시가 분포해 있다.', '사회 ① 87쪽'),
      q('저위도의 고산 지역은 해발 고도가 높아 우리나라 봄 날씨와 비슷하다.', '사회 ① 241쪽 (보고타 기후 그래프)'),
      h('p', { class: 'alt-small' }, '교과서 기후 그래프(『이과연표』, 2023)에서도 마나우스는 일 년 내내 27℃ 안팎, 보고타는 일 년 내내 14℃ 안팎이에요. 두 도시 모두 기온 변화가 작고, 보고타는 높은 만큼 서늘해요.'),
      h('p', { class: 'alt-small alt-think' }, h('b', {}, '이야기해 보기 '), '보고타와 마나우스의 기온과 강수량은 어떻게 다른가요? 이런 차이가 나타나는 까닭은 무엇일까요? (86쪽 활동 3)'));
  }

  // ---------- 크기와 설정 ----------
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver((entries) => {
      for (const en of entries) {
        const w = Math.round(en.contentRect.width), hh = Math.round(en.contentRect.height);
        if (w <= 0 || hh <= 0) continue;
        if (en.target === secBox && (w !== SW || hh !== SH)) { SW = w; SH = hh; drawSection(); }
        if (en.target === graphBox && (w !== GW || hh !== GH)) { GW = w; GH = hh; drawGraph(); }
      }
    }).observe(secBox);
  }
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver((entries) => {
      const b = entries[0].contentRect;
      const w = Math.round(b.width), hh = Math.round(b.height);
      if (w > 0 && hh > 0 && (w !== GW || hh !== GH)) { GW = w; GH = hh; drawGraph(); }
    }).observe(graphBox);
  }
  root.addEventListener('dc:layout', () => { drawSection(); drawGraph(); });

  drawSection();
  drawGraph();
  syncPanel();
}

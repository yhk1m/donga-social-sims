// © 2026 김용현
// 숲을 태우고 옮겨 가는 농사: 이동식 화전 농업 (사회 ① 68쪽, 80쪽 서술형 3번)
//   무대 위: 위에서 본 열대 숲 12 x 8 칸과 가운데 마을. 칸 상태는 색과 함께 그림(나무 수, 풀, 밭고랑과 햇수 숫자, 갈라진 금,
//   가지런한 점, 불꽃)으로도 나눈다. 무대 아래: 해마다 숲 넓이와 수확 꺾은선 두 개(표로도 볼 수 있다).
//   조작: 태울 칸 누르기(방향키와 Enter도), 다음 해로(주요 버튼), 자동으로 해 넘기기, 마을 인구, 플랜테이션으로 바꾸기.
//   계산은 model.js(순수 함수). 그림은 SVG 를 실제 표시 크기로 그리고(ResizeObserver), 칠판 모드에서는 boardK 배로 여백과 선을 키워 다시 그린다.
// 규칙(EMBED_RULES.md): DOM 은 h()/s() 로만, 검색은 root 안에서만.
import { createShell, addBlock, boardK } from '../../src/shared/shell.js';
import { h, s, icon, clear } from '../../src/shared/dom.js';
import './style.css';
import {
  COLS, ROWS, POP, MAX_YEARS, PLANT_COLS, VILLAGE, YEAR_FACTOR, YMAX,
  createLand, step, autoPick, expectedHarvest, toPlantation, compareFutures, stageOf, canBurn, willBarren, firstYield,
  forestCount, barrenCount, fieldCount, restCount, plantationCount, matureCount,
} from './model.js';

const POP_ITEMS = [['few', '적음', POP.few], ['mid', '보통', POP.mid], ['many', '많음', POP.many]];
const STAGE_NAME = {
  mature: '다 자란 숲', young: '어린 숲', rest: '쉬는 땅', field1: '밭 1년째', field2: '밭 2년째', field3: '밭 3년째',
  barren: '황폐한 땅', plantation: '카카오 농장', village: '마을',
};
const LEGEND = [
  ['mature', '다 자란 숲'], ['young', '어린 숲'], ['rest', '쉬는 땅'], ['field1', '밭 (숫자는 지은 햇수)'],
  ['barren', '황폐한 땅'], ['plantation', '카카오 농장 (플랜테이션)'], ['burn', '올해 태울 칸'],
];
const AUTO_MS = 700;
const fmt = (v) => `${Math.round(v)}`;
// 알림 아이콘(공통 ICONS 에 없어 여기서 만든다): 주의는 세모와 느낌표, 충분은 체크
const MARKS = {
  warn: [['path', { d: 'M12 3 L22 20 L2 20 Z' }], ['line', { x1: 12, y1: 9.5, x2: 12, y2: 14 }], ['line', { x1: 12, y1: 17, x2: 12, y2: 17.01 }]],
  ok: [['polyline', { points: '4 12.5 9.5 18 20 6.5' }]],
};
const mark = (name) => s('svg', { class: 'ds-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, MARKS[name].map(([t, a]) => s(t, a)));
let uid = 0;

export default function mount(root) {
  const { stage, panel } = createShell(root, 's1-u4-shifting', { dark: true });
  const pid = `sc${++uid}`;

  const st = {
    land: createLand(),
    pop: 'mid',
    picks: new Set(),
    cursor: 2 * COLS + 2,
    timer: 0,
    last: null,          // 지난해 보고
    plantYear: null,     // 플랜테이션으로 바꾼 해
    compare: null,
    view: 'graph',
  };
  const need = () => POP[st.pop];

  // ───────── 무대 ─────────
  stage.classList.add('sc-stage');
  const yearEl = h('p', { class: 'sc-year' });
  const yearSub = h('p', { class: 'sc-year-sub' });
  const hoverEl = h('p', { class: 'sc-hover', 'aria-hidden': 'true' });
  const head = h('div', { class: 'sc-head' }, h('div', { class: 'sc-head-text' }, yearEl, yearSub), hoverEl);

  let MW = 800, MH = 420;
  const map = h('svg', {
    class: 'sc-map', viewBox: `0 0 ${MW} ${MH}`, tabindex: '0', role: 'application',
    'aria-label': '땅 지도. 방향키로 칸을 옮기고 Enter나 Space로 올해 태울 칸을 고르거나 풀어요',
    'aria-describedby': `${pid}-live`,
  });
  const live = h('p', { class: 'dc-sr-only', id: `${pid}-live`, 'aria-live': 'polite' });
  const legend = h('ul', { class: 'sc-legend', 'aria-label': '칸 보기' });
  const mapWrap = h('div', { class: 'sc-mapwrap' }, map);
  const mapBox = h('div', { class: 'sc-mapbox' }, mapWrap, legend, live);

  // 그래프 카드
  const tabGraph = h('button', { type: 'button', class: 'ds-seg-btn', role: 'tab', on: { click: () => { st.view = 'graph'; drawGraphArea(); } } }, '그래프');
  const tabTable = h('button', { type: 'button', class: 'ds-seg-btn', role: 'tab', on: { click: () => { st.view = 'table'; drawGraphArea(); } } }, '표');
  const gKeys = h('div', { class: 'sc-gkeys' },
    h('span', { class: 'sc-gkey' }, h('span', { class: 'sc-gsw sc-gsw-forest' }), '숲 넓이'),
    h('span', { class: 'sc-gkey' }, h('span', { class: 'sc-gsw sc-gsw-harvest' }), '수확'),
    h('span', { class: 'sc-gkey' }, h('span', { class: 'sc-gsw sc-gsw-need' }), '필요한 식량'));
  const gHead = h('div', { class: 'sc-ghead' },
    h('h2', { class: 'sc-gtitle' }, '해마다 숲 넓이와 수확'), gKeys,
    h('div', { class: 'ds-seg sc-gtabs', role: 'tablist', 'aria-label': '그래프와 표' }, tabGraph, tabTable));
  let GW = 800, GH = 200;
  const graph = h('svg', { class: 'sc-graph', viewBox: `0 0 ${GW} ${GH}`, role: 'img' });
  const graphBox = h('div', { class: 'sc-graphbox' }, graph);
  const tableBox = h('div', { class: 'sc-tablebox dc-scroll', hidden: true, tabindex: '0', 'aria-label': '해마다 숲 넓이와 수확 표' });
  const gCard = h('section', { class: 'sc-gcard', 'aria-label': '해마다 숲 넓이와 수확' }, gHead, graphBox, tableBox);
  stage.append(head, mapBox, gCard);

  // ───────── 칸 그림 ─────────
  const rectA = (x, y, w, hh, cls) => h('rect', { x, y, width: w, height: hh, class: cls });
  function trees(g, x, y, z, n) {
    const spots = n === 3 ? [[0.3, 0.36, 0.2], [0.7, 0.34, 0.19], [0.5, 0.7, 0.21]] : [[0.36, 0.42, 0.15], [0.66, 0.64, 0.14]];
    for (const [px, py, pr] of spots) {
      g.append(h('line', { x1: x + px * z, y1: y + (py + pr * 0.6) * z, x2: x + px * z, y2: y + (py + pr * 1.4) * z, class: 'sc-trunk' }));
      g.append(h('circle', { cx: x + px * z, cy: y + py * z, r: pr * z, class: 'sc-crown' }));
    }
  }
  function grass(g, x, y, z) {
    for (const [px, py] of [[0.25, 0.35], [0.62, 0.3], [0.42, 0.68], [0.78, 0.7]]) {
      const bx = x + px * z, by = y + py * z, w = 0.08 * z, hh = 0.14 * z;
      g.append(h('polyline', { points: `${bx - w},${by - hh} ${bx},${by} ${bx + w},${by - hh}`, class: 'sc-grass' }));
    }
  }
  function furrows(g, x, y, z, yr) {
    for (let k = 0; k < 3; k++) {
      const yy = y + (0.3 + k * 0.2) * z;
      g.append(h('line', { x1: x + 0.14 * z, y1: yy, x2: x + 0.62 * z, y2: yy, class: 'sc-furrow' }));
    }
    g.append(h('text', { x: x + 0.8 * z, y: y + 0.5 * z, class: 'sc-fyear', style: { fontSize: `${(0.42 * z).toFixed(1)}px` } }, String(yr)));
  }
  function cracks(g, x, y, z) {
    g.append(h('polyline', { points: [[0.15, 0.3], [0.38, 0.45], [0.33, 0.62], [0.58, 0.78], [0.85, 0.72]].map(([a, b]) => `${x + a * z},${y + b * z}`).join(' '), class: 'sc-crack' }));
    g.append(h('polyline', { points: [[0.55, 0.15], [0.6, 0.35], [0.8, 0.42]].map(([a, b]) => `${x + a * z},${y + b * z}`).join(' '), class: 'sc-crack' }));
  }
  function rowsDots(g, x, y, z) {
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) g.append(h('circle', { cx: x + (0.22 + a * 0.28) * z, cy: y + (0.22 + b * 0.28) * z, r: 0.085 * z, class: 'sc-pdot' }));
  }
  function flame(g, x, y, z) {
    const cx = x + 0.5 * z, by = y + 0.82 * z, w = 0.26 * z, t = y + 0.16 * z;
    g.append(h('path', {
      d: `M${cx},${t} C${cx + w * 0.4},${t + 0.22 * z} ${cx + w * 1.25},${t + 0.34 * z} ${cx + w},${by - 0.14 * z} C${cx + w * 0.8},${by} ${cx - w * 0.8},${by} ${cx - w},${by - 0.14 * z} C${cx - w * 1.1},${t + 0.36 * z} ${cx - w * 0.3},${t + 0.3 * z} ${cx},${t} Z`,
      class: 'sc-flame',
    }));
  }
  /** 칸 하나(또는 범례 견본)를 g 에 그린다 */
  function drawCell(g, kind, x, y, z, yr = 1) {
    const pad = Math.max(0.6, z * 0.025);
    g.append(rectA(x + pad, y + pad, z - pad * 2, z - pad * 2, `sc-cellbg sc-bg-${kind.startsWith('field') ? 'field' : kind}${kind.startsWith('field') ? ` sc-fy${yr}` : ''}`));
    if (kind === 'mature') trees(g, x, y, z, 3);
    else if (kind === 'young') trees(g, x, y, z, 2);
    else if (kind === 'rest') grass(g, x, y, z);
    else if (kind.startsWith('field')) furrows(g, x, y, z, yr);
    else if (kind === 'barren') cracks(g, x, y, z);
    else if (kind === 'plantation') rowsDots(g, x, y, z);
  }

  // 범례
  function drawLegend() {
    clear(legend);
    const k = boardK(root);
    const z = Math.round(22 * k);
    for (const [kind, name] of LEGEND) {
      const sw = h('svg', { class: 'sc-lsw', viewBox: `0 0 ${z} ${z}`, width: z, height: z, 'aria-hidden': 'true' });
      if (kind === 'burn') { drawCell(sw, 'mature', 0, 0, z); sw.append(rectA(1.5, 1.5, z - 3, z - 3, 'sc-pick')); flame(sw, 0, 0, z); }
      else drawCell(sw, kind, 0, 0, z, 1);
      legend.append(h('li', { class: 'sc-litem' }, sw, h('span', {}, name)));
    }
  }

  // 지도
  let geo = { z: 30, ox: 0, oy: 0 };
  function drawMap() {
    clear(map);
    map.setAttribute('viewBox', `0 0 ${MW} ${MH}`);
    const z = Math.max(8, Math.floor(Math.min(MW / COLS, MH / ROWS)));
    const ox = Math.floor((MW - z * COLS) / 2), oy = 0;
    geo = { z, ox, oy };
    const k = boardK(root);
    map.append(rectA(ox, oy, z * COLS, z * ROWS, 'sc-mapbg'));
    const cellsG = h('g', {});
    for (const x of st.land.cells) {
      if (x.kind === 'village') continue;
      const g = h('g', { class: 'sc-cell', dataset: { i: String(x.i) } });
      const px = ox + x.c * z, py = oy + x.r * z;
      drawCell(g, stageOf(x), px, py, z, x.year || 1);
      if (st.picks.has(x.i)) { g.append(rectA(px + 2, py + 2, z - 4, z - 4, 'sc-pick')); flame(g, px, py, z); }
      cellsG.append(g);
    }
    map.append(cellsG);
    // 플랜테이션 구역 테두리와 이름
    if (st.land.plantation) {
      map.append(rectA(ox + 1, oy + 1, z * PLANT_COLS - 2, z * ROWS - 2, 'sc-zone'));
      const lw = Math.min(z * PLANT_COLS - 12, 150 * k), lh = 30 * k;
      const lx = ox + (z * PLANT_COLS - lw) / 2, ly = oy + z * ROWS / 2 - lh / 2;
      map.append(h('rect', { x: lx, y: ly, width: lw, height: lh, rx: 6 * k, class: 'sc-zone-tagbg' }));
      map.append(h('text', { x: lx + lw / 2, y: ly + lh / 2, class: 'sc-zone-tag' }, '카카오 농장'));
    }
    // 마을 (가운데 2 x 2 칸)
    const vc = [...VILLAGE].map((i) => st.land.cells[i]);
    const c0 = Math.min(...vc.map((v) => v.c)), r0 = Math.min(...vc.map((v) => v.r));
    const vx = ox + c0 * z, vy = oy + r0 * z;
    const vg = h('g', { class: 'sc-village' });
    vg.append(h('rect', { x: vx + 2, y: vy + 2, width: 2 * z - 4, height: 2 * z - 4, rx: Math.min(10, z * 0.15), class: 'sc-vbg' }));
    for (const [a, b] of [[0.45, 0.5], [1.05, 0.38], [1.55, 0.62], [0.7, 1.02], [1.3, 1.08]]) {
      const hx = vx + a * z, hy = vy + b * z, w = 0.28 * z;
      vg.append(h('path', { d: `M${hx - w},${hy} L${hx},${hy - w * 0.8} L${hx + w},${hy} L${hx + w * 0.8},${hy} L${hx + w * 0.8},${hy + w * 0.75} L${hx - w * 0.8},${hy + w * 0.75} L${hx - w * 0.8},${hy} Z`, class: 'sc-house' }));
    }
    vg.append(h('text', { x: vx + z, y: vy + 1.62 * z, class: 'sc-vname', style: { fontSize: `${Math.max(12, Math.min(0.34 * z, 17 * k)).toFixed(1)}px` } }, `마을 ${need()}명`));
    map.append(vg);
    // 키보드 자리
    const cx = st.cursor % COLS, cy = Math.floor(st.cursor / COLS);
    map.append(h('rect', { x: ox + cx * z + 1.5, y: oy + cy * z + 1.5, width: z - 3, height: z - 3, class: 'sc-cursor' }));
  }

  function cellText(i) {
    const x = st.land.cells[i];
    const where = `${x.c + 1}열 ${x.r + 1}행`;
    if (x.kind === 'village') return `${where}, 마을`;
    let t = `${where}, ${STAGE_NAME[stageOf(x)]}`;
    if (canBurn(x)) {
      t += `, 땅심 ${Math.round(x.h * 100)}%, 태우면 첫해 ${firstYield(x).toFixed(1)}명분`;
      if (willBarren(x)) t += ', 덜 쉰 땅이라 3년 농사 뒤 황폐해져요';
      if (st.picks.has(x.i)) t += ', 올해 태울 칸으로 골랐어요';
    } else if (x.kind === 'field') t += `, 올해 ${(YMAX * x.h0 * YEAR_FACTOR[x.year - 1]).toFixed(1)}명분쯤 거둬요`;
    else if (x.kind === 'rest') t += `, 땅심 ${Math.round(x.h * 100)}%`;
    return t;
  }

  function togglePick(i) {
    const x = st.land.cells[i];
    if (!x || !canBurn(x)) { live.textContent = `${cellText(i)}. 이 칸은 태울 수 없어요`; return; }
    if (st.picks.has(i)) st.picks.delete(i); else st.picks.add(i);
    live.textContent = cellText(i);
    render();
  }
  const cellAt = (e) => {
    const b = map.getBoundingClientRect();
    const sx = MW / b.width, sy = MH / b.height;
    const px = (e.clientX - b.left) * sx - geo.ox, py = (e.clientY - b.top) * sy - geo.oy;
    const c = Math.floor(px / geo.z), r = Math.floor(py / geo.z);
    return c >= 0 && c < COLS && r >= 0 && r < ROWS ? r * COLS + c : -1;
  };
  map.addEventListener('click', (e) => {
    const i = cellAt(e);
    if (i < 0) return;
    st.cursor = i;
    togglePick(i);
    if (!canBurn(st.land.cells[i])) drawMap();
  });
  map.addEventListener('pointermove', (e) => {
    const i = cellAt(e);
    hoverEl.textContent = i < 0 ? '' : cellText(i);
  });
  map.addEventListener('pointerleave', () => { hoverEl.textContent = ''; });
  map.addEventListener('keydown', (e) => {
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (mv) {
      e.preventDefault();
      const c = Math.min(COLS - 1, Math.max(0, (st.cursor % COLS) + mv[0]));
      const r = Math.min(ROWS - 1, Math.max(0, Math.floor(st.cursor / COLS) + mv[1]));
      st.cursor = r * COLS + c;
      live.textContent = cellText(st.cursor);
      hoverEl.textContent = cellText(st.cursor);
      drawMap();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      togglePick(st.cursor);
      hoverEl.textContent = cellText(st.cursor);
    }
  });
  map.addEventListener('focus', () => { hoverEl.textContent = cellText(st.cursor); });
  map.addEventListener('blur', () => { hoverEl.textContent = ''; });

  // ───────── 그래프 ─────────
  function drawGraph() {
    clear(graph);
    graph.setAttribute('viewBox', `0 0 ${GW} ${GH}`);
    const hist = st.land.history;
    const k = boardK(root);
    const total = COLS * ROWS - VILLAGE.size;
    const xMax = hist.length > 30 ? MAX_YEARS : 30;
    const hMax = Math.ceil(Math.max(need() * 1.3, ...hist.map((r) => Math.max(r.harvest, r.need))) / 10) * 10;
    const gap = 30 * k, left = 44 * k, right = 36 * k, top = 26 * k, bottom = 30 * k;
    const pw = (GW - gap - 2 * left - 2 * right) / 2;
    const ph = Math.max(20, GH - top - bottom);
    const panes = [
      { x0: left, title: '숲 넓이 (칸)', max: total, ticks: [0, 30, 60, 90].filter((v) => v <= total), key: 'forest', cls: 'sc-line-forest' },
      { x0: left + pw + right + gap + left, title: '수확 (명분)', max: hMax, ticks: niceTicks(hMax), key: 'harvest', cls: 'sc-line-harvest' },
    ];
    for (const P of panes) {
      const g = h('g', {});
      const sx = (yr) => P.x0 + (yr / xMax) * pw;
      const sy = (v) => top + ph - (v / P.max) * ph;
      g.append(h('text', { x: P.x0 - 6 * k, y: top - 10 * k, class: 'sc-gaxis-title' }, P.title));
      // 칠판 모드나 낮은 그래프에서 눈금 글자가 겹치지 않게 하나씩 거른다(0 과 맨 위는 남긴다)
      const gapPx = P.ticks.length > 1 ? sy(P.ticks[0]) - sy(P.ticks[1]) : 99;
      const every = Math.max(1, Math.ceil((18 * k) / Math.max(1, gapPx)));
      const ticks = P.ticks.filter((v, j) => j % every === 0);
      for (const v of ticks) {
        g.append(h('line', { x1: P.x0, x2: P.x0 + pw, y1: sy(v), y2: sy(v), class: v === 0 ? 'sc-gbase' : 'sc-ggrid' }));
        g.append(h('text', { x: P.x0 - 6 * k, y: sy(v), class: 'sc-gtick sc-gtick-y' }, String(v)));
      }
      for (let yr = 0; yr <= xMax; yr += 10) {
        g.append(h('text', { x: sx(yr), y: top + ph + 18 * k, class: 'sc-gtick sc-gtick-x' }, yr === 0 ? '0' : `${yr}`));
      }
      g.append(h('text', { x: P.x0 + pw + 8 * k, y: top + ph + 18 * k, class: 'sc-gtick sc-gunit' }, '(년)'));
      if (P.key === 'harvest') {
        // 필요한 식량: 점선(인구를 바꾸면 계단)
        const pts = hist.length ? hist.map((r) => [r.year, r.need]) : [];
        const seg = [];
        let prev = null;
        for (const [yr, v] of pts) { if (prev) seg.push(`${sx(yr - 1)},${sy(prev[1])} ${sx(yr - 1)},${sy(v)}`); seg.push(`${sx(yr - 1)},${sy(v)} ${sx(yr)},${sy(v)}`); prev = [yr, v]; }
        const nv = hist.length ? null : need();
        if (nv != null) seg.push(`${sx(0)},${sy(nv)} ${sx(xMax)},${sy(nv)}`);
        else seg.push(`${sx(hist.length)},${sy(need())} ${sx(Math.min(xMax, hist.length + 1))},${sy(need())}`);
        for (const sgm of seg) g.append(h('polyline', { points: sgm, class: 'sc-line-need', style: { strokeWidth: `${(2 * k).toFixed(1)}px`, strokeDasharray: `${6 * k} ${4 * k}` } }));
      }
      if (st.plantYear != null) {
        const x = sx(st.plantYear);
        g.append(h('line', { x1: x, x2: x, y1: top, y2: top + ph, class: 'sc-gplant', style: { strokeDasharray: `${3 * k} ${3 * k}` } }));
        g.append(h('text', { x: x + 5 * k, y: top + 4 * k, class: 'sc-gplant-t' }, '농장'));
      }
      const series = [[0, P.key === 'forest' ? total : null], ...hist.map((r) => [r.year, r[P.key]])].filter(([, v]) => v != null);
      if (series.length > 1) {
        g.append(h('polyline', { points: series.map(([yr, v]) => `${sx(yr)},${sy(v)}`).join(' '), class: `sc-line ${P.cls}`, style: { strokeWidth: `${(2.5 * k).toFixed(1)}px` } }));
      }
      if (series.length) {
        const [yr, v] = series[series.length - 1];
        g.append(h('circle', { cx: sx(yr), cy: sy(v), r: 5 * k, class: `sc-dot ${P.cls}` }));
        const anchorEnd = sx(yr) > P.x0 + pw * 0.8;
        // 수확이 필요한 식량 점선 아래로 내려가면 값 글자를 점 아래에 둔다(점선과 겹치지 않게)
        // 맨 위에 붙으면(축 이름과 겹침) 아래에 둔다
        const below = (P.key === 'harvest' && v < need() && sy(v) - 9 * k < sy(need()) + 14 * k) || sy(v) - 22 * k < top;
        if (hist.length) g.append(h('text', { x: sx(yr) + (anchorEnd ? -9 : 9) * k, y: below ? sy(v) + 22 * k : sy(v) - 9 * k, class: `sc-gval ${anchorEnd ? 'sc-end' : ''}` }, fmt(v)));
      }
      graph.append(g);
    }
    if (!hist.length) graph.append(h('text', { x: GW / 2, y: top + ph / 2, class: 'sc-gempty' }, '다음 해로 넘기면 선이 그려져요'));
    const last = hist[hist.length - 1];
    graph.setAttribute('aria-label', last
      ? `${last.year}년째까지. 숲 ${last.forest}칸, 수확 ${fmt(last.harvest)}명분, 필요한 식량 ${last.need}명분, 황폐한 땅 ${last.barren}칸. 해마다 값은 표에서 볼 수 있어요`
      : '아직 넘긴 해가 없어요');
  }
  function niceTicks(max) {
    const stepV = max <= 40 ? 10 : max <= 100 ? 20 : 50;
    const out = [];
    for (let v = 0; v <= max; v += stepV) out.push(v);
    return out;
  }
  function drawTable() {
    clear(tableBox);
    const hist = st.land.history;
    if (!hist.length) { tableBox.append(h('p', { class: 'sc-tempty' }, '다음 해로 넘기면 해마다 값이 쌓여요')); return; }
    const head = h('tr', {}, ...['해', '숲 (칸)', '수확 (명분)', '필요한 식량 (명분)', '황폐한 땅 (칸)'].map((t) => h('th', { scope: 'col', class: 'sc-th' }, t)));
    const body = h('tbody', {});
    for (const r of hist.slice().reverse()) {
      body.append(h('tr', { class: r.harvest < r.need ? 'sc-tr-short' : '' },
        h('th', { scope: 'row', class: 'sc-td' }, `${r.year}년째${st.plantYear != null && r.year === st.plantYear + 1 ? ' (농장)' : ''}`),
        h('td', { class: 'sc-td' }, String(r.forest)), h('td', { class: 'sc-td' }, fmt(r.harvest) + (r.harvest < r.need ? ' (모자람)' : '')),
        h('td', { class: 'sc-td' }, String(r.need)), h('td', { class: 'sc-td' }, String(r.barren))));
    }
    tableBox.append(h('table', { class: 'dc-table sc-table' }, h('thead', {}, head), body));
  }
  function drawGraphArea() {
    tabGraph.setAttribute('aria-selected', String(st.view === 'graph'));
    tabTable.setAttribute('aria-selected', String(st.view === 'table'));
    graphBox.hidden = st.view !== 'graph';
    tableBox.hidden = st.view !== 'table';
    if (st.view === 'graph') drawGraph(); else drawTable();
  }

  // ───────── 패널 ─────────
  const vNeed = h('span', { class: 'sc-num' }), vExp = h('span', { class: 'sc-num' }), vPick = h('span', { class: 'sc-num' });
  const expState = h('p', { class: 'sc-expstate' });
  const nums = h('div', { class: 'sc-nums' },
    h('div', { class: 'sc-numcell' }, h('span', { class: 'sc-numk' }, '필요한 식량'), vNeed),
    h('div', { class: 'sc-numcell' }, h('span', { class: 'sc-numk' }, '다음 해 수확'), vExp),
    h('div', { class: 'sc-numcell' }, h('span', { class: 'sc-numk' }, '태울 칸'), vPick));
  const pickNote = h('p', { class: 'sc-small' });
  const btnAuto = h('button', { type: 'button', class: 'ds-btn', on: { click: () => { st.picks = new Set(autoPick(st.land, need(), [...st.picks])); render(); } } }, icon('search'), '알맞게 고르기');
  const btnClear = h('button', { type: 'button', class: 'ds-btn', on: { click: () => { st.picks.clear(); render(); } } }, icon('close'), '고른 칸 풀기');
  const btnNext = h('button', { type: 'button', class: 'ds-btn ds-primary sc-next', on: { click: () => { stopAuto(); nextYear(false); } } }, icon('next'), '다음 해로');
  const knob = h('span', { class: 'sc-switch', 'aria-hidden': 'true' }, h('span', { class: 'sc-switch-dot' }));
  const autoSw = h('button', { type: 'button', class: 'sc-toggle', role: 'switch', 'aria-checked': 'false', on: { click: () => (st.timer ? stopAuto() : startAuto()) } },
    h('span', { class: 'sc-toggle-t' }, '자동으로 해 넘기기', h('small', { class: 'sc-toggle-sub' }, '마을 사람들이 스스로 칸을 골라요')), knob);
  const report = h('p', { class: 'sc-report', hidden: true });
  const reportBox = h('div', { class: 'sc-reportbox' }, report);
  addBlock(panel, h('div', { class: 'ds-ctl sc-main' },
    h('h2', { class: 'ds-h2' }, '올해 농사 준비'),
    nums, expState, pickNote,
    h('div', { class: 'ds-row' }, btnAuto, btnClear),
    btnNext, autoSw, reportBox));

  // 인구
  const popBtns = POP_ITEMS.map(([v, name, n]) => h('button', {
    type: 'button', class: 'ds-seg-btn', on: { click: () => { st.pop = v; st.picks = new Set([...st.picks]); render(); } },
  }, `${name} ${n}명`));
  addBlock(panel, h('div', { class: 'ds-ctl' },
    h('h2', { class: 'ds-h2' }, '마을 인구'),
    h('div', { class: 'ds-seg', role: 'group', 'aria-label': '마을 인구' }, ...popBtns),
    h('p', { class: 'sc-small' }, '사람이 많을수록 해마다 더 많은 칸을 태워야 해요. 바꾼 인구는 다음 해부터 셈해요.')));

  // 플랜테이션 견주기
  const btnPlant = h('button', { type: 'button', class: 'ds-btn', on: { click: makePlantation } }, icon('grid'), '플랜테이션으로 바꾸기');
  const plantIntro = h('p', { class: 'sc-small' }, `왼쪽 ${PLANT_COLS}줄(${PLANT_COLS * ROWS}칸)을 카카오 한 가지만 기르는 큰 농장으로 바꿔요. 그 뒤 20년을 두 경우로 나란히 셈해 보여 줘요.`);
  const cmpBox = h('div', { class: 'sc-cmp', hidden: true });
  addBlock(panel, h('div', { class: 'ds-ctl' }, h('h2', { class: 'ds-h2' }, '플랜테이션과 견주기'), plantIntro, btnPlant, cmpBox));

  // 처음부터
  addBlock(panel, h('button', { type: 'button', class: 'ds-btn', on: { click: resetAll } }, icon('reset'), '처음부터 다시'));

  addBlock(panel, h('div', { class: 'ds-note sc-small sc-src' },
    h('b', { class: 'sc-src-t' }, '교과서 68쪽'),
    '이동식 화전 농업(마다가스카르): 삼림을 불태워 작물을 재배하고 토지가 황폐해지면 다른 지역으로 이동하는 전통적인 농업 방식으로, 주로 옥수수, 카사바 등의 식량 작물을 재배한다.',
    h('br'),
    '플랜테이션(코트디부아르): 저렴한 노동력과 선진국의 기술 및 자본이 결합하여 열대작물을 상업적으로 재배하는 것으로, 주로 고무나무, 카카오, 커피 등을 재배한다.',
    h('b', { class: 'sc-src-t' }, '자료 출처'),
    '단순화한 모형이에요. 수치는 원리를 보여 주려고 정한 값이에요. 밭은 3년 농사짓고(수확 1년째 100%, 2년째 65%, 3년째 35%), 버린 밭은 쉬면서 해마다 땅심을 조금씩 되찾아요. 덜 쉰 땅을 다시 태우면 황폐해져요. 칸 하나, 사람 수는 실제 넓이나 인구가 아니에요.'));

  // ───────── 동작 ─────────
  function nextYear(auto) {
    if (st.land.year >= MAX_YEARS) return;
    const picks = auto ? autoPick(st.land, need(), [...st.picks]) : [...st.picks];
    const res = step(st.land, picks, need());
    st.land = res.land;
    st.last = res.report;
    st.picks.clear();
    render();
  }
  function startAuto() {
    if (st.land.year >= MAX_YEARS) return;
    st.timer = setInterval(() => {
      if (!root.isConnected) { stopAuto(); return; }
      nextYear(true);
      const y = st.land.year;
      if (y >= MAX_YEARS || y === 30) stopAuto();
    }, AUTO_MS);
    syncAuto();
  }
  function stopAuto() {
    if (st.timer) clearInterval(st.timer);
    st.timer = 0;
    syncAuto();
  }
  function syncAuto() { autoSw.setAttribute('aria-checked', String(!!st.timer)); }
  function makePlantation() {
    if (st.land.plantation) return;
    stopAuto();
    st.compare = compareFutures(st.land, need(), 20);
    st.land = toPlantation(st.land);
    st.plantYear = st.land.year;
    for (const i of [...st.picks]) if (!canBurn(st.land.cells[i])) st.picks.delete(i);
    render();
  }
  function resetAll() {
    stopAuto();
    Object.assign(st, { land: createLand(), picks: new Set(), last: null, plantYear: null, compare: null });
    render();
  }

  function drawCompare() {
    const c = st.compare;
    cmpBox.hidden = !c;
    clear(cmpBox);
    if (!c) return;
    const row = (k, a, b) => [h('span', { class: 'sc-cmp-k' }, k), h('span', { class: 'sc-cmp-v' }, a), h('span', { class: 'sc-cmp-v' }, b)];
    const food = (x) => `해마다 ${fmt(x.foodAvg)}명분${x.shortYears ? ` (모자란 해 ${x.shortYears}번)` : ''}`;
    cmpBox.append(
      h('p', { class: 'sc-cmp-cap' }, `${st.plantYear}년째에서 ${c.years}년 뒤까지, 마을 ${c.pop}명이 스스로 칸을 고를 때`),
      h('div', { class: 'sc-cmp-grid', role: 'table', 'aria-label': '화전 농업만 할 때와 플랜테이션 구역이 있을 때' },
        h('span', {}), h('span', { class: 'sc-cmp-h' }, '화전 농업만'), h('span', { class: 'sc-cmp-h' }, '플랜테이션 구역 있음'),
        ...row(`${c.years}년 뒤 숲`, `${c.swidden.forest}칸`, `${c.plantation.forest}칸`),
        ...row('마을 식량', food(c.swidden), food(c.plantation)),
        ...row('수출 작물', '없음', `카카오, ${c.plantation.exportCells}칸에서 해마다 고르게`),
        ...row(`${c.years}년 뒤 황폐한 땅`, `${c.swidden.barren}칸`, `${c.plantation.barren}칸`)),
      h('p', { class: 'sc-small' }, '카카오는 내다 파는 작물이라 마을 식량은 남은 땅의 화전 밭에서 따로 얻어요. 농장 칸은 숲으로 돌아오지 않아요.'));
    for (const el of cmpBox.querySelectorAll('.sc-cmp-grid > span')) el.setAttribute('role', 'cell');
  }

  function render() {
    const L = st.land;
    const n = need();
    const picks = [...st.picks];
    const exp = expectedHarvest(L, picks);
    const done = L.year >= MAX_YEARS;
    // 무대 머리
    yearEl.textContent = L.year === 0 ? '첫해 봄' : `${L.year}년째 농사를 마쳤어요`;
    yearSub.textContent = `숲 ${forestCount(L)}칸 (다 자란 숲 ${matureCount(L)}), 밭 ${fieldCount(L)}, 쉬는 땅 ${restCount(L)}, 황폐한 땅 ${barrenCount(L)}${L.plantation ? `, 농장 ${plantationCount(L)}` : ''}`;
    // 패널 수치
    vNeed.textContent = `${n}명분`;
    vExp.textContent = `${fmt(exp)}명분`;
    vPick.textContent = `${picks.length}칸`;
    clear(expState);
    if (done) {
      expState.className = 'sc-expstate';
      expState.append(`${MAX_YEARS}년까지 해 봤어요. 처음부터 다시 하거나 인구를 바꿔 해 보세요.`);
    } else if (exp + 1e-9 < n && !picks.length) {
      // 아직 고르지 않았을 때는 경고 대신 할 일만 알린다(미리 깔아 두는 경고 금지)
      expState.className = 'sc-expstate';
      expState.append(`지금 밭만으로는 ${fmt(exp)}명분을 거둬요. 태울 칸을 골라 ${n}명분을 채워 보세요.`);
    } else if (exp + 1e-9 < n) {
      expState.className = 'sc-expstate sc-short';
      expState.append(mark('warn'), `${fmt(n - exp)}명분이 모자라요. 지도에서 태울 칸을 더 골라 보세요.`);
    } else {
      expState.className = 'sc-expstate sc-ok';
      expState.append(mark('ok'), '필요한 식량을 채울 수 있어요.');
    }
    const bad = picks.filter((i) => willBarren(L.cells[i])).length;
    pickNote.textContent = bad
      ? `고른 칸 가운데 ${bad}칸은 덜 쉰 땅이에요. 3년 농사 뒤 황폐해져요.`
      : '지도에서 태울 숲을 눌러 고르세요. 밭은 3년 농사지은 뒤 쉬게 둬요.';
    pickNote.classList.toggle('sc-warn', !!bad);
    btnNext.disabled = done;
    btnAuto.disabled = done;
    btnClear.disabled = !picks.length;
    autoSw.disabled = done;
    // 지난해 보고
    const r = st.last;
    report.hidden = !r;
    clear(report);
    if (r) {
      const short = r.harvest + 1e-9 < r.need;
      report.className = `sc-report ${short ? 'sc-report-short' : ''}`;
      const bits = [`${r.year}년째 수확 ${fmt(r.harvest)}명분 (필요 ${r.need}명분).`];
      if (r.burned) bits.push(`숲 ${r.burned}칸을 태워 밭을 만들었어요.`);
      if (r.abandoned) bits.push(`3년 농사지은 밭 ${r.abandoned}칸을 쉬게 두었어요.`);
      if (r.barrenNew) bits.push(`그 가운데 ${r.barrenNew}칸은 황폐한 땅이 됐어요.`);
      if (r.regrown) bits.push(`쉬던 땅 ${r.regrown}칸이 숲으로 돌아왔어요.`);
      if (short) report.append(mark('warn'), h('span', {}, `식량이 ${fmt(r.need - r.harvest)}명분 모자랐어요. `, bits.join(' ')));
      else report.append(h('span', {}, bits.join(' ')));
    }
    popBtns.forEach((b, k) => b.setAttribute('aria-pressed', String(st.pop === POP_ITEMS[k][0])));
    btnPlant.disabled = L.plantation;
    clear(btnPlant);
    btnPlant.append(icon('grid'), L.plantation ? '카카오 농장으로 바꿨어요' : '플랜테이션으로 바꾸기');
    drawCompare();
    syncAuto();
    drawMap();
    drawLegend();
    drawGraphArea();
  }

  // 무대 크기 맞추기
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => {
      const b = mapWrap.getBoundingClientRect();
      const w = Math.round(b.width), hh = Math.round(b.height);
      if (w > 0 && hh > 0 && (w !== MW || hh !== MH)) { MW = w; MH = hh; drawMap(); }
    }).observe(mapWrap);
    new ResizeObserver(() => {
      const b = graphBox.getBoundingClientRect();
      const w = Math.round(b.width), hh = Math.round(b.height);
      if (w > 0 && hh > 0 && (w !== GW || hh !== GH)) { GW = w; GH = hh; if (st.view === 'graph') drawGraph(); }
    }).observe(graphBox);
  }
  root.addEventListener('dc:layout', () => render());
  render();
}

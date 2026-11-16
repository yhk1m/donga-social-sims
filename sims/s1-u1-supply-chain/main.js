// © 2026 김용현
// 공급망 끊기: 부품 하나가 멈추면
// 교과서: 동아출판 중등 사회1 14쪽 사회 탐탐 「내 자동차는 도대체 언제 출고되지?」
// 처음에는 조립 공장에 부품이 하나도 없다. 「부품 보내기」를 누르면 7개 나라에서 부품 10개가 지도 위 길을 따라 오고,
// 아래 자동차 그림의 빈자리가 하나씩 찬다. 다 오면 완성. 사건(부품마다 하나, 10개)을 고르면 그 길이 끊기고
// 자동차에서 그 부품 자리가 빈다. 「다른 나라에서도 받기」를 누르면 빈자리가 다시 찬다.
// 계산은 model.js(순수 함수, Node 시험). 규칙(EMBED_RULES.md): DOM 은 h()/s() 로만, 탐색은 root 안에서만.
import { geoNaturalEarth1, geoPath, geoGraticule } from 'd3-geo';
import { feature } from 'topojson-client';
import topo from 'world-atlas/countries-110m.json';
import { createShell, addBlock } from '../../src/shared/shell.js';
import { h, s, icon } from '../../src/shared/dom.js';
import './style.css';
import { PARTS, FACTORY, EVENTS, BACKUPS, outcome, iGa, eulReul, hasBatchim } from './model.js';

const N_SAMPLE = 40;
const ID = 's1-u1-supply-chain';
const SEND_MIN = 0.7, SEND_MAX = 4.2; // 가장 가까운 부품, 가장 먼 부품이 오는 데 걸리는 시간(초)

// 이 자료만 쓰는 선 아이콘(24x24)
const MY_ICONS = {
  factory: [['path', { d: 'M3 21V10l6 4V10l6 4V6h6v15z' }], ['line', { x1: 3, y1: 21, x2: 21, y2: 21 }]],
  pin: [['path', { d: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z' }], ['circle', { cx: 12, cy: 9.5, r: 2.5 }]],
  truck: [['path', { d: 'M2 6h12v10H2z' }], ['path', { d: 'M14 10h4l3 3v3h-7z' }], ['circle', { cx: 6, cy: 18, r: 2 }], ['circle', { cx: 17, cy: 18, r: 2 }]],
};
const ico = (name, cls = 'ds-icon') => s('svg', { class: cls, viewBox: '0 0 24 24', 'aria-hidden': 'true' }, MY_ICONS[name].map(([t, a]) => s(t, a)));

// 지도 이름표 놓는 쪽(r 오른쪽, l 왼쪽, t 위, b 아래)과 흐름선 휘는 정도
const LAYOUT = {
  glass: { lp: 'l', bend: 0.10 }, mirror: { lp: 'b', bend: 0.04 }, airbag: { lp: 'r', bend: -0.02 }, audio: { lp: 't', bend: 0.15 },
  aircon: { lp: 'r', bend: 0.25 }, wheel: { lp: 't', bend: 0.12 }, chip: { lp: 'b', bend: 0.06 },
  wire: { lp: 'l', bend: 0.15 }, bumper: { lp: 'l', bend: 0.12 }, tire: { lp: 't', bend: 0.4 },
};
const BACKUP_LP = { chip: 'r', wire: 'l', glass: 'l', aircon: 'l', airbag: 'b', audio: 'r', wheel: 'l', bumper: 'b', tire: 'l', mirror: 'b' };

// 자동차 그림(옆모습, 앞이 오른쪽)에서 부품 자리
const CAR_SPOT = {
  tire: [80, 96], audio: [160, 70], airbag: [190, 68], wheel: [206, 47], chip: [222, 78],
  mirror: [236, 61], glass: [248, 42], aircon: [270, 72], wire: [290, 80], bumper: [304, 91],
};

export default function mount(root, opts = {}) {
  const { stage, panel } = createShell(root, ID);
  stage.classList.add('sc-stage');

  // ---------- 지도 투영 (태평양 중심) ----------
  const proj = geoNaturalEarth1().rotate([-150, 0]).scale(100).translate([0, 0]);
  const path = geoPath(proj);
  const countries = feature(topo, topo.objects.countries).features;
  const box = (() => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let lo = -26; lo <= 286; lo += 2) for (const la of [-10, 10, 30, 50, 66]) {
      const [x, y] = proj([lo, la]);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  })();
  const involved = new Set(PARTS.map((p) => p.iso));

  const gCountries = s('g', { class: 'sc-countries' });
  const countryEls = new Map();
  for (const f of countries) {
    const d = path(f);
    if (!d) continue;
    const el = s('path', { class: `sc-country${involved.has(f.id) ? ' sc-inv' : ''}${f.id === FACTORY.iso ? ' sc-home' : ''}`, d });
    gCountries.append(el);
    countryEls.set(f.id, el);
  }
  const gFlows = s('g', { class: 'sc-flows' });
  const gDots = s('g', { class: 'sc-dots' });
  const svg = s('svg', { class: 'sc-svg', viewBox: `${box.x} ${box.y} ${box.w} ${box.h}`, preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': '부품 생산지에서 대한민국 조립 공장으로 부품이 오는 길을 나타낸 세계 지도' },
    s('path', { class: 'sc-ocean', d: path({ type: 'Sphere' }) }),
    s('path', { class: 'sc-grat', d: path(geoGraticule().step([30, 30])()) }),
    gCountries, gFlows, gDots);
  const overlay = h('div', { class: 'sc-ov' });
  const legBackup = h('li', { class: 'sc-leg' }, legLine('sc-l-backup'), '다른 나라에서 오는 길');
  const legStop = h('li', { class: 'sc-leg' }, legLine('sc-l-stop'), '끊긴 길');
  const legend = h('ul', { class: 'sc-legend' },
    h('li', { class: 'sc-leg' }, h('span', { class: 'sc-fac sc-fac-sm' }, ico('factory', 'sc-fac-ico')), `${FACTORY.name}(${FACTORY.country})`),
    h('li', { class: 'sc-leg' }, legLine('sc-l-on'), '부품이 오는 길'),
    legStop, legBackup);
  const mapBox = h('div', { class: 'sc-map' }, svg, overlay, legend);

  // ---------- 아래: 자동차와 결과 ----------
  const carBody = s('path', { class: 'sc-car-body', d: 'M18 96 L18 78 Q20 64 40 62 L96 58 L128 32 Q136 25 150 25 L214 25 Q228 25 236 33 L262 59 L292 65 Q306 68 306 82 L306 96 Z' });
  const carWin = s('path', { class: 'sc-car-win', d: 'M108 58 L134 36 Q140 32 150 32 L180 32 L180 58 Z M188 32 L212 32 Q222 32 228 38 L250 58 L188 58 Z' });
  const wheels = [80, 254].map((cx) => s('g', {}, s('circle', { class: 'sc-car-tire', cx, cy: 96, r: 19 }), s('circle', { class: 'sc-car-hub', cx, cy: 96, r: 8 })));
  const spots = new Map();
  const gSpots = s('g', {});
  const gTags = s('g', {});
  for (const p of PARTS) {
    const [x, y] = CAR_SPOT[p.id];
    const ring = s('circle', { class: 'sc-spot', cx: x, cy: y, r: 7 });
    const xMark = s('path', { class: 'sc-spot-x', d: `M${x - 4} ${y - 4} L${x + 4} ${y + 4} M${x + 4} ${y - 4} L${x - 4} ${y + 4}` });
    const g = s('g', { class: 'sc-spot-g' }, s('title', {}, p.name), ring, xMark);
    gSpots.append(g);
    const tag = s('text', { class: 'sc-car-tag', x, y: y - 12, 'text-anchor': 'middle' }, p.name);
    gTags.append(tag);
    spots.set(p.id, { g, tag });
  }
  const carSvg = s('svg', { class: 'sc-car', viewBox: '0 0 324 124', role: 'img', 'aria-label': '조립 공장에서 만드는 자동차와 부품 자리 10개' },
    s('line', { class: 'sc-car-ground', x1: 4, x2: 320, y1: 116, y2: 116 }),
    carBody, carWin, ...wheels, gSpots, gTags);
  const stamp = h('span', { class: 'sc-stamp' });

  const countBig = h('b', { class: 'sc-count-n' });
  const countBox = h('div', { class: 'sc-count' }, h('span', { class: 'sc-count-k' }, '공장에 온 부품'), countBig);

  const msgTitle = h('b', { class: 'sc-msg-title' });
  const msgText = h('p', { class: 'sc-msg-text' });
  const msgDelay = h('p', { class: 'sc-msg-delay' });
  const msg = h('div', { class: 'sc-msg', role: 'status' }, msgTitle, msgText, msgDelay);

  const carArea = h('div', { class: 'sc-cararea' }, h('div', { class: 'sc-carwrap' }, carSvg, stamp), countBox);
  const bottom = h('div', { class: 'sc-bottom' }, carArea, msg);
  stage.append(mapBox, bottom);

  // ---------- 지도 위 표시 ----------
  const fac = proj([FACTORY.lon, FACTORY.lat]);
  const factoryMk = h('div', { class: 'sc-mk sc-mk-factory', title: `${FACTORY.name} (${FACTORY.country})` }, h('span', { class: 'sc-fac' }, ico('factory', 'sc-fac-ico')));

  function makeFlow(from, bend, cls) {
    const a = from, b = fac;
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
    let nx = dy / d, ny = -dx / d;
    if (ny > 0) { nx = -nx; ny = -ny; }
    const cx = (a[0] + b[0]) / 2 + nx * bend * d, cy = (a[1] + b[1]) / 2 + ny * bend * d;
    const pts = [];
    let len = 0;
    for (let i = 0; i <= N_SAMPLE; i++) {
      const t = i / N_SAMPLE, u = 1 - t;
      const p = [u * u * a[0] + 2 * u * t * cx + t * t * b[0], u * u * a[1] + 2 * u * t * cy + t * t * b[1]];
      if (i) len += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      pts.push(p);
    }
    const line = s('polyline', { class: `sc-flow ${cls}`, points: pts.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' '), 'vector-effect': 'non-scaling-stroke' });
    gFlows.append(line);
    const n = Math.max(1, Math.round(len / 14));
    const dots = Array.from({ length: n }, () => { const c = s('circle', { class: `sc-dot ${cls}`, r: 1.3 }); gDots.append(c); return c; });
    return { pts, len, line, dots, phase: Math.random() };
  }
  const at = (pts, t) => {
    const u = Math.min(0.9999, Math.max(0, t)) * N_SAMPLE, i = Math.floor(u), f = u - i;
    return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
  };

  const marks = [];
  const parts = new Map();
  for (const p of PARTS) {
    const L = LAYOUT[p.id];
    const xy = proj([p.lon, p.lat]);
    const flow = makeFlow(xy, L.bend, 'sc-f-main');
    const parcel = s('circle', { class: 'sc-parcel', r: 2.6 });
    gDots.append(parcel);
    const lab = h('span', { class: `sc-lab sc-lab-${L.lp}` }, h('b', { class: 'sc-lab-n' }, p.name), h('span', { class: 'sc-lab-c' }, p.country));
    const el = h('div', { class: 'sc-mk' }, h('span', { class: 'sc-pt' }), h('span', { class: 'sc-ring' }), lab);
    overlay.append(el);
    marks.push({ el, xy });
    parts.set(p.id, { p, el, flow, parcel, T: 0 });
  }
  // 오는 데 걸리는 시간: 길이 길수록 오래 (가까운 대한민국 타이어가 먼저, 미국 부품이 마지막)
  {
    const lens = [...parts.values()].map((pr) => pr.flow.len);
    const lo = Math.min(...lens), hi = Math.max(...lens);
    for (const pr of parts.values()) pr.T = SEND_MIN + (SEND_MAX - SEND_MIN) * ((pr.flow.len - lo) / (hi - lo || 1));
  }
  const backups = new Map();
  for (const [pid, b] of Object.entries(BACKUPS)) {
    const p = PARTS.find((x) => x.id === pid);
    const xy = proj([b.lon, b.lat]);
    const flow = makeFlow(xy, 0.08, 'sc-f-backup');
    const el = h('div', { class: 'sc-mk sc-mk-backup' }, h('span', { class: 'sc-pt' }),
      h('span', { class: `sc-lab sc-lab-${BACKUP_LP[pid]}` }, h('b', { class: 'sc-lab-n' }, p.name), h('span', { class: 'sc-lab-c' }, b.country)));
    overlay.append(el);
    marks.push({ el, xy });
    backups.set(pid, { el, flow });
  }
  overlay.append(factoryMk);
  marks.push({ el: factoryMk, xy: fac });

  // ---------- 사이드바 ----------
  const sendBtn = h('button', { class: 'ds-btn ds-primary sc-send', type: 'button', on: { click: send } });
  addBlock(panel, h('section', { class: 'sc-sec' },
    h('h2', { class: 'ds-h2 sc-h2' }, h('span', { class: 'sc-no' }, '1'), '부품을 받아 자동차를 만들어요'),
    sendBtn));

  const cards = new Map();
  const cardList = h('div', { class: 'sc-cards' });
  for (const ev of EVENTS) {
    const part = PARTS.find((p) => p.id === ev.part);
    const el = h('button', { class: 'sc-card', type: 'button', 'aria-pressed': 'false', on: { click: () => toggleEvent(ev.id) } },
      h('span', { class: 'sc-card-top' },
        h('span', { class: 'sc-card-where' }, ico('pin', 'sc-mini'), ev.country),
        h('b', { class: 'sc-card-title' }, ev.title),
        ev.book ? h('span', { class: 'sc-badge' }, '교과서') : null),
      h('span', { class: 'sc-card-eff' }, `멈추는 부품: ${part.name}`),
      h('span', { class: 'sc-card-text' }, ev.text));
    cardList.append(el);
    cards.set(ev.id, el);
  }
  addBlock(panel, h('section', { class: 'sc-sec' },
    h('h2', { class: 'ds-h2 sc-h2' }, h('span', { class: 'sc-no' }, '2'), '사건을 골라 보세요'),
    h('p', { class: 'sc-help' }, '여러 개를 함께 골라도 돼요. 한 번 더 누르면 사건이 끝나요.'),
    cardList));

  const backupBtn = h('button', { class: 'ds-btn sc-backup-btn', type: 'button', on: { click: () => { if (cut.size) { backup = !backup; render(); } } } });
  const backupHelp = h('p', { class: 'sc-help' });
  addBlock(panel, h('section', { class: 'sc-sec' },
    h('h2', { class: 'ds-h2 sc-h2' }, h('span', { class: 'sc-no' }, '3'), '빈자리를 채워 보세요'),
    backupBtn, backupHelp));

  addBlock(panel, h('div', { class: 'ds-ctl' },
    h('button', { class: 'ds-btn', type: 'button', on: { click: reset } }, icon('reset'), '처음으로')));

  addBlock(panel, h('div', { class: 'ds-note sc-src' },
    h('b', { class: 'sc-note-b' }, '자료 출처 '),
    '부품과 생산지, 「교과서」 표시 사건 3개: 중학교 사회1 14쪽 「내 자동차는 도대체 언제 출고되지?」. 나머지 사건 7개는 실제로 있었던 일이에요. 다만 그 사건이 이 부품을 멈췄다는 연결, 늦어지는 주 수, 대신 보내 주는 나라는 이해를 돕기 위해 가정한 값이에요. 지도: Natural Earth(world-atlas).'));

  // ---------- 상태 ----------
  const arrived = new Set();
  const cut = new Set(); // 일어난 사건 id
  let backup = false;
  let sending = false, sendT = 0;

  function send() {
    if (sending || arrived.size === PARTS.length) return;
    sending = true;
    sendT = 0;
    arrived.clear();
    render();
  }
  function reset() {
    arrived.clear(); cut.clear(); backup = false; sending = false; sendT = 0;
    render();
  }
  function toggleEvent(id) {
    if (cut.has(id)) cut.delete(id);
    else {
      cut.add(id);
      const pr = parts.get(EVENTS.find((e) => e.id === id).part);
      pr.el.classList.remove('sc-burst'); void pr.el.offsetWidth; pr.el.classList.add('sc-burst');
    }
    if (!cut.size) backup = false;
    render();
  }
  const state = () => outcome({ arrived: [...arrived], cut: [...cut], backup });
  const listNames = (items, last) => items.slice(0, -1).join(', ') + (items.length > 1 ? ', ' : '') + last(items[items.length - 1]);

  // ---------- 그리기 ----------
  function render() {
    const r = state();
    const cutIds = new Set(r.cutParts.map((p) => p.id));

    for (const [id, el] of cards) {
      el.setAttribute('aria-pressed', String(cut.has(id)));
    }

    // 지도
    for (const [id, pr] of parts) {
      const isCut = cutIds.has(id);
      const live = arrived.has(id) && !isCut;
      pr.el.classList.toggle('sc-stopped', isCut);
      pr.el.classList.toggle('sc-got', live);
      pr.flow.line.classList.toggle('sc-f-stop', isCut);
      pr.flow.line.classList.toggle('sc-f-idle', !isCut && !live && !sending);
      pr.flow.dots.forEach((c) => { c.style.display = live ? '' : 'none'; });
    }
    for (const [pid, b] of backups) {
      const on = backup && cutIds.has(pid);
      b.el.hidden = !on;
      b.flow.line.style.display = on ? '' : 'none';
      b.flow.dots.forEach((c) => { c.style.display = on ? '' : 'none'; });
    }
    const cutIso = new Set(r.events.map((e) => e.iso));
    for (const [iso, el] of countryEls) el.classList.toggle('sc-hit', cutIso.has(iso));
    legStop.hidden = !cutIds.size;
    legBackup.hidden = r.kind !== 'backup';
    factoryMk.className = `sc-mk sc-mk-factory sc-k-${r.kind}`;

    // 자동차: 부품 자리 10개
    carSvg.setAttribute('class', `sc-car sc-k-${r.kind}${r.built ? ' sc-built' : ''}`);
    for (const p of PARTS) {
      const sp = spots.get(p.id);
      let st = 'empty';
      if (cutIds.has(p.id)) st = backup ? 'backup' : 'miss';
      else if (arrived.has(p.id)) st = 'have';
      sp.g.setAttribute('class', `sc-spot-g sc-s-${st}`);
      sp.tag.style.display = st === 'miss' || st === 'backup' ? '' : 'none';
      sp.tag.setAttribute('class', `sc-car-tag sc-t-${st}`);
    }
    stamp.className = `sc-stamp sc-k-${r.kind}`;
    stamp.textContent = r.kind === 'cut' ? '완성 못 함' : r.built ? '완성' : r.kind === 'coming' ? '조립 중' : '부품 없음';

    countBig.textContent = `${r.have} / ${PARTS.length}`;
    countBox.className = `sc-count sc-k-${r.kind}`;

    // 글
    msg.className = `sc-msg sc-k-${r.kind}`;
    msgDelay.textContent = '';
    if (r.kind === 'idle') {
      msgTitle.textContent = '아직 부품이 하나도 없어요';
      msgText.textContent = '자동차 한 대를 만들려면 7개 나라에서 부품 10개가 와야 해요. 「부품 보내기」를 눌러 보세요.';
    } else if (r.kind === 'coming') {
      msgTitle.textContent = '부품이 오고 있어요';
      msgText.textContent = `${r.have}개가 도착했어요. 가까운 나라의 부품이 먼저 오고, 먼 나라의 부품은 늦게 와요.`;
    } else if (r.kind === 'ok') {
      msgTitle.textContent = '자동차 완성';
      msgText.textContent = '부품 10개가 모두 와서 자동차를 만들었어요. 이제 사건을 골라 보세요.';
    } else if (r.kind === 'cut') {
      const names = r.events.map((e) => `${e.country} ${partName(e.part)}`);
      msgTitle.textContent = '자동차를 만들 수 없어요';
      msgText.textContent = `${listNames(names, iGa)} 오지 않아요. 다른 부품이 다 있어도 하나라도 없으면 자동차를 완성할 수 없어요.`;
      msgDelay.replaceChildren('출고까지 ', h('b', { class: 'sc-delay-n' }, `${r.delayWeeks}주`), ' 더 기다려요', h('small', { class: 'sc-mod' }, ' (가정한 값)'));
    } else {
      const names = r.cutParts.map((p) => `${BACKUPS[p.id].country}에서 ${p.name}`);
      msgTitle.textContent = '다시 만들 수 있어요';
      msgText.textContent = `${listNames(names, eulReul)} 대신 받아 빈자리를 채웠어요. 부품을 한 나라에서만 받지 않으면 한 곳이 멈춰도 공장이 덜 흔들려요.`;
    }

    // 단추
    const done = arrived.size === PARTS.length;
    sendBtn.disabled = sending || done;
    sendBtn.replaceChildren(ico('truck'), sending ? '부품이 오는 중' : done ? '부품이 모두 왔어요' : '부품 보내기');

    backupBtn.disabled = !cut.size;
    backupBtn.classList.toggle('sc-on', backup && cut.size > 0);
    backupBtn.setAttribute('aria-pressed', String(backup && cut.size > 0));
    backupBtn.replaceChildren(icon('plus'), backup && cut.size ? '다른 나라에서 받는 중 (끄기)' : '다른 나라에서도 받기');
    backupHelp.textContent = cut.size
      ? `대신 보내 줄 나라: ${r.cutParts.map((p) => `${p.name}${hasBatchim(p.name) ? '은' : '는'} ${BACKUPS[p.id].country}`).join(', ')}`
      : '먼저 사건을 하나 골라요.';
  }
  const partName = (id) => PARTS.find((p) => p.id === id).name;

  // 지도 위 HTML 표시 자리 맞추기
  function place() {
    const m = svg.getScreenCTM();
    const r = mapBox.getBoundingClientRect();
    if (!m) return;
    for (const { el, xy } of marks) {
      const x = m.a * xy[0] + m.e - r.left, y = m.d * xy[1] + m.f - r.top;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }
  const ro = new ResizeObserver(place);
  ro.observe(mapBox);

  // ---------- 움직임 ----------
  let lastTs = 0;
  function frame(ts) {
    if (!root.isConnected) return;
    const dt = Math.min(0.1, (ts - (lastTs || ts)) / 1000);
    lastTs = ts;
    const cutParts = new Set([...cut].map((id) => EVENTS.find((e) => e.id === id).part));

    // 보내는 중: 부품 하나가 큰 점으로 길을 따라 온다. 도착하면 자동차 자리가 찬다.
    if (sending) {
      sendT += dt;
      let changed = false;
      for (const [id, pr] of parts) {
        if (!arrived.has(id) && sendT >= pr.T) { arrived.add(id); changed = true; }
      }
      if (arrived.size === PARTS.length) { sending = false; changed = true; }
      if (changed) render();
    }
    for (const [id, pr] of parts) {
      const flying = sending && !arrived.has(id) && !cutParts.has(id);
      pr.parcel.style.display = flying ? '' : 'none';
      if (flying) {
        const [x, y] = at(pr.flow.pts, sendT / pr.T);
        pr.parcel.setAttribute('cx', x.toFixed(2));
        pr.parcel.setAttribute('cy', y.toFixed(2));
      }
    }

    // 늘 오는 길: 작은 점이 흐른다
    const flows = [...parts.values()].filter((pr) => arrived.has(pr.p.id) && !cutParts.has(pr.p.id)).map((pr) => pr.flow);
    if (backup) for (const pid of cutParts) flows.push(backups.get(pid).flow);
    for (const fl of flows) {
      fl.phase = (fl.phase + dt * 22 / fl.len) % 1;
      const n = fl.dots.length;
      for (let i = 0; i < n; i++) {
        const [x, y] = at(fl.pts, (fl.phase + i / n) % 1);
        fl.dots[i].setAttribute('cx', x.toFixed(2));
        fl.dots[i].setAttribute('cy', y.toFixed(2));
      }
    }
    requestAnimationFrame(frame);
  }

  // 확인용 장면: ?scene=coming | done | chip | multi | backup
  const all = () => PARTS.forEach((p) => arrived.add(p.id));
  if (opts.scene === 'coming') { sending = true; sendT = 1.8; for (const [id, pr] of parts) if (pr.T <= sendT) arrived.add(id); }
  if (opts.scene === 'done') all();
  if (opts.scene === 'chip') { all(); cut.add('texas'); }
  if (opts.scene === 'multi') { all(); cut.add('texas'); cut.add('gas'); cut.add('quake'); }
  if (opts.scene === 'backup') { all(); cut.add('texas'); cut.add('gas'); cut.add('quake'); backup = true; }

  render();
  requestAnimationFrame(place);
  requestAnimationFrame(frame);
}

function legLine(cls) {
  return s('svg', { class: 'sc-leg-line', viewBox: '0 0 30 10', 'aria-hidden': 'true' },
    s('line', { x1: 2, y1: 5, x2: 28, y2: 5, class: `sc-ll ${cls}` }), s('circle', { cx: 15, cy: 5, r: 2.6, class: `sc-lc ${cls}` }));
}

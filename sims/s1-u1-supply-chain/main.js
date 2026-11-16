// © 2026 김용현
// 공급망 끊기: 부품 하나가 멈추면
// 교과서: 동아출판 중등 사회1 14쪽 사회 탐탐 「내 자동차는 도대체 언제 출고되지?」
// 세계 지도 위에 부품 10개가 대한민국 조립 공장으로 오는 길. 사건을 고르면 그 나라 길이 끊기고,
// 아래 자동차 그림에서 그 부품 자리가 빈다. 「다른 나라에서도 받기」를 누르면 빈자리가 다시 찬다.
// 계산은 model.js(순수 함수, Node 시험). 규칙(EMBED_RULES.md): DOM 은 h()/s() 로만, 탐색은 root 안에서만.
import { geoNaturalEarth1, geoPath, geoGraticule } from 'd3-geo';
import { feature } from 'topojson-client';
import topo from 'world-atlas/countries-110m.json';
import { createShell, addBlock } from '../../src/shared/shell.js';
import { h, s, icon } from '../../src/shared/dom.js';
import './style.css';
import { PARTS, FACTORY, EVENTS, BACKUPS, outcome, iGa, eulReul } from './model.js';

const N_SAMPLE = 40;
const ID = 's1-u1-supply-chain';

// 이 자료만 쓰는 선 아이콘(24x24)
const MY_ICONS = {
  factory: [['path', { d: 'M3 21V10l6 4V10l6 4V6h6v15z' }], ['line', { x1: 3, y1: 21, x2: 21, y2: 21 }]],
  pin: [['path', { d: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z' }], ['circle', { cx: 12, cy: 9.5, r: 2.5 }]],
  plus: [['line', { x1: 12, y1: 5, x2: 12, y2: 19 }], ['line', { x1: 5, y1: 12, x2: 19, y2: 12 }]],
};
const ico = (name, cls = 'ds-icon') => s('svg', { class: cls, viewBox: '0 0 24 24', 'aria-hidden': 'true' }, MY_ICONS[name].map(([t, a]) => s(t, a)));

// 지도 이름표 놓는 쪽(r 오른쪽, l 왼쪽, t 위, b 아래)과 흐름선 휘는 정도
const LAYOUT = {
  glass: { lp: 'l', bend: 0.10 }, mirror: { lp: 'b', bend: 0.04 }, airbag: { lp: 'r', bend: -0.02 }, audio: { lp: 't', bend: 0.15 },
  aircon: { lp: 'r', bend: 0.25 }, wheel: { lp: 't', bend: 0.12 }, chip: { lp: 'b', bend: 0.06 },
  wire: { lp: 'l', bend: 0.15 }, bumper: { lp: 'l', bend: 0.12 }, tire: { lp: 't', bend: 0.4 },
};
const BACKUP_LP = { chip: 'r', wire: 'b', glass: 'l' };

// 자동차 그림(옆모습, 앞이 오른쪽)에서 사건 부품이 있는 자리
const CAR_SPOT = { glass: [247, 42], chip: [222, 66], wire: [284, 72] };

export default function mount(root, opts = {}) {
  const { stage, panel } = createShell(root, ID);
  stage.classList.add('sc-stage');

  // ---------- 지도 투영 (태평양 중심) ----------
  const proj = geoNaturalEarth1().rotate([-150, 0]).scale(100).translate([0, 0]);
  const path = geoPath(proj);
  const countries = feature(topo, topo.objects.countries).features;
  const box = (() => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let lo = -26; lo <= 286; lo += 2) for (const la of [-4, 10, 30, 50, 68]) {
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
  const spotRing = s('circle', { class: 'sc-car-spot', r: 13 });
  const spotX = s('path', { class: 'sc-car-x', d: '' });
  const spotTag = s('text', { class: 'sc-car-tag', 'text-anchor': 'middle' });
  const carSvg = s('svg', { class: 'sc-car', viewBox: '0 0 324 124', role: 'img', 'aria-label': '조립 공장에서 만드는 자동차' },
    s('line', { class: 'sc-car-ground', x1: 4, x2: 320, y1: 116, y2: 116 }),
    carBody, carWin, ...wheels, spotRing, spotX, spotTag);
  const stamp = h('span', { class: 'sc-stamp' });

  const countBig = h('b', { class: 'sc-count-n' });
  const squares = PARTS.map(() => h('span', { class: 'sc-sq' }));
  const countBox = h('div', { class: 'sc-count' }, h('span', { class: 'sc-count-k' }, '공장에 온 부품'), countBig, h('span', { class: 'sc-sqs' }, squares));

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
    const lab = h('span', { class: `sc-lab sc-lab-${L.lp}` }, h('b', { class: 'sc-lab-n' }, p.name), h('span', { class: 'sc-lab-c' }, p.country));
    const el = h('div', { class: 'sc-mk' }, h('span', { class: 'sc-pt' }), h('span', { class: 'sc-ring' }), lab);
    overlay.append(el);
    marks.push({ el, xy });
    parts.set(p.id, { p, el, flow });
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
  const cards = new Map();
  const cardList = h('div', { class: 'sc-cards', role: 'radiogroup', 'aria-label': '사건 고르기' });
  for (const ev of EVENTS) {
    const part = PARTS.find((p) => p.id === ev.part);
    const el = h('button', { class: 'sc-card', type: 'button', role: 'radio', on: { click: () => pick(ev.id) } },
      h('span', { class: 'sc-card-top' },
        h('span', { class: 'sc-card-where' }, ico('pin', 'sc-mini'), ev.country),
        h('b', { class: 'sc-card-title' }, ev.title)),
      h('span', { class: 'sc-card-text' }, ev.text),
      h('span', { class: 'sc-card-eff' }, `멈춘 부품: ${part.name}`));
    cardList.append(el);
    cards.set(ev.id, el);
  }
  addBlock(panel, h('section', { class: 'sc-sec' },
    h('h2', { class: 'ds-h2 sc-h2' }, h('span', { class: 'sc-no' }, '1'), '사건을 골라 보세요'),
    cardList));

  const backupBtn = h('button', { class: 'ds-btn sc-backup-btn', type: 'button', on: { click: () => { if (eventId) { backup = !backup; render(); } } } });
  const backupHelp = h('p', { class: 'sc-help' });
  addBlock(panel, h('section', { class: 'sc-sec' },
    h('h2', { class: 'ds-h2 sc-h2' }, h('span', { class: 'sc-no' }, '2'), '빈자리를 채워 보세요'),
    backupBtn, backupHelp));

  addBlock(panel, h('div', { class: 'ds-ctl' },
    h('button', { class: 'ds-btn', type: 'button', on: { click: () => { eventId = null; backup = false; render(); } } }, icon('reset'), '처음으로')));

  addBlock(panel, h('div', { class: 'ds-note sc-src' },
    h('b', { class: 'sc-note-b' }, '자료 출처 '),
    '부품과 생산지, 사건: 중학교 사회1 14쪽 「내 자동차는 도대체 언제 출고되지?」. 지도: Natural Earth(world-atlas). 대신 보내 주는 나라와 늦어지는 주 수는 이해를 돕기 위해 가정한 값이에요.'));

  // ---------- 상태 ----------
  let eventId = null;
  let backup = false;

  function pick(id) {
    if (eventId === id) { eventId = null; backup = false; }
    else { eventId = id; backup = false; }
    render();
    if (eventId) {
      const pr = parts.get(outcome(eventId).part.id);
      pr.el.classList.remove('sc-burst'); void pr.el.offsetWidth; pr.el.classList.add('sc-burst');
    }
  }

  // ---------- 그리기 ----------
  function render() {
    const r = outcome(eventId, backup);
    const cutId = r.kind === 'cut' || r.kind === 'backup' ? r.part.id : null;

    for (const [id, el] of cards) {
      el.setAttribute('aria-checked', String(id === eventId));
    }

    // 지도
    for (const [id, pr] of parts) {
      const cut = id === cutId;
      pr.el.classList.toggle('sc-stopped', cut);
      pr.flow.line.classList.toggle('sc-f-stop', cut);
      pr.flow.dots.forEach((c) => c.classList.toggle('sc-f-stop', cut));
    }
    for (const [pid, b] of backups) {
      const on = r.kind === 'backup' && pid === cutId;
      b.el.hidden = !on;
      b.flow.line.style.display = on ? '' : 'none';
      b.flow.dots.forEach((c) => { c.style.display = on ? '' : 'none'; });
    }
    for (const [iso, el] of countryEls) el.classList.toggle('sc-hit', !!r.event && iso === r.event.iso);
    legStop.hidden = !cutId;
    legBackup.hidden = r.kind !== 'backup';
    factoryMk.className = `sc-mk sc-mk-factory sc-k-${r.kind}`;

    // 자동차
    carSvg.setAttribute('class', `sc-car sc-k-${r.kind}`);
    stamp.className = `sc-stamp sc-k-${r.kind}`;
    stamp.textContent = r.kind === 'cut' ? '완성 못 함' : '완성';
    if (cutId) {
      const [x, y] = CAR_SPOT[cutId];
      spotRing.setAttribute('cx', x); spotRing.setAttribute('cy', y);
      spotX.setAttribute('d', r.kind === 'cut' ? `M${x - 5} ${y - 5} L${x + 5} ${y + 5} M${x + 5} ${y - 5} L${x - 5} ${y + 5}` : '');
      spotTag.setAttribute('x', Math.min(x, 290)); spotTag.setAttribute('y', y - 18);
      spotTag.textContent = r.part.name;
    }
    spotRing.style.display = spotTag.style.display = cutId ? '' : 'none';

    // 부품 수
    countBig.textContent = `${r.have} / ${PARTS.length}`;
    PARTS.forEach((p, i) => {
      const sq = squares[i];
      sq.className = `sc-sq${p.id === cutId ? (r.kind === 'cut' ? ' sc-sq-miss' : ' sc-sq-backup') : ''}`;
      sq.title = p.name;
    });
    countBox.className = `sc-count sc-k-${r.kind}`;

    // 글
    msg.className = `sc-msg sc-k-${r.kind}`;
    if (r.kind === 'ok') {
      msgTitle.textContent = '자동차를 만들고 있어요';
      msgText.textContent = `부품 10개가 7개 나라에서 대한민국 조립 공장으로 모두 왔어요. 왼쪽에서 사건을 하나 골라 보세요.`;
      msgDelay.textContent = '';
    } else if (r.kind === 'cut') {
      msgTitle.textContent = '자동차를 만들 수 없어요';
      msgText.textContent = `${r.event.country}에서 ${iGa(r.part.name)} 오지 않아요. 다른 부품 9개가 다 있어도 ${r.part.name} 하나가 없으면 자동차를 완성할 수 없어요.`;
      msgDelay.replaceChildren('출고까지 ', h('b', { class: 'sc-delay-n' }, `${r.delayWeeks}주`), ' 더 기다려요', h('small', { class: 'sc-mod' }, ' (가정한 값)'));
    } else {
      msgTitle.textContent = '다시 만들 수 있어요';
      msgText.textContent = `${r.from.country}에서도 ${eulReul(r.part.name)} 받아 빈자리를 채웠어요. 부품을 한 나라에서만 받지 않으면 한 곳이 멈춰도 공장이 덜 흔들려요.`;
      msgDelay.textContent = '';
    }

    // 받기 단추
    backupBtn.disabled = !eventId;
    backupBtn.classList.toggle('sc-on', r.kind === 'backup');
    backupBtn.setAttribute('aria-pressed', String(r.kind === 'backup'));
    if (!eventId) {
      backupBtn.replaceChildren(ico('plus'), '다른 나라에서도 받기');
      backupHelp.textContent = '먼저 사건을 하나 골라요.';
    } else {
      const b = BACKUPS[outcome(eventId).part.id];
      backupBtn.replaceChildren(ico('plus'), r.kind === 'backup' ? `${b.country}에서 받는 중 (끄기)` : `${b.country}에서도 받기`);
      backupHelp.textContent = `${eulReul(outcome(eventId).part.name)} ${b.country}에서도 받으면 어떻게 될까요?`;
    }
  }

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

  // ---------- 움직임: 끊기지 않은 길 위로 부품 점이 흐른다 ----------
  let lastTs = 0;
  function frame(ts) {
    if (!root.isConnected) return;
    const dt = Math.min(0.1, (ts - (lastTs || ts)) / 1000);
    lastTs = ts;
    const r = outcome(eventId, backup);
    const cutId = r.part?.id;
    const flows = [...[...parts.values()].map((pr) => [pr.flow, pr.p.id !== cutId]), ...(r.kind === 'backup' ? [[backups.get(cutId).flow, true]] : [])];
    for (const [fl, live] of flows) {
      if (live) fl.phase = (fl.phase + dt * 22 / fl.len) % 1;
      const n = fl.dots.length;
      for (let i = 0; i < n; i++) {
        const [x, y] = at(fl.pts, (fl.phase + i / n) % 1);
        fl.dots[i].setAttribute('cx', x.toFixed(2));
        fl.dots[i].setAttribute('cy', y.toFixed(2));
      }
    }
    requestAnimationFrame(frame);
  }

  // 확인용 장면: ?scene=chip | backup | wire | glass
  if (opts.scene === 'chip') eventId = 'texas';
  if (opts.scene === 'backup') { eventId = 'texas'; backup = true; }
  if (opts.scene === 'wire') eventId = 'lockdown';
  if (opts.scene === 'glass') eventId = 'gas';

  render();
  requestAnimationFrame(place);
  requestAnimationFrame(frame);
}

function legLine(cls) {
  return s('svg', { class: 'sc-leg-line', viewBox: '0 0 30 10', 'aria-hidden': 'true' },
    s('line', { x1: 2, y1: 5, x2: 28, y2: 5, class: `sc-ll ${cls}` }), s('circle', { cx: 15, cy: 5, r: 2.6, class: `sc-lc ${cls}` }));
}

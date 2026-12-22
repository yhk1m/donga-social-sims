// © 2026 김용현
// 대도시권 형성 과정, 서울 버전: 실제 수도권 지도 위에 시기별 인구 밀도(높이), 신도시, 교통망, 개발 제한 구역을 보여 준다.
// main.js 가 「서울」을 처음 고를 때 만든다. stage, panel 안에서만 DOM 을 만들고(root 밖 접근 없음), innerHTML 없이 h() 로 출력한다.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { renderLineGraph, createDefaultGraphOptions } from 'csat-chart.js';
import { addBlock } from '../../src/shared/shell.js';
import { attachPivot } from '../../src/shared/orbitPivot.js';
import { h, icon } from '../../src/shared/dom.js';
import {
  DATA, project, SEOUL_STAGES, ROUTES, GREENBELT, PLACES, KIND_LABEL, FIXED_PLACES,
  stageStats, densities, chartSeries, tableRows, unitAt, densify, SOURCES,
} from './seoulModel.js';

const DENS_PER_UNIT = 2000;      // 높이 1(km) = 1km² 에 2,000명
const MIN_H = 0.12;

function richText(text) {
  return text.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? h('b', { class: 'metro-term' }, part) : part));
}
const man = (v) => `${Math.round(v / 1e4).toLocaleString('ko-KR')}만 명`;

export function mountSeoul({ stage, panel, initial = 0, announce = () => {} }) {
  const view = { i: Math.max(0, Math.min(SEOUL_STAGES.length - 1, initial)), active: false, tab: 'chart' };
  const blocks = [];
  const stageEls = [];
  const add = (el) => { addBlock(panel, el); blocks.push(el); return el; };

  // ---------- 무대 위 글자 ----------
  const hudYear = h('span', { class: 'metro-hud-year' });
  const hudStage = h('span', { class: 'metro-hud-stage' });
  const hud = h('div', { class: 'metro-hud' }, hudYear, hudStage);
  const hint = h('div', { class: 'metro-hint' }, '끌어서 돌리기, 휠로 확대, 두 번 눌러 중심 바꾸기');
  const scaleNote = h('div', { class: 'metro-sc-note' }, '높이: 인구 밀도(1km²당 사람 수)');
  stage.append(hud, hint, scaleNote);
  stageEls.push(hud, hint, scaleNote);

  // ---------- 사이드바 ----------
  const stageBtns = SEOUL_STAGES.map((S, i) => h('button', {
    class: 'ds-seg-btn metro-seg-btn', type: 'button', title: `${S.period} ${S.name}`, 'aria-label': S.period,
    on: { click: () => go(i) },
  }, S.btn));
  const prevBtn = h('button', { class: 'ds-btn', type: 'button', on: { click: () => go(view.i - 1) } }, icon('prev'), '이전 시기');
  const nextBtn = h('button', { class: 'ds-btn ds-primary', type: 'button', on: { click: () => go(view.i + 1) } }, '다음 시기', icon('next'));
  add(h('div', { class: 'ds-ctl' },
    h('div', { class: 'ds-seg', role: 'group', 'aria-label': '시기 고르기' }, stageBtns),
    h('div', { class: 'ds-row' }, prevBtn, nextBtn),
  ));

  const stKicker = h('span', { class: 'metro-kicker' });
  const stName = h('h2', { class: 'metro-card-title' });
  const stText = h('p', { class: 'metro-card-text' });
  const stLink = h('p', { class: 'metro-link' });
  add(h('section', { class: 'metro-card', 'aria-live': 'polite' }, stKicker, stName, stText, stLink));

  const tS = h('span', { class: 'metro-trend' }), sS = h('span');
  const tG = h('span', { class: 'metro-trend' }), sG = h('span');
  const tR = h('span', { class: 'metro-trend' }), sR = h('span');
  const statCap = h('span', { class: 'metro-unit' });
  add(h('section', { class: 'ds-ctl' },
    h('h2', { class: 'ds-h2' }, '숫자로 보기 ', statCap),
    h('span', { class: 'metro-cap' }, '▲ ▼ 는 앞 시기와 견준 늘어남, 줄어듦이에요.'),
    h('dl', { class: 'ds-stat' },
      h('dt', { class: 'ds-stat-k' }, '서울 인구'), h('dd', { class: 'ds-stat-v' }, tS, sS),
      h('dt', { class: 'ds-stat-k' }, '경기와 인천 인구'), h('dd', { class: 'ds-stat-v' }, tG, sG),
      h('dt', { class: 'ds-stat-k' }, '수도권 비율 ', h('span', { class: 'metro-unit' }, '(전국 대비)')), h('dd', { class: 'ds-stat-v' }, tR, sR),
    ),
  ));

  // 그래프와 표(그래프 대안)
  const tabChart = h('button', { class: 'ds-seg-btn', type: 'button', role: 'tab', 'aria-selected': 'true', on: { click: () => setTab('chart') } }, '그래프');
  const tabTable = h('button', { class: 'ds-seg-btn', type: 'button', role: 'tab', 'aria-selected': 'false', on: { click: () => setTab('table') } }, '표');
  const chartCanvas = h('canvas', { class: 'metro-chart', width: 800, height: 540, role: 'img', 'aria-label': '서울과 경기 인구 변화 꺾은선 그래프, 1970~2020년' });
  const rows = tableRows();
  const table = h('div', { class: 'metro-table-box', role: 'tabpanel', hidden: '' },
    h('table', { class: 'metro-table' },
      h('caption', { class: 'metro-cap' }, '인구총조사, 단위 만 명'),
      h('thead', {}, h('tr', {}, ['연도', '서울', '경기', '인천', '수도권 비율'].map((t) => h('th', { class: 'metro-td metro-th-col', scope: 'col' }, t)))),
      h('tbody', {}, rows.map((r) => h('tr', { dataset: { year: String(r.year) } },
        h('th', { class: 'metro-td metro-th-row', scope: 'row' }, `${r.year}`),
        h('td', { class: 'metro-td' }, Math.round(r.seoul / 1e4).toLocaleString('ko-KR')),
        h('td', { class: 'metro-td' }, Math.round(r.gg / 1e4).toLocaleString('ko-KR') + (r.ggWithIc ? '*' : '')),
        h('td', { class: 'metro-td' }, r.ic == null ? '' : Math.round(r.ic / 1e4).toLocaleString('ko-KR')),
        h('td', { class: 'metro-td' }, `${r.share.toFixed(1)}%`),
      ))),
    ),
    h('span', { class: 'metro-cap' }, '* 1960~1970년 경기는 그때 경계로 인천을 포함해요. 1975년부터는 2010년 행정 구역으로 맞춘 값이에요.'),
  );
  const chartBox = h('div', { role: 'tabpanel' }, chartCanvas,
    h('span', { class: 'metro-cap' }, '경기는 2010년 행정 구역으로 맞춘 1975년부터 그렸어요. 고른 시기까지 보여요.'));
  add(h('section', { class: 'metro-chart-box' },
    h('div', { class: 'ds-seg', role: 'tablist', 'aria-label': '그래프와 표' }, tabChart, tabTable),
    chartBox, table,
  ));

  // 칩은 밝은 테마 범위에 둔다: 무대 지도가 밝게 고정이라 어둡게에서도 지도와 같은 색이 되게
  const chip = (cls) => h('span', { class: 'metro-chip-box', 'data-theme': 'light' }, h('span', { class: `metro-sw-chip ${cls}` }));
  const item = (c, label) => h('span', { class: 'metro-legend-item' }, c, label);
  add(h('section', { class: 'ds-ctl' }, h('h2', { class: 'ds-h2' }, '범례'),
    h('div', { class: 'metro-legend' },
      item(chip('metro-chip-seoul'), '서울'),
      item(chip('metro-chip-gg'), '경기와 인천'),
      item(chip('metro-sw-chip metro-chip-line metro-chip-rail'), '전철, 광역 철도'),
      item(chip('metro-sw-chip metro-chip-line metro-chip-road'), '고속 도로'),
      item(chip('metro-chip-gb'), '개발 제한 구역(모식)'),
      item(chip('metro-chip-water'), '한강, 바다'),
    ),
    h('p', { class: 'metro-cap' }, '진한 색, 높은 기둥일수록 인구 밀도가 높아요.'),
  ));

  add(h('details', { class: 'metro-src' },
    h('summary', { class: 'metro-src-sum' }, '자료 출처'),
    SOURCES.map((t) => h('p', { class: 'metro-src-p' }, t)),
  ));

  // ---------- 장면 ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.classList.add('ds-canvas', 'metro-seoul-canvas');
  // three 가 캔버스에 인라인 display:block 을 붙여 [hidden] 이 먹지 않는다. 표시는 .ds-canvas 규칙에 맡긴다(보기 바꿀 때 숨기기).
  renderer.domElement.style.removeProperty('display');
  stage.prepend(renderer.domElement);
  stageEls.push(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 1, 2000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = 1.32;
  controls.minDistance = 40;
  controls.maxDistance = 420;
  controls.target.set(-4, 0, 9);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b2a0, 1.55));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-60, 120, 80);
  scene.add(sun);

  // 색: 무대(밝은 화면 고정)의 역할 변수
  const css = getComputedStyle(stage);
  const cv = (name, fallback) => new THREE.Color((css.getPropertyValue(name) || '').trim() || fallback);
  const C = {
    sea: cv('--map-sea', '#e9f0f3'), land: cv('--map-land', '#fbfaf7'), border: cv('--map-border', '#c9cdd3'), coast: cv('--map-coast', '#7d8a94'),
    seoul: cv('--data-1', '#006b64'), gg: cv('--data-2', '#be7a05'), rail: cv('--data-3', '#333333'), road: cv('--data-4', '#868f9c'),
  };
  const otherLand = C.land.clone().lerp(C.border, 0.45);

  // 바다
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.sea }));
  sea.position.y = -0.06;
  scene.add(sea);

  const toShapes = (polys) => polys.map((p) => {
    const ring = (f) => { const v = []; for (let i = 0; i < f.length; i += 2) v.push(new THREE.Vector2(f[i], -f[i + 1])); return v; };
    const sh = new THREE.Shape(ring(p[0]));
    for (const hole of p.slice(1)) sh.holes.push(new THREE.Path(ring(hole)));
    return sh;
  });
  // 수도권 밖 땅(강원, 충청, 북한)
  {
    const g = new THREE.ShapeGeometry(toShapes([...(DATA.other || []), ...DATA.nk])).rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: otherLand }));
    m.position.y = -0.02;
    scene.add(m);
  }

  // 시군구 기둥(솟은 면)
  const edgeMat = new THREE.LineBasicMaterial({ color: C.coast, transparent: true, opacity: 0.55 });
  const unitMeshes = DATA.units.map((u) => {
    const g = new THREE.ExtrudeGeometry(toShapes(u.polys), { depth: 1, bevelEnabled: false }).rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: C.land }));
    const pts = [];
    for (const p of u.polys) {
      const f = p[0];
      for (let i = 0; i < f.length; i += 2) {
        const j = (i + 2) % f.length;
        pts.push(f[i], 1.001, f[i + 1], f[j], 1.001, f[j + 1]);
      }
    }
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    mesh.add(new THREE.LineSegments(eg, edgeMat));
    scene.add(mesh);
    return mesh;
  });
  // 두 번 누르면 그 자리가 회전 중심(수도권 시군구가 차지한 범위 안)
  const unitBox = new THREE.Box3();
  for (const m of unitMeshes) unitBox.expandByObject(m);
  attachPivot({
    controls, camera, scene,
    bounds: { min: [unitBox.min.x, 0, unitBox.min.z], max: [unitBox.max.x, 40, unitBox.max.z] },
    groundY: 0,
    onPivot: () => announce('회전 중심을 옮겼어요'),
  });
  const heights = new Float32Array(DATA.units.length);
  let fromH = new Float32Array(DATA.units.length), toH = new Float32Array(DATA.units.length);
  const hAt = (k) => (k < 0 ? 0 : heights[k]);

  // ---------- 땅 위에 얹는 띠(한강, 철도, 도로, 개발 제한 구역) ----------
  // 꼭짓점마다 아래 시군구 번호를 미리 구해 두고, 높이가 바뀌면 그 위로 다시 얹는다.
  const drapes = [];
  function ribbon(pts, width, color, { lift = 0.08, opacity = 1, sides = null } = {}) {
    const n = pts.length;
    const pos = new Float32Array(n * 2 * 3);
    const idx = [];
    const under = [];
    for (let k = 0; k < n; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1];
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      const nx = -dz * width / 2, nz = dx * width / 2;
      pos.set([pts[k][0] + nx, 0, pts[k][1] + nz, pts[k][0] - nx, 0, pts[k][1] - nz], k * 6);
      if (k > 0) { const o = (k - 1) * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
      // 강은 양쪽 기슭(강 중심선에서 0.9km 떨어진 곳) 가운데 높은 쪽 위에 얹는다
      under.push(sides ? [unitAt(pts[k][0] - dz * sides, pts[k][1] + dx * sides), unitAt(pts[k][0] + dz * sides, pts[k][1] - dx * sides)] : [unitAt(pts[k][0], pts[k][1])]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mat = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, mat);
    mesh.renderOrder = opacity < 1 ? 1 : 2;
    scene.add(mesh);
    const d = { mesh, under, lift };
    drapes.push(d);
    return d;
  }
  function band(cx, cz, r0, r1, color, opacity) {
    // 고리를 각도 120칸, 반지름 3칸으로 나눈 띠
    const A = 120, Rn = 3;
    const pos = new Float32Array((A + 1) * (Rn + 1) * 3);
    const idx = [], under = [];
    for (let a = 0; a <= A; a++) {
      const th = (a / A) * Math.PI * 2;
      for (let r = 0; r <= Rn; r++) {
        const rr = r0 + ((r1 - r0) * r) / Rn;
        const x = cx + Math.cos(th) * rr, z = cz + Math.sin(th) * rr;
        pos.set([x, 0, z], (a * (Rn + 1) + r) * 3);
        under.push([unitAt(x, z)]);
        if (a > 0 && r > 0) {
          const p = (a - 1) * (Rn + 1) + r - 1, q = a * (Rn + 1) + r - 1;
          idx.push(p, q, p + 1, p + 1, q, q + 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
    mesh.renderOrder = 1;
    scene.add(mesh);
    const d = { mesh, under, lift: 0.06, band: true };
    drapes.push(d);
    return d;
  }
  function placeDrapes() {
    for (const d of drapes) {
      if (!d.mesh.visible) continue;
      const pos = d.mesh.geometry.attributes.position;
      const per = d.band ? 1 : 2;
      for (let k = 0; k < d.under.length; k++) {
        let y = 0;
        for (const u of d.under[k]) y = Math.max(y, hAt(u));
        y += d.lift;
        for (let s = 0; s < per; s++) pos.setY(k * per + s, y);
      }
      pos.needsUpdate = true;
    }
  }

  for (const line of DATA.han) {
    const pts = [];
    for (let i = 0; i < line.length; i += 2) pts.push([line[i], line[i + 1]]);
    ribbon(densify(pts, 0.5), 1.1, C.sea, { lift: 0.04, sides: 0.9 });
  }
  const gbCenter = project(GREENBELT.lon, GREENBELT.lat);
  const gb = band(gbCenter[0], gbCenter[1], GREENBELT.r0, GREENBELT.r1, C.road, 0.32);
  const routeObjs = ROUTES.map((r) => ({
    r, d: ribbon(densify(r.pts.map(([lo, la]) => project(lo, la)), 0.6, r.loop), r.kind === 'rail' ? 0.62 : 0.5, r.kind === 'rail' ? C.rail : C.road, { lift: r.kind === 'rail' ? 0.12 : 0.1 }),
  }));

  // ---------- 화면 이름표 ----------
  const tags = [];
  const addTag = (text, cls, x, z, test, prio) => {
    const el = h('div', { class: `metro-tag ${cls}` }, text);
    stage.append(el);
    stageEls.push(el);
    tags.push({ el, x, z, k: unitAt(x, z), test, prio, w: 0, hh: 0 });
  };
  for (const p of FIXED_PLACES) {
    const [x, z] = project(p.lon, p.lat);
    addTag(p.name, p.big ? 'metro-tag-big' : p.sea ? 'metro-tag-sea' : 'metro-tag-plain', x, z, () => true, p.big ? 0 : 3);
  }
  for (const p of PLACES) {
    const [x, z] = project(p.lon, p.lat);
    const kind = KIND_LABEL[p.kind];
    const el = [p.name, kind ? h('small', { class: 'metro-tag-kind' }, kind) : null];
    addTag(el, `metro-tag-place metro-tag-${p.kind}`, x, z, (i) => i === p.stage, 1);
  }
  const proj = new THREE.Vector3();
  function placeTags() {
    const w = stage.clientWidth, hh = stage.clientHeight;
    const placed = [];
    const order = tags.filter((t) => t.test(view.i)).sort((a, b) => a.prio - b.prio);
    for (const t of tags) if (!order.includes(t)) t.el.style.opacity = '0';
    for (const t of order) {
      proj.set(t.x, hAt(t.k) + 0.6, t.z).project(camera);
      if (proj.z >= 1) { t.el.style.opacity = '0'; continue; }
      if (!t.w) { t.w = t.el.offsetWidth; t.hh = t.el.offsetHeight; }
      const px = (proj.x * 0.5 + 0.5) * w, py = (-proj.y * 0.5 + 0.5) * hh;
      // 자리: 점 위(기본) → 점 아래 → 왼쪽 → 오른쪽 → 두 칸 위 → 두 칸 아래. 모두 겹치면 숨긴다(자리를 옮겨도 점에 붙어 있게)
      const W2 = t.w / 2, H = t.hh;
      const spots = [[px - W2, py - H], [px - W2, py + 4], [px - t.w - 6, py - H / 2], [px + 6, py - H / 2], [px - W2, py - 2 * H - 4], [px - W2, py + H + 8]];
      let got = null;
      for (const [x0, y0] of spots) {
        const rect = [x0, y0, x0 + t.w, y0 + H];
        if (rect[0] < 4 || rect[2] > w - 4 || rect[1] < 4 || rect[3] > hh - 4) continue;   // 무대 밖
        if (placed.some((q) => rect[0] < q[2] + 3 && rect[2] + 3 > q[0] && rect[1] < q[3] + 2 && rect[3] + 2 > q[1])) continue;
        got = rect;
        break;
      }
      t.el.style.opacity = got ? '1' : '0';
      if (got) { placed.push(got); t.el.style.transform = `translate(${got[0]}px, ${got[1]}px)`; }
    }
  }
  function remeasure() { for (const t of tags) { t.w = 0; t.hh = 0; } }

  // ---------- 카메라 맞춤 ----------
  let placedCam = false;
  function resize() {
    const w = stage.clientWidth, hh = stage.clientHeight;
    if (!w || !hh) return;
    renderer.setSize(w, hh, false);
    camera.aspect = w / hh;
    if (!placedCam) {
      const dist = camera.aspect >= 1.2 ? 128 : 160;
      camera.position.set(0, dist * 0.8, dist * 0.6).add(controls.target);
      placedCam = true;
    }
    camera.updateProjectionMatrix();
    remeasure();
  }
  new ResizeObserver(() => { if (view.active) resize(); }).observe(stage);

  // ---------- 그래프 ----------
  const series = chartSeries();
  const chartCtx = chartCanvas.getContext('2d');
  const chartOpts = {
    ...createDefaultGraphOptions(),
    title: '서울과 경기 인구',
    fontFamily: 'sans',
    legendPosition: 'bottom',
    fontSize: { title: 42, axisLabel: 38, tick: 36, dataLabel: 38 },
    fontStack: {
      serif: "'HY신명조', 'Noto Serif KR', Batang, '바탕', serif",
      sans: "'Noto Sans KR', 'Malgun Gothic', '맑은 고딕', 'Apple SD Gothic Neo', sans-serif",
    },
  };
  function drawChart() {
    const upto = SEOUL_STAGES[view.i].year;
    const cut = (arr) => arr.map((v, k) => (series.years[k] <= upto && v != null ? Math.round(v / 1e4) : null));
    renderLineGraph(chartCtx, chartCanvas.width, chartCanvas.height, {
      series: [
        { label: '서울', values: cut(series.seoul), lineStyle: 'solid', marker: 'circle', stroke: '#1d2126' },
        { label: '경기', values: cut(series.gg), lineStyle: 'dashed', marker: 'square', hollowMarker: true, stroke: '#1d2126' },
      ],
      xLabels: series.years.map((y) => (y % 10 === 0 ? String(y) : '')),
      xUnit: '(년)',
      yUnit: '(만 명)',
      yRange: { min: 0, max: 1400, auto: false, step: 200 },
      labelPlacement: 'legend',
      showMarkers: true,
      xGrid: false,
    }, chartOpts);
  }
  function setTab(t) {
    view.tab = t;
    tabChart.setAttribute('aria-selected', String(t === 'chart'));
    tabTable.setAttribute('aria-selected', String(t === 'table'));
    chartBox.hidden = t !== 'chart';
    table.hidden = t !== 'table';
  }

  // ---------- 단계 바꾸기 ----------
  function trend(el, now, before) {
    if (before == null) { el.textContent = ''; el.className = 'metro-trend'; return; }
    const up = now > before * 1.002, down = now < before * 0.998;
    el.textContent = up ? '▲' : down ? '▼' : '';
    el.className = `metro-trend${up ? ' metro-up' : down ? ' metro-down' : ''}`;
  }
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let tween = null;
  function applyColors() {
    for (let k = 0; k < unitMeshes.length; k++) {
      const base = DATA.units[k].sido === 'S' ? C.seoul : C.gg;
      const t = 0.16 + 0.84 * Math.min(1, heights[k] / 9);
      unitMeshes[k].material.color.copy(C.land).lerp(base, t);
      unitMeshes[k].scale.y = Math.max(MIN_H, heights[k]);
    }
  }
  function go(i) {
    view.i = Math.max(0, Math.min(SEOUL_STAGES.length - 1, i));
    const S = SEOUL_STAGES[view.i];
    const st = stageStats(view.i);
    const prev = view.i > 0 ? stageStats(view.i - 1) : null;
    hudYear.textContent = `${S.period}`;
    hudStage.textContent = `${view.i + 1}단계 ${S.name}`;
    stKicker.textContent = `${view.i + 1}단계, ${S.period}. 지도와 수치는 ${S.year}년 인구총조사`;
    stName.textContent = S.name;
    stText.replaceChildren(...richText(S.text));
    stLink.replaceChildren(h('b', { class: 'metro-link-k' }, '가상 도시와 견주기 '), ...richText(S.link));
    stageBtns.forEach((b, k) => b.setAttribute('aria-pressed', String(k === view.i)));
    prevBtn.disabled = view.i === 0;
    nextBtn.disabled = view.i === SEOUL_STAGES.length - 1;
    statCap.textContent = `(${S.year}년)`;
    sS.textContent = man(st.seoul);
    sG.textContent = man(st.ggic);
    sR.textContent = `${st.share.toFixed(1)}%`;
    trend(tS, st.seoul, prev?.seoul);
    trend(tG, st.ggic, prev?.ggic);
    trend(tR, st.share, prev?.share);
    for (const row of table.querySelectorAll('tr[data-year]')) row.classList.toggle('metro-row-on', Number(row.dataset.year) === S.year);
    // 교통망과 개발 제한 구역
    for (const o of routeObjs) o.d.mesh.visible = view.i >= o.r.stage;
    gb.mesh.visible = view.i >= GREENBELT.stage;
    // 높이
    const dens = densities(view.i);
    fromH = heights.slice();
    toH = Float32Array.from(dens, (d) => d / DENS_PER_UNIT);
    tween = { t0: performance.now(), dur: reduce || !view.active ? 0 : 700 };
    step(performance.now());
    drawChart();
  }
  function step(now) {
    if (!tween) return;
    const u = tween.dur ? Math.min(1, (now - tween.t0) / tween.dur) : 1;
    const e = u * u * (3 - 2 * u);
    for (let k = 0; k < heights.length; k++) heights[k] = fromH[k] + (toH[k] - fromH[k]) * e;
    applyColors();
    placeDrapes();
    if (u >= 1) tween = null;
  }

  // ---------- 그리기 반복 ----------
  function frame(now) {
    if (!view.active) return;
    step(now);
    controls.update();
    renderer.render(scene, camera);
    placeTags();
    requestAnimationFrame(frame);
  }

  go(view.i);

  return {
    blocks, stageEls,
    show() {
      view.active = true;
      for (const el of blocks) el.hidden = false;
      for (const el of stageEls) el.hidden = false;
      resize();
      requestAnimationFrame(frame);
    },
    hide() {
      view.active = false;
      for (const el of blocks) el.hidden = true;
      for (const el of stageEls) el.hidden = true;
    },
    relayout() { remeasure(); },
    go,
  };
}

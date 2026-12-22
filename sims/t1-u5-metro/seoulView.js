// © 2026 김용현
// 대도시권 형성 과정, 서울 버전: 가상 도시처럼 2km 격자 칸 블록으로 수도권의 시기별 인구 밀도(높이, 등급 색), 신도시, 교통망, 개발 제한 구역을 보여 준다.
// main.js 가 「서울」을 처음 고를 때 만든다. stage, panel 안에서만 DOM 을 만들고(root 밖 접근 없음), innerHTML 없이 h() 로 출력한다.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { renderLineGraph, createDefaultGraphOptions } from 'csat-chart.js';
import { addBlock } from '../../src/shared/shell.js';
import { attachPivot } from '../../src/shared/orbitPivot.js';
import { h, icon } from '../../src/shared/dom.js';
import {
  DATA, GRID, METRO_CELLS, project, SEOUL_STAGES, ROUTES, GREENBELT, PLACES, KIND_LABEL, FIXED_PLACES,
  stageStats, cellDensity, densClass, mapYear, chartSeries, tableRows, metroAt, cellCenter, densify, SOURCES,
} from './seoulModel.js';

// 높이: 인구 밀도의 0.7제곱에 비례(아주 붐비는 칸이 지나치게 솟지 않고 낮은 칸도 보이게).
// 1km²에 1,500명 = 약 1.5, 10,000명 = 5.6, 30,000명 = 12 (칸 한 변 2)
const H_K = 0.00885, H_P = 0.7;
const TILE = 0.25;               // 바닥 타일 두께
const FOOT_TILE = 0.94, FOOT_BLOCK = 0.8, FOOT_RIVER = 0.42;   // 한강이 지나는 칸은 가는 기둥(물길이 보이게)
const blockH = (d) => (densClass(d) === 0 ? 0 : H_K * Math.pow(d, H_P));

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
  const scaleNote = h('div', { class: 'metro-sc-note' }, '높이: 인구 밀도, 한 칸은 가로세로 2km');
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
      item(chip('metro-chip-seoul'), '서울 도시 중심'),
      item(chip('metro-chip-seoul-sub'), '서울 도시 주변'),
      item(chip('metro-chip-gg'), '경기, 인천 도시 중심'),
      item(chip('metro-chip-gg-sub'), '경기, 인천 도시 주변'),
      item(chip('metro-chip-rural'), '촌락, 녹지'),
      item(chip('metro-chip-water'), '한강, 바다'),
      item(chip('metro-sw-chip metro-chip-line metro-chip-rail'), '전철, 광역 철도'),
      item(chip('metro-sw-chip metro-chip-line metro-chip-road'), '고속 도로'),
      item(chip('metro-chip-gb'), '개발 제한 구역(모식)'),
      item(chip('metro-sw-chip metro-chip-line metro-chip-border'), '서울 경계'),
    ),
    h('p', { class: 'metro-cap' }, '한 칸은 가로세로 2km예요. 높이는 인구 밀도이고, 아주 붐비는 칸이 지나치게 솟지 않게 눈금을 줄였어요. 한강이 지나는 칸은 물길이 보이게 가는 기둥으로 그렸어요.'),
    h('p', { class: 'metro-cap' }, '색: 1km²에 1,500명 이상은 도시 중심, 300명 이상은 도시 주변, 그보다 적으면 촌락, 녹지예요(국제 연합 통계 위원회가 2020년에 권고한 도시화 정도의 칸 기준).'),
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
  controls.target.set(-3, 0, 5);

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
  const tone = (base, t) => C.land.clone().lerp(base, t);
  // 등급 색: [촌락, 도시 주변, 도시 중심] × [서울, 경기와 인천]
  const GRADE = { S: [tone(C.seoul, 0.1), tone(C.seoul, 0.5), C.seoul.clone()], O: [tone(C.gg, 0.1), tone(C.gg, 0.5), C.gg.clone()] };

  // 바다
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.sea }));
  sea.position.y = -0.02;
  scene.add(sea);

  const boxGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const m4 = new THREE.Matrix4();
  const CELL = GRID.cell;
  const isSeoulK = METRO_CELLS.map((c) => GRID.cls[c] === '1');
  const riverSet = new Set(GRID.river);
  const footK = METRO_CELLS.map((c) => CELL * (riverSet.has(c) ? FOOT_RIVER : FOOT_BLOCK));

  // 바닥 타일: 바다를 뺀 모든 칸(수도권 밖 남한과 북한은 흐린 바탕색, 수도권은 땅색)
  const landCells = [];
  for (let c = 0; c < GRID.cls.length; c++) if (GRID.cls[c] !== '0') landCells.push(c);
  const tiles = new THREE.InstancedMesh(boxGeo, new THREE.MeshLambertMaterial(), landCells.length);
  landCells.forEach((c, n) => {
    const [x, z] = cellCenter(c);
    m4.makeScale(CELL * FOOT_TILE, TILE, CELL * FOOT_TILE).setPosition(x, 0, z);
    tiles.setMatrixAt(n, m4);
    const cl = GRID.cls[c];
    tiles.setColorAt(n, cl === '4' || cl === '5' ? otherLand : cl === '1' ? GRADE.S[0] : GRADE.O[0]);
  });
  scene.add(tiles);

  // 수도권 칸 블록(하나의 InstancedMesh, 약 3,000개)
  const NK = METRO_CELLS.length;
  const blocksMesh = new THREE.InstancedMesh(boxGeo, new THREE.MeshLambertMaterial({ flatShading: true }), NK);
  blocksMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const cellXZ = METRO_CELLS.map(cellCenter);
  scene.add(blocksMesh);

  // 두 번 누르면 그 자리가 회전 중심(격자 범위 안)
  const gx0 = GRID.x0, gz0 = GRID.z0, gx1 = GRID.x0 + GRID.cols * CELL, gz1 = GRID.z0 + GRID.rows * CELL;
  attachPivot({
    controls, camera, scene,
    bounds: { min: [gx0, 0, gz0], max: [gx1, 30, gz1] },
    groundY: TILE,
    onPivot: () => announce('회전 중심을 옮겼어요'),
  });

  // 블록 높이(타일 위로 솟은 만큼). 촌락, 녹지 칸은 0(타일만 보임)
  const heights = new Float32Array(NK);
  let fromH = new Float32Array(NK), toH = new Float32Array(NK);
  let grade = new Uint8Array(NK);
  const topAt = (k) => (k < 0 ? TILE : TILE + heights[k]);   // 그 칸 윗면 높이

  // ---------- 땅 위에 얹는 띠(한강, 철도, 도로, 서울 경계) ----------
  // 꼭짓점마다 아래 칸 순번을 미리 구해 두고, 높이가 바뀌면 그 칸 윗면 위로 다시 얹는다.
  const drapes = [];
  function ribbon(pts, width, color, { lift = 0.08, opacity = 1, floor = false } = {}) {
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
      under.push(floor ? -1 : metroAt(pts[k][0], pts[k][1]));   // floor: 늘 타일 윗면(-1)
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, mat);
    mesh.renderOrder = 2;
    mesh.userData.noPivot = true;
    scene.add(mesh);
    const d = { mesh, under, lift };
    drapes.push(d);
    return d;
  }
  function placeDrapes() {
    for (const d of drapes) {
      if (!d.mesh.visible) continue;
      const pos = d.mesh.geometry.attributes.position;
      for (let k = 0; k < d.under.length; k++) {
        const y = topAt(d.under[k]) + d.lift;
        pos.setY(k * 2, y); pos.setY(k * 2 + 1, y);
      }
      pos.needsUpdate = true;
    }
  }
  // 바닥에 까는 고리(개발 제한 구역): 블록 위에 뜨지 않게 타일 윗면에 붙이고, 블록이 서면 그 밑에 가린다
  function band(cx, cz, r0, r1, color, opacity) {
    const A = 160;
    const pos = [], idx = [];
    for (let a = 0; a <= A; a++) {
      const th = (a / A) * Math.PI * 2;
      for (const rr of [r0, r1]) pos.push(cx + Math.cos(th) * rr, TILE + 0.03, cz + Math.sin(th) * rr);
      if (a > 0) { const o = (a - 1) * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
    mesh.renderOrder = 1;
    mesh.userData.noPivot = true;
    scene.add(mesh);
    return { mesh };
  }
  const edgePlacers = [];
  // 경계: 칸 사이 변 가운데 양쪽 소속이 다른 곳(서울과 그 밖은 굵게, 시도 경계와 수도권 바깥은 가늘게)
  {
    const seoulEdges = [], sidoEdges = [];
    const cl = (i, j) => (i < 0 || j < 0 || i >= GRID.cols || j >= GRID.rows ? '0' : GRID.cls[j * GRID.cols + i]);
    for (let j = 0; j < GRID.rows; j++) for (let i = 0; i < GRID.cols; i++) {
      const a = cl(i, j);
      for (const [di, dj] of [[1, 0], [0, 1]]) {
        const b = cl(i + di, j + dj);
        if (a === b) continue;
        const x = GRID.x0 + (i + 1) * CELL, z = GRID.z0 + (j + 1) * CELL;
        const seg = di ? [[x, z - CELL], [x, z]] : [[x - CELL, z], [x, z]];
        const ks = [metroAt(...cellCenter(j * GRID.cols + i)), metroAt(...cellCenter((j + dj) * GRID.cols + i + di))];
        if (a === '1' || b === '1') seoulEdges.push({ seg, ks });
        else if (a !== '0' && b !== '0' && ('123'.includes(a) || '123'.includes(b))) sidoEdges.push({ seg, ks });
      }
    }
    // 서울 경계는 양쪽 칸 가운데 높은 윗면 위에(블록에 가리지 않게), 시도 경계는 타일 윗면에
    const edgeMesh = (edges, width, color, drape) => {
      const pos = new Float32Array(edges.length * 4 * 3), idx = [];
      edges.forEach(({ seg: [[ax, az], [bx, bz]] }, n) => {
        const nx = (az === bz ? 0 : width / 2), nz = (az === bz ? width / 2 : 0);
        pos.set([ax - nx, 0, az - nz, ax + nx, 0, az + nz, bx - nx, 0, bz - nz, bx + nx, 0, bz + nz], n * 12);
        const o = n * 4;
        idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setIndex(idx);
      const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
      mesh.renderOrder = 2;
      mesh.userData.noPivot = true;
      scene.add(mesh);
      const place = () => {
        edges.forEach(({ ks }, n) => {
          const y = (drape ? Math.max(topAt(ks[0]), topAt(ks[1])) : TILE) + 0.04;
          for (let v = 0; v < 4; v++) pos[(n * 4 + v) * 3 + 1] = y;
        });
        g.attributes.position.needsUpdate = true;
      };
      place();
      return place;
    };
    edgePlacers.push(edgeMesh(seoulEdges, 0.42, C.seoul.clone().multiplyScalar(0.7), true));
    edgeMesh(sidoEdges, 0.2, C.coast, false);
  }
  // 한강: 블록 윗면 위에서도 보이게 바다색보다 조금 짙은 물색
  const water = C.sea.clone().lerp(C.coast, 0.3);
  for (const line of DATA.han) {
    const pts = [];
    for (let i = 0; i < line.length; i += 2) pts.push([line[i], line[i + 1]]);
    ribbon(densify(pts, 0.4), 1.3, water, { lift: 0.05, floor: true });
  }
  const gbCenter = project(GREENBELT.lon, GREENBELT.lat);
  const gb = band(gbCenter[0], gbCenter[1], GREENBELT.r0, GREENBELT.r1, C.road, 0.34);
  const routeObjs = ROUTES.map((r) => ({
    r, d: ribbon(densify(r.pts.map(([lo, la]) => project(lo, la)), 0.4, r.loop), r.kind === 'rail' ? 0.6 : 0.5, r.kind === 'rail' ? C.rail : C.road, { lift: r.kind === 'rail' ? 0.12 : 0.1 }),
  }));

  // ---------- 화면 이름표 ----------
  const tags = [];
  const addTag = (text, cls, x, z, test, prio) => {
    const el = h('div', { class: `metro-tag ${cls}` }, text);
    stage.append(el);
    stageEls.push(el);
    tags.push({ el, x, z, k: metroAt(x, z), test, prio, w: 0, hh: 0 });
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
      proj.set(t.x, topAt(t.k) + 0.6, t.z).project(camera);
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
      const dist = camera.aspect >= 1.2 ? 118 : 145;
      camera.position.set(0, dist * 0.78, dist * 0.62).add(controls.target);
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
  const tmpC = new THREE.Color();
  function applyBlocks() {
    for (let k = 0; k < NK; k++) {
      const hgt = heights[k];
      const [x, z] = cellXZ[k];
      // 촌락, 녹지 칸은 블록을 타일 안에 숨긴다(타일 색만 보임)
      const f = footK[k];
      if (hgt < 0.02) m4.makeScale(f, TILE * 0.5, f);
      else m4.makeScale(f, TILE + hgt, f);
      m4.setPosition(x, 0, z);
      blocksMesh.setMatrixAt(k, m4);
    }
    blocksMesh.instanceMatrix.needsUpdate = true;
  }
  function applyGrades() {
    for (let k = 0; k < NK; k++) {
      tmpC.copy((isSeoulK[k] ? GRADE.S : GRADE.O)[grade[k]]);
      blocksMesh.setColorAt(k, tmpC);
    }
    blocksMesh.instanceColor.needsUpdate = true;
  }
  function go(i) {
    view.i = Math.max(0, Math.min(SEOUL_STAGES.length - 1, i));
    const S = SEOUL_STAGES[view.i];
    const st = stageStats(view.i);
    const prev = view.i > 0 ? stageStats(view.i - 1) : null;
    hudYear.textContent = `${S.period}`;
    hudStage.textContent = `${view.i + 1}단계 ${S.name}`;
    const my = mapYear(view.i);
    stKicker.textContent = my === S.year
      ? `${view.i + 1}단계, ${S.period}. 지도와 수치는 ${S.year}년`
      : `${view.i + 1}단계, ${S.period}. 수치는 ${S.year}년, 격자 지도는 ${my}년`;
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
    // 높이와 등급 색(격자 칸 인구는 시군구 합을 인구총조사에 맞춘 값)
    const dens = cellDensity(view.i);
    fromH = heights.slice();
    toH = Float32Array.from(dens, blockH);
    grade = Uint8Array.from(dens, densClass);
    applyGrades();
    tween = { t0: performance.now(), dur: reduce || !view.active ? 0 : 700 };
    step(performance.now());
    drawChart();
  }
  function step(now) {
    if (!tween) return;
    const u = tween.dur ? Math.min(1, (now - tween.t0) / tween.dur) : 1;
    const e = u * u * (3 - 2 * u);
    for (let k = 0; k < heights.length; k++) heights[k] = fromH[k] + (toH[k] - fromH[k]) * e;
    applyBlocks();
    placeDrapes();
    for (const f of edgePlacers) f();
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

// © 2026 김용현
// 난지도에서 월드컵 공원까지 (통합사회 1 130쪽 지식 +)
// 무대: 한강 옆 난지도를 양식화한 3D 장면(실제 고도 자료 없음). 연도 슬라이더 1978~지금, 재생.
//   1978~1993: 트럭이 들어오고 쓰레기 산 두 개가 해마다 높아진다. 옆에 크기 견줌 아파트(15층, 약 45m)와 산 꼭대기 높이 점선.
//   1993 뒤: 매립이 멈추고 흙을 덮고, 풀과 나무가 자라고, 교과서의 5개 테마 공원 이름이 차례로 나타난다.
// 높이는 늘리지 않고 실제 비율(가로, 세로 모두 1단위 = 10m)로 그린다. 트럭과 사람만 잘 보이게 크게 그린다.
// 계산은 model.js(순수 함수). 나무, 꽃, 쓰레기 무늬 자리만 씨앗 고정 난수.
// 칠판 모드: 무대 머리 글자와 이름표는 CSS var(--bk) 로 커진다. 3D 장면은 크기 맞춤(ResizeObserver)만 한다.
// 규칙(EMBED_RULES.md): DOM 은 h() 로만, 검색은 root 안에서만. 텍스처는 캔버스로 만든다(그림 파일, data: 없음).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createShell, addBlock } from '../../src/shared/shell.js';
import { attachPivot } from '../../src/shared/orbitPivot.js';
import { h, icon, clear } from '../../src/shared/dom.js';
import './style.css';
import {
  YEAR_START, YEAR_STOP, YEAR_NOW, TRUCKS_TB, TOTAL_TB, HEIGHT_TB, TRUCK_MIN, TRUCK_MAX, TRUCK_STEP,
  APT_FLOORS, FLOOR_M, VISITORS_YEAR, SHAPE, PARKS,
  cumulative, heightFromTons, fullYear, floorsOf, restore, phase, parkShown, isTextbook, visitors,
} from './model.js';

const U = 10;                         // 장면 1단위 = 10m
const RU = SHAPE.R / U, LU = SHAPE.L / U, SL = SHAPE.S;
const MOUNDS = [{ cx: -60, cz: 0 }, { cx: 60, cz: 0 }];   // 서쪽(노을 공원), 동쪽(하늘 공원)
const APT = { x: 124, z: 8, w: 2, d: 6, hgt: (APT_FLOORS * FLOOR_M) / U };
const ISLAND = { x0: -128, x1: 152, z0: -34, z1: 33 };
const YEARS_PER_SEC = 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const fmtInt = (v) => Math.round(v).toLocaleString('ko-KR');
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const bump = (x, z) => Math.sin(x * 0.9 + z * 0.4) * 0.5 + Math.sin(x * 0.31 - z * 1.07) * 0.35 + Math.sin(x * 2.3 + z * 1.9) * 0.15;
/** 산 하나의 높이(단위). 경기장 모양 받침에서 기울기 SL 로 올라가 hu 에서 평평해진다 */
function moundH(m, x, z, hu) {
  const dx = Math.max(0, Math.abs(x - m.cx) - LU);
  const d = Math.hypot(dx, z - m.cz);
  return { y: clamp((RU - d) / SL, 0, hu), d };
}
const tonsWord = (t) => {
  const man = t / 10000;
  return man >= 1 ? `${fmtInt(man)}만 톤` : t > 0 ? '1만 톤 미만' : '0톤';
};

export default function mount(root) {
  const { stage, panel } = createShell(root, 't1-u5-nanjido');
  stage.classList.add('nj-stage');
  const st = { year: YEAR_START, trucks: TRUCKS_TB, playing: false };

  // ---------- 무대 머리: 읽는 수치 넷 ----------
  const read = (key, label) => {
    const val = h('b', { class: 'nj-read-v' });
    const sub = h('span', { class: 'nj-read-sub' });
    const fill = h('span', { class: 'nj-read-fill' });
    const el = h('div', { class: `nj-read nj-read-${key}` },
      h('span', { class: 'nj-read-k' }, label), val, sub,
      h('span', { class: 'nj-read-bar', 'aria-hidden': 'true' }, fill));
    return { el, val, sub, fill };
  };
  const rYear = read('year', '연도');
  const rTons = read('tons', '쌓인 쓰레기');
  const rHgt = read('hgt', '쓰레기 산 높이');
  const rVis = read('vis', '한 해 찾는 사람');
  rYear.el.querySelector('.nj-read-bar').remove();
  const ifBadge = h('span', { class: 'nj-if', hidden: true });
  const unitLine = h('p', { class: 'nj-unit' }, ifBadge, h('span', { class: 'nj-unit-t' }, '막대: 쌓인 쓰레기는 9,200만 톤, 높이는 95m를 끝으로 봤어요'));
  const canvasBox = h('div', { class: 'nj-canvas-box' });
  const hint = h('div', { class: 'nj-hint', 'aria-hidden': 'true' }, '끌어서 돌리기, 휠로 확대, 두 번 눌러 중심 바꾸기');
  const live = h('p', { class: 'dc-sr-only', 'aria-live': 'polite' });
  stage.append(h('div', { class: 'nj-head' }, h('div', { class: 'nj-reads' }, rYear.el, rTons.el, rHgt.el, rVis.el), unitLine), canvasBox, live);
  canvasBox.append(hint);

  // ---------- 조작 패널 ----------
  addBlock(panel, h('div', { class: 'nj-q' },
    h('span', { class: 'dc-badge-key' }, '생각 열기'),
    h('p', { class: 'nj-q-text' }, '쓰레기를 묻던 꽃섬은 어떻게 공원이 됐을까요?'),
    h('p', { class: 'nj-q-sub' }, '연도를 움직이거나 재생해서 난지도가 바뀌는 모습을 보세요.')));

  const yearOut = h('output', { class: 'ds-out' });
  const yearRange = h('input', {
    class: 'ds-range', type: 'range', min: String(YEAR_START), max: String(YEAR_NOW), step: '0.25', value: String(YEAR_START), 'aria-label': '연도',
    on: { input: () => { stop(); setYear(Number(yearRange.value)); } },
  });
  const tick = (y, text) => h('span', { class: 'nj-tick', style: { left: `${((y - YEAR_START) / (YEAR_NOW - YEAR_START)) * 100}%` } }, text);
  const playBtn = h('button', { type: 'button', class: 'ds-btn ds-primary', on: { click: togglePlay } });
  const resetBtn = h('button', { type: 'button', class: 'ds-btn', on: { click: () => { stop(); setYear(YEAR_START); } } }, icon('reset'), '처음으로');
  addBlock(panel, h('div', { class: 'ds-ctl' },
    h('label', { class: 'ds-label' }, '연도', yearOut), yearRange,
    h('div', { class: 'nj-ticks', 'aria-hidden': 'true' }, tick(YEAR_START, '1978\n매립 시작'), tick(YEAR_STOP, '1993\n매립 중단'), tick(YEAR_NOW, '지금\n')),
    h('div', { class: 'ds-row nj-actions' }, playBtn, resetBtn)));

  const phKicker = h('span', { class: 'nj-kicker' });
  const phTitle = h('h2', { class: 'nj-card-title' });
  const phText = h('p', { class: 'nj-card-text' });
  addBlock(panel, h('section', { class: 'nj-card', 'aria-live': 'polite' }, phKicker, phTitle, phText));

  const trOut = h('output', { class: 'ds-out' });
  const trRange = h('input', {
    class: 'ds-range', type: 'range', min: String(TRUCK_MIN), max: String(TRUCK_MAX), step: String(TRUCK_STEP), value: String(TRUCKS_TB), 'aria-label': '하루 트럭 수',
    on: { input: () => { st.trucks = Number(trRange.value); update(true); } },
  });
  const trBack = h('button', { type: 'button', class: 'ds-btn nj-small-btn', hidden: true, on: { click: () => { st.trucks = TRUCKS_TB; update(true); } } }, icon('reset'), '교과서 값 3,000대로');
  const trNote = h('p', { class: 'nj-tr-note' });
  addBlock(panel, h('div', { class: 'ds-ctl' },
    h('label', { class: 'ds-label' }, '하루 트럭 수', trOut), trRange,
    h('div', { class: 'nj-range-ends', 'aria-hidden': 'true' }, h('span', {}, '1,000대'), h('span', { class: 'nj-tb-mark' }, '교과서 3,000대'), h('span', {}, '6,000대')),
    trNote, trBack));

  const em = (t) => h('span', { class: 'nj-em' }, t);
  const li = (...c) => h('li', { class: 'nj-li' }, ...c);
  addBlock(panel, h('div', { class: 'ds-note' }, em('생각해 보기'), h('ul', { class: 'nj-list' },
    li('서울시는 왜 쓰레기 산을 흙으로 덮어 생태 공원으로 만들었을까요?'),
    li('교과서는 도시 문제를 풀려면 "공원과 같은 녹지 공간을 늘리는 등 동식물의 생태 환경을 개선할 필요가 있다"고 해요. 난지도에서 이 노력을 찾아 말해 보세요.'),
    li('하루 트럭 수를 늘려 보세요. 산은 언제 가득 차나요? 쓰레기를 줄이려면 우리는 무엇을 할 수 있을까요?'))));
  addBlock(panel, h('div', { class: 'ds-note' }, em('그림 읽는 법'), h('ul', { class: 'nj-list' },
    li('오른쪽 회색 건물은 크기를 견주려고 세운 15층 아파트(약 45m)예요. 실제 그 자리에 있는 건물이 아니에요.'),
    li('점선은 쓰레기 산 꼭대기 높이예요. 아파트 지붕과 견줘 보세요.'),
    li('노란 상자가 쓰레기를 싣고 오는 트럭이에요. 하루 트럭 수를 늘리면 더 많이 다녀요.'))));
  addBlock(panel, h('div', { class: 'ds-note nj-small' }, em('모형과 단순화'), h('ul', { class: 'nj-list' },
    li('단순화한 모형이에요. 수치는 원리를 보여 주려고 정한 값이에요. 지형은 실제 고도 자료 없이 간추려 그렸어요.'),
    li('높이와 가로는 같은 비율(실제 크기 그대로)로 그렸어요. 트럭과 사람만 잘 보이게 크게 그렸어요.'),
    li('하루 3,000대, 1978~1993년이면 9,200만 톤, 95m가 되도록 트럭 한 대가 싣는 양과 산 모양을 맞췄어요. 3,000대가 아닌 값은 "만약에" 계산이에요.'),
    li('두 산은 같은 모양으로 쓰레기를 반씩 받고, 95m에 이르면 가득 찬다고 봤어요. 아래가 넓은 산이라 처음에는 천천히, 나중에는 빨리 높아져요.'),
    li('흙 덮기, 풀, 나무, 공원 이름이 나타나는 때는 그림 흐름을 위해 정한 것이에요. 교과서는 "1993년 쓰레기 매립이 중단된 후" 공원을 조성했다고만 써요.'),
    li('아파트 한 층 높이는 약 3m로 잡았어요.'))));
  addBlock(panel, h('div', { class: 'ds-note nj-small nj-src' }, em('자료 출처'), h('ul', { class: 'nj-list' },
    li('1978년 매립 시작, 하루 트럭 3,000대 분량, 95m 높이의 쓰레기 산 두 개, 9,200만 톤, 1993년 매립 중단, 5개 테마 공원, 매년 약 630만 명: 고등학교 통합사회 1 교과서 130쪽(『파이낸셜뉴스』, 2023. 2. 25.).'),
    li('공원 이름(평화의 공원, 난지천 공원, 난지 한강 공원, 노을 공원, 하늘 공원)과 노을 공원, 하늘 공원이 쓰레기 산을 흙으로 덮어 만든 공원이라는 설명: 교과서 130쪽.'))));

  // ---------- 장면 ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.classList.add('nj-canvas');
  renderer.domElement.setAttribute('role', 'img');
  canvasBox.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xe6edf2, 320, 720);
  const camera = new THREE.PerspectiveCamera(34, 1, 1, 1500);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = 1.42;
  controls.minDistance = 40;
  controls.maxDistance = 520;
  controls.target.set(84, 4, 0);
  // 두 번 누르면 그 자리가 회전 중심(난지도 섬과 둘레 안)
  attachPivot({
    controls, camera, scene,
    bounds: { min: [ISLAND.x0 - 12, 0, ISLAND.z0 - 30], max: [ISLAND.x1 + 50, 110, ISLAND.z1 + 30] },
    groundY: 0,
    onPivot: () => { live.textContent = '회전 중심을 옮겼어요'; },
  });

  scene.add(new THREE.HemisphereLight(0xffffff, 0xb7ae98, 1.55));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(-120, 160, 140);
  scene.add(sun);

  // 강과 바깥 땅
  const flatMat = (c) => new THREE.MeshLambertMaterial({ color: c });
  const river = new THREE.Mesh(new THREE.PlaneGeometry(1400, 260), flatMat(0x8db9d8));
  river.rotation.x = -Math.PI / 2; river.position.set(0, -0.35, 33 + 130);
  scene.add(river);
  const north = new THREE.Mesh(new THREE.PlaneGeometry(1400, 400), flatMat(0xd9d4c8));
  north.rotation.x = -Math.PI / 2; north.position.set(0, -0.2, -46 - 200);
  scene.add(north);
  const stream = new THREE.Mesh(new THREE.PlaneGeometry(1400, 8), flatMat(0x8db9d8));
  stream.rotation.x = -Math.PI / 2; stream.position.set(0, -0.3, -40);
  scene.add(stream);
  // 섬 바닥(색은 연도에 따라 바뀐다)
  const islandMat = flatMat(0xa9cf7e);
  const island = new THREE.Mesh(new THREE.BoxGeometry(ISLAND.x1 - ISLAND.x0, 1, ISLAND.z1 - ISLAND.z0), islandMat);
  island.position.set((ISLAND.x0 + ISLAND.x1) / 2, -0.5, (ISLAND.z0 + ISLAND.z1) / 2);
  scene.add(island);
  // 북쪽 시가지(낮은 상자들)와 들어오는 길
  {
    const R = rng(7);
    const blocks = [];
    for (let x = -260; x <= 300; x += 9) for (let z = -54; z >= -200; z -= 9) {
      if (Math.abs(x) < 6) continue;
      if (R() < 0.18) continue;
      blocks.push([x + (R() - 0.5) * 2, z + (R() - 0.5) * 2, 4 + R() * 3, 4 + R() * 3, 0.8 + R() * R() * 3.2]);
    }
    const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const mesh = new THREE.InstancedMesh(geo, flatMat(0xdcd6ca), blocks.length);
    const m4 = new THREE.Matrix4(); const col = new THREE.Color();
    blocks.forEach(([x, z, w, d, hh], i) => {
      m4.makeScale(w, hh, d); m4.setPosition(x, -0.2, z); mesh.setMatrixAt(i, m4);
      mesh.setColorAt(i, col.set(0xdcd6ca).multiplyScalar(0.9 + R() * 0.15));
    });
    scene.add(mesh);
    const road = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, 200), flatMat(0x8f8f8a));
    road.position.set(0, -0.05, -130);
    scene.add(road);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(4, 0.4, 14), flatMat(0x8f8f8a));
    bridge.position.set(0, 0, -38);
    scene.add(bridge);
    const lane = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, 4), flatMat(0x8f8f8a));
    lane.position.set(0, 0, -29);
    scene.add(lane);
  }

  // ---------- 쓰레기 산 두 개 (높이 격자) ----------
  const GX = 116, GZ = 54;   // 격자 크기(단위)
  const COL = {
    soil: new THREE.Color('#8f7452'), grass: new THREE.Color('#86b45c'), grassTop: new THREE.Color('#a6c76e'),
    trash: ['#8e8a82', '#786a57', '#5f5b53', '#6f7f8c', '#b9b3a3', '#9a8c6c', '#7d8a77'].map((c) => new THREE.Color(c)),
  };
  const moundObjs = MOUNDS.map((m, mi) => {
    const geo = new THREE.PlaneGeometry(GX, GZ, GX, GZ);
    geo.rotateX(-Math.PI / 2);
    geo.translate(m.cx, 0.04, m.cz);
    const n = geo.attributes.position.count;
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    const R = rng(100 + mi);
    const trashIdx = new Uint8Array(n), u1 = new Float32Array(n), u2 = new Float32Array(n);
    for (let i = 0; i < n; i++) { trashIdx[i] = Math.floor(R() * COL.trash.length); u1[i] = R(); u2[i] = R(); }
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    scene.add(mesh);
    return { m, geo, mesh, trashIdx, u1, u2 };
  });
  /** 산 표면 높이(단위): 덮기 전에는 쓰레기 울퉁불퉁 */
  let curHu = 0, curRough = 0;
  function surfaceY(x, z) {
    let y = 0;
    for (const m of MOUNDS) {
      const r = moundH(m, x, z, curHu);
      if (r.y > 0) y = Math.max(y, r.y + curRough * bump(x, z) * Math.min(1, r.y / 1.5));
    }
    return y;
  }
  const tmpC = new THREE.Color();
  function updateMounds(hu, tons, rs, islandCol) {
    curHu = hu;
    curRough = 0.35 * (1 - rs.soil) * Math.min(1, hu / 2);
    for (const o of moundObjs) {
      const pos = o.geo.attributes.position, colA = o.geo.attributes.color;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i);
        const r = moundH(o.m, x, z, hu);
        const inFoot = tons > 0 && r.d < RU;
        let y = r.y;
        if (inFoot) y = Math.max(0.06, y + curRough * bump(x, z) * Math.min(1, y / 1.5));
        pos.setY(i, y + 0.04);
        if (!inFoot) { tmpC.copy(islandCol); }
        else {
          tmpC.copy(COL.trash[o.trashIdx[i]]);
          const soilK = clamp((rs.soil - o.u1[i] * 0.6) / 0.4, 0, 1);
          tmpC.lerp(COL.soil, soilK);
          const top = hu > 0 && r.y >= hu - 0.01;
          const grassK = clamp((rs.grass - o.u2[i] * 0.5) / 0.5, 0, 1);
          tmpC.lerp(top ? COL.grassTop : COL.grass, grassK);
          tmpC.multiplyScalar(0.94 + 0.1 * o.u2[i]);
        }
        colA.setXYZ(i, tmpC.r, tmpC.g, tmpC.b);
      }
      pos.needsUpdate = true; colA.needsUpdate = true;
      o.geo.computeVertexNormals();
      o.geo.computeBoundingSphere();
    }
  }

  // ---------- 크기 견줌: 아파트와 꼭대기 높이 점선 ----------
  function aptTexture() {
    const cv = document.createElement('canvas');
    cv.width = 64; cv.height = 256;
    const c = cv.getContext('2d');
    c.fillStyle = '#e9e6df'; c.fillRect(0, 0, 64, 256);
    const fh = 256 / APT_FLOORS;
    for (let f = 0; f < APT_FLOORS; f++) {
      c.fillStyle = '#8ea2b4';
      for (let k = 0; k < 4; k++) c.fillRect(5 + k * 15, f * fh + fh * 0.28, 10, fh * 0.45);
      c.fillStyle = '#c8c3b8'; c.fillRect(0, f * fh, 64, 1.2);
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const aptTex = aptTexture();
  const aptSide = new THREE.MeshLambertMaterial({ map: aptTex });
  const aptPlain = flatMat(0xe1ddd5);
  const apt = new THREE.Mesh(new THREE.BoxGeometry(APT.w, APT.hgt, APT.d), [aptSide, aptSide, aptPlain, aptPlain, aptSide, aptSide]);
  apt.position.set(APT.x, APT.hgt / 2, APT.z);
  scene.add(apt);
  const dashes = new THREE.Group();
  {
    const mat = new THREE.MeshBasicMaterial({ color: 0x2a2f36 });
    const g = new THREE.BoxGeometry(2.2, 0.22, 0.22);
    for (let x = MOUNDS[1].cx + LU; x <= APT.x + 6; x += 3.6) { const d = new THREE.Mesh(g, mat); d.position.set(x, 0, APT.z); dashes.add(d); }
  }
  scene.add(dashes);
  // ---------- 꽃(꽃섬), 나무, 계단, 사람, 트럭 ----------
  const R = rng(42);
  const flowerSpots = [];
  for (let i = 0; i < 520; i++) {
    const x = lerp(ISLAND.x0 + 3, ISLAND.x1 - 3, R()), z = lerp(ISLAND.z0 + 2, ISLAND.z1 - 2, R());
    const onMound = MOUNDS.some((m) => moundH(m, x, z, 1).d < RU + 1);
    flowerSpots.push({ x, z, onMound, again: !onMound && R() < 0.6, c: R() });
  }
  const flowerColors = ['#f4f1e6', '#f3d35a', '#c9a7e3', '#f2b6c6'].map((c) => new THREE.Color(c));
  const flowers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.42, 0), new THREE.MeshLambertMaterial(), flowerSpots.length);
  flowerSpots.forEach((f, i) => flowers.setColorAt(i, flowerColors[Math.floor(f.c * flowerColors.length)]));
  scene.add(flowers);

  const treeSpots = [];
  for (const m of MOUNDS) for (let i = 0; i < 170; i++) {
    const x = m.cx + (R() - 0.5) * 2 * (LU + RU - 2), z = m.cz + (R() - 0.5) * 2 * (RU - 2);
    if (moundH(m, x, z, 1).d < RU - 2.5) treeSpots.push({ x, z, u: R(), s: 0.7 + R() * 0.6 });
  }
  const flatPark = (x0, x1, z0, z1, n) => { for (let i = 0; i < n; i++) treeSpots.push({ x: lerp(x0, x1, R()), z: lerp(z0, z1, R()), u: R(), s: 0.7 + R() * 0.6 }); };
  flatPark(-120, 145, -32, -27, 90);    // 난지천 공원 쪽
  flatPark(132, 150, 12, 28, 40);       // 평화의 공원 쪽
  flatPark(118, 150, -32, -14, 30);     // 난지천 공원 동쪽
  flatPark(-120, 145, 27, 31, 50);      // 난지 한강 공원 쪽
  const treeGeo = new THREE.ConeGeometry(0.9, 2.2, 6).translate(0, 1.5, 0);
  const trunkGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.6, 5).translate(0, 0.3, 0);
  const trees = new THREE.InstancedMesh(treeGeo, flatMat(0x4f8a46), treeSpots.length);
  const trunks = new THREE.InstancedMesh(trunkGeo, flatMat(0x7a5b3c), treeSpots.length);
  treeSpots.forEach((t, i) => trees.setColorAt(i, new THREE.Color(0x4f8a46).multiplyScalar(0.85 + t.u * 0.3)));
  scene.add(trees, trunks);

  // 계단(교과서 사진 속 공원 계단): 동쪽 산 남쪽 비탈, 서쪽 산 남쪽 비탈
  const stairX = [MOUNDS[1].cx - 8, MOUNDS[0].cx + 10];
  const stairMat = flatMat(0xd8c7a3);
  const stairs = stairX.map((sx) => {
    const g = new THREE.Group();
    for (let k = 0; k < 40; k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.45), stairMat); g.add(s); }
    scene.add(g);
    return { sx, g };
  });
  function placeStairs(show) {
    for (const s of stairs) {
      s.g.visible = show;
      if (!show) continue;
      s.g.children.forEach((b, k) => {
        const z = MOUNDS[0].cz + RU - 0.3 - (k / 39) * (RU - (RU - SL * curHu) + 0.4);
        b.position.set(s.sx, surfaceY(s.sx, z) + 0.08, z);
      });
    }
  }

  const PEOPLE = 70;
  const people = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.28, 0.5, 2, 6).translate(0, 0.55, 0), new THREE.MeshLambertMaterial(), PEOPLE);
  const pplColors = ['#3d5a80', '#e0a458', '#5c946e', '#f4f1e6', '#7d5ba6', '#2f3640'].map((c) => new THREE.Color(c));
  const pplData = [];
  for (let i = 0; i < PEOPLE; i++) {
    people.setColorAt(i, pplColors[i % pplColors.length]);
    const kind = i < 34 ? 'stair' : 'river';
    pplData.push({ kind, si: i % 2, ph: R(), sp: 0.015 + R() * 0.02, off: (R() - 0.5) * 1.4 });
  }
  scene.add(people);

  const TRUCKS_MAX = 40;
  const truckGeo = new THREE.BoxGeometry(2.6, 1.3, 1.3).translate(0, 0.65, 0);
  const truckMesh = new THREE.InstancedMesh(truckGeo, flatMat(0xe2b23c), TRUCKS_MAX);
  scene.add(truckMesh);
  // 길: 다리 → 두 산 사이 → 각 산 꼭대기
  const paths = MOUNDS.map((m) => {
    const sgn = Math.sign(m.cx);
    return [[0, -70], [0, -30], [sgn * 8, -26], [sgn * 18, -18], [m.cx - sgn * 18, -6], [m.cx, m.cz]];
  });
  const pathLen = paths.map((p) => { let L = 0; for (let k = 1; k < p.length; k++) L += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]); return L; });
  function pointOn(pi, u, out) {
    const p = paths[pi];
    let want = u * pathLen[pi];
    for (let k = 1; k < p.length; k++) {
      const seg = Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]);
      if (want <= seg) {
        const t = want / seg;
        out.x = lerp(p[k - 1][0], p[k][0], t); out.z = lerp(p[k - 1][1], p[k][1], t);
        out.ang = Math.atan2(-(p[k][1] - p[k - 1][1]), p[k][0] - p[k - 1][0]);
        return out;
      }
      want -= seg;
    }
    out.x = p[p.length - 1][0]; out.z = p[p.length - 1][1]; out.ang = 0;
    return out;
  }

  // ---------- 화면 이름표 ----------
  const tags = [];
  const addTag = (cls, getPos, getText, anchor = 'top', prio = 0) => {
    const el = h('div', { class: `nj-tag ${cls}` });
    canvasBox.append(el);
    tags.push({ el, getPos, getText, anchor, prio, last: null });
  };
  const topY = () => curHu + 0.8;
  addTag('', () => new THREE.Vector3(MOUNDS[0].cx + 18, topY(), MOUNDS[0].cz), () => (parkShown(st.year, 1) ? '노을 공원' : curHu > 0.5 ? '쓰레기 산' : null), 'top', 1);
  addTag('', () => new THREE.Vector3(MOUNDS[1].cx, topY(), MOUNDS[1].cz), () => (parkShown(st.year, 0) ? '하늘 공원' : curHu > 0.5 ? '쓰레기 산' : null), 'top', 1);
  addTag('nj-tag-soft', () => new THREE.Vector3(10, 0.5, 30), () => (parkShown(st.year, 2) ? '난지 한강 공원' : null));
  addTag('nj-tag-soft', () => new THREE.Vector3(134, 0.5, -24), () => (parkShown(st.year, 3) ? '난지천 공원' : null));
  addTag('nj-tag-soft', () => new THREE.Vector3(142, 0.5, 22), () => (parkShown(st.year, 4) ? '평화의 공원' : null));
  addTag('nj-tag-place', () => new THREE.Vector3(-20, 0.3, 60), () => '한강');
  addTag('nj-tag-place', () => new THREE.Vector3(-30, 0.5, -14), () => (curHu < 0.5 && st.year < YEAR_STOP ? '난지도 (꽃섬)' : null));
  addTag('nj-tag-place', () => new THREE.Vector3(30, 3, -75), () => '서울 시가지');
  addTag('nj-tag-hgt', () => new THREE.Vector3(APT.x + 6.5, curHu, APT.z), () => (curHu > 0.3 ? `${Math.round(curHu * U)}m` : null), 'right', 3);
  addTag('nj-tag-apt', () => new THREE.Vector3(APT.x, 0, APT.z + APT.d / 2), () => '아파트 15층, 약 45m', 'below', 2);
  const proj = new THREE.Vector3();
  // 산에 가린 이름표는 숨긴다(카메라에서 이름표 자리까지 산 표면에 부딪히는지)
  const ray = new THREE.Raycaster(), rayDir = new THREE.Vector3();
  let occTick = 0;
  function checkOcclusion() {
    const meshes = moundObjs.map((o) => o.mesh);
    for (const tg of tags) {
      const p = tg.getPos();
      rayDir.copy(p).sub(camera.position);
      const dist = rayDir.length();
      ray.set(camera.position, rayDir.normalize());
      ray.far = dist - 1.5;
      tg.hidden = ray.intersectObjects(meshes, false).length > 0;
    }
  }
  const boxes = [];
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  function placeTags() {
    if (occTick++ % 12 === 0) checkOcclusion();
    const w = canvasBox.clientWidth, hh = canvasBox.clientHeight;
    // 겹침 피하기: 높이, 아파트 이름표를 먼저 놓고, 나머지는 비켜 놓는다. 오른쪽 아래 안내 글도 피한다
    boxes.length = 0;
    if (hint.offsetWidth) boxes.push({ x: hint.offsetLeft - 4, y: hint.offsetTop - 4, w: hint.offsetWidth + 8, h: hint.offsetHeight + 8 });
    for (const tg of [...tags].sort((a, b) => (b.prio || 0) - (a.prio || 0))) {
      const text = tg.getText();
      if (text !== tg.last) { tg.el.textContent = text || ''; tg.last = text; }
      proj.copy(tg.getPos()).project(camera);
      const vis = !!text && !tg.hidden && proj.z < 1 && Math.abs(proj.x) < 1.2 && Math.abs(proj.y) < 1.1;
      tg.el.style.opacity = vis ? '1' : '0';
      if (!vis) continue;
      const px = (proj.x * 0.5 + 0.5) * w, py = (-proj.y * 0.5 + 0.5) * hh;
      // 무대 밖으로 나가지 않게 왼쪽 위 모서리를 잡는다
      const ew = tg.el.offsetWidth, eh = tg.el.offsetHeight;
      let lx = tg.anchor === 'right' ? px + 4 : px - ew / 2;
      let ty = tg.anchor === 'right' ? py - eh / 2 : tg.anchor === 'below' ? py + 6 : py - eh;
      if (tg.anchor === 'right' && lx + ew > w - 6) lx = px - 4 - ew;
      lx = clamp(lx, 6, Math.max(6, w - ew - 6)); ty = clamp(ty, 6, Math.max(6, hh - eh - 6));
      const step = eh + 4;
      for (const dy of [0, -step, step, -2 * step, 2 * step]) {
        const b = { x: lx, y: clamp(ty + dy, 6, Math.max(6, hh - eh - 6)), w: ew, h: eh };
        if (!boxes.some((o) => hit(o, b))) { ty = b.y; break; }
      }
      boxes.push({ x: lx, y: ty, w: ew, h: eh });
      tg.el.style.transform = `translate(${lx.toFixed(1)}px, ${ty.toFixed(1)}px)`;
    }
  }

  // ---------- 카메라 맞춤 ----------
  let placed = false;
  function resize() {
    const w = canvasBox.clientWidth, hh = canvasBox.clientHeight;
    if (!w || !hh) return;
    renderer.setSize(w, hh, false);
    renderer.domElement.style.width = `${w}px`; renderer.domElement.style.height = `${hh}px`;
    camera.aspect = w / hh;
    if (!placed) {
      // 동남쪽 한강 위에서 낮게 본다. 무대가 좁을수록 멀리서
      const dist = camera.aspect >= 1.7 ? 120 : camera.aspect >= 1.35 ? 140 : 176;
      const dir = new THREE.Vector3(0.6, 0.25, 0.76).normalize();
      camera.position.copy(controls.target).addScaledVector(dir, dist);
      placed = true;
    }
    camera.updateProjectionMatrix();
  }

  // ---------- 갱신 ----------
  const islandFlower = new THREE.Color('#a9cf7e'), islandDust = new THREE.Color('#b9b09a'), islandPark = new THREE.Color('#9cc86c');
  const islandCol = new THREE.Color();
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion(), yAxis = new THREE.Vector3(0, 1, 0), scl = new THREE.Vector3(), pos3 = new THREE.Vector3();
  let lastKey = '';
  function update(force) {
    const y = st.year, T = st.trucks;
    const tons = cumulative(y, T);
    const hm = heightFromTons(tons);
    const hu = hm / U;
    const rs = restore(y);
    const ph = phase(y, T);
    const key = `${y.toFixed(3)}|${T}`;
    if (key !== lastKey || force) {
      lastKey = key;
      // 섬 색: 꽃섬 → 먼지 낀 매립지 → 공원
      islandCol.copy(islandFlower).lerp(islandDust, clamp((y - YEAR_START) / 2.5, 0, 1)).lerp(islandPark, rs.grass);
      islandMat.color.copy(islandCol);
      updateMounds(hu, tons, rs, islandCol);
      // 꽃: 1978년 꽃섬, 공원이 되면 산 밖 평지에 다시
      const fade = 1 - clamp((y - YEAR_START) / 0.8, 0, 1);
      flowerSpots.forEach((f, i) => {
        const s = f.onMound ? fade : Math.max(fade, f.again ? rs.parks * 0.85 : 0);
        m4.makeScale(s, s, s); m4.setPosition(f.x, 0.15, f.z); flowers.setMatrixAt(i, m4);
      });
      flowers.instanceMatrix.needsUpdate = true;
      // 나무
      treeSpots.forEach((t, i) => {
        const g = clamp((rs.trees - t.u * 0.85) / 0.15, 0, 1) * t.s;
        const yy = surfaceY(t.x, t.z);
        m4.makeScale(g, g, g); m4.setPosition(t.x, yy, t.z);
        trees.setMatrixAt(i, m4); trunks.setMatrixAt(i, m4);
      });
      trees.instanceMatrix.needsUpdate = true; trunks.instanceMatrix.needsUpdate = true;
      placeStairs(rs.parks > 0.05);
      dashes.position.y = hu + 0.15;
      dashes.visible = hu > 0.3;
      refreshPanel(tons, hm, ph);
    }
  }

  // ---------- 수치와 글 ----------
  let lastLive = '';
  function refreshPanel(tons, hm, ph) {
    const y = st.year, T = st.trucks, yi = Math.floor(y + 1e-6);
    const fy = fullYear(T);
    const tb = isTextbook(T);
    const yearText = y >= YEAR_NOW ? '지금' : `${yi}년`;
    yearOut.textContent = y >= YEAR_NOW ? `${YEAR_NOW}년 (지금)` : `${yi}년`;
    yearRange.value = String(y);
    rYear.val.textContent = yearText;
    const PH_WORD = { flower: '꽃섬', dump: '쓰레기를 묻는 중', full: '가득 참', soil: '매립 중단, 흙 덮기', green: '풀과 나무가 자라요', park: '생태 공원' };
    rYear.sub.textContent = PH_WORD[ph];
    rTons.val.textContent = tonsWord(tons);
    rTons.fill.style.width = `${clamp(tons / TOTAL_TB, 0, 1) * 100}%`;
    rTons.sub.textContent = tons >= TOTAL_TB - 1 ? '가득 찼어요' : y >= YEAR_STOP ? '1993년에 멈췄어요' : `하루 트럭 ${fmtInt(T)}대 분량`;
    rHgt.val.textContent = `${Math.round(hm)}m`;
    rHgt.fill.style.width = `${clamp(hm / HEIGHT_TB, 0, 1) * 100}%`;
    rHgt.sub.textContent = hm < 1 ? '아직 평평해요' : `아파트 약 ${Math.round(floorsOf(hm))}층 높이`;
    const vis = visitors(y);
    rVis.val.textContent = vis ? `약 ${fmtInt(vis / 10000)}만 명` : ph === 'park' ? '공원이 열렸어요' : '공원 전';
    rVis.sub.textContent = vis ? `${VISITORS_YEAR}년 기사` : ph === 'park' ? `수치는 ${VISITORS_YEAR}년 기사부터` : '';
    rVis.fill.style.width = vis ? '100%' : '0%';
    rVis.el.classList.toggle('nj-dim', !vis);

    // 만약에 표시
    ifBadge.hidden = tb;
    if (!tb) ifBadge.textContent = fy ? `만약에: 하루 ${fmtInt(T)}대면 ${Math.floor(fy)}년에 가득 차요` : `만약에: 하루 ${fmtInt(T)}대라면`;
    trOut.textContent = tb ? '3,000대 (교과서)' : `${fmtInt(T)}대 (만약에)`;
    trRange.value = String(T);
    trBack.hidden = tb;
    const h93 = heightFromTons(cumulative(YEAR_STOP, T));
    trNote.textContent = tb
      ? '교과서: 하루 트럭 3,000대 분량의 쓰레기가 버려졌어요.'
      : fy ? `${Math.floor(fy)}년에 산이 95m까지 차서 더 묻을 곳이 없어요.` : `1993년 매립이 멈출 때 산 높이는 약 ${Math.round(h93)}m예요.`;

    // 단계 설명
    const CARD = {
      flower: ['1978년', '꽃섬 난지도', '한강 변에 위치한 난지도는 난초와 꽃이 많이 자라는 꽃섬이었어요. 1978년 서울시는 난지도에 쓰레기를 매립하기로 했어요.'],
      dump: ['1978~1993년', '쓰레기 매립', tb
        ? '하루 트럭 3,000대 분량의 서울 시민의 쓰레기가 버려졌어요. 쓰레기 산 두 개가 해마다 높아져요.'
        : `만약에 하루 트럭 ${fmtInt(T)}대 분량이 버려진다면 산은 ${T > TRUCKS_TB ? '더 빨리' : '더 천천히'} 높아져요.`],
      full: ['만약에', '산이 가득 찼어요', `하루 ${fmtInt(T)}대라면 ${fy ? Math.floor(fy) : ''}년에 산이 95m에 이르러 더 묻을 곳이 없어요. 쓰레기는 어디로 가야 할까요?`],
      soil: ['1993년 뒤', '매립 중단, 흙 덮기', tb
        ? '1993년 쓰레기 매립이 중단됐어요. 그동안 매립된 쓰레기는 9,200만 톤, 쓰레기 산은 95m 높이예요. 서울시는 두 산을 흙으로 덮어요.'
        : `1993년 쓰레기 매립이 중단됐어요. 만약에 계산으로는 ${tonsWord(cumulative(YEAR_STOP, T))}, 산 높이 약 ${Math.round(h93)}m에서 멈췄어요. 두 산을 흙으로 덮어요.`],
      green: ['1993년 뒤', '풀과 나무', '흙 위에 풀이 자라고 나무를 심어요. 서울시는 난지도와 주변 지역을 생태 공원으로 조성했어요.'],
      park: [y >= VISITORS_YEAR ? '지금' : '생태 공원', '월드컵 공원', y >= VISITORS_YEAR
        ? '평화의 공원, 난지천 공원, 난지 한강 공원, 노을 공원, 하늘 공원의 5개 테마 공원이에요. 매년 약 630만 명의 시민이 찾으며 ‘난지-꽃섬’의 이름을 되찾아 가고 있어요.'
        : '생태 공원인 월드컵 공원은 평화의 공원, 난지천 공원, 난지 한강 공원, 노을 공원, 하늘 공원의 5개 테마 공원으로 이루어져 있어요. 노을 공원과 하늘 공원은 쓰레기 산을 흙으로 덮어 만든 공원이에요.'],
    };
    const [k, t, x] = CARD[ph];
    if (phTitle.textContent !== t || phText.textContent !== x) { phKicker.textContent = k; phTitle.textContent = t; phText.textContent = x; }

    const msg = `${yearText}. ${PH_WORD[ph]}. 쌓인 쓰레기 ${tonsWord(tons)}, 쓰레기 산 높이 ${Math.round(hm)}m, 아파트 15층은 약 45m.${tb ? '' : ` 만약에 하루 트럭 ${fmtInt(T)}대.`}`;
    renderer.domElement.setAttribute('aria-label', `난지도 3D 장면. ${msg}`);
    if (!st.playing && msg !== lastLive) { live.textContent = msg; lastLive = msg; }
  }

  // ---------- 조작 ----------
  function setYear(y) { st.year = clamp(y, YEAR_START, YEAR_NOW); update(); }
  function syncPlay() {
    clear(playBtn);
    if (st.playing) playBtn.append(icon('pause'), '멈추기');
    else playBtn.append(icon('play'), st.year >= YEAR_NOW ? '처음부터 재생' : st.year > YEAR_START ? '이어서 재생' : '재생');
  }
  function stop() { if (st.playing) { st.playing = false; syncPlay(); update(true); } }
  function togglePlay() {
    if (!st.playing && st.year >= YEAR_NOW) setYear(YEAR_START);
    st.playing = !st.playing;
    syncPlay();
    if (!st.playing) update(true);
  }

  // ---------- 그리기 반복 ----------
  const clock = new THREE.Clock();
  const pt = { x: 0, z: 0, ang: 0 };
  function animateMovers(time) {
    const ph = phase(st.year, st.trucks);
    // 트럭: 매립 중에만, 하루 트럭 수에 비례
    const nT = ph === 'dump' ? Math.min(TRUCKS_MAX, Math.round((st.trucks / TRUCKS_TB) * 16)) : 0;
    for (let i = 0; i < TRUCKS_MAX; i++) {
      if (i >= nT) { m4.makeScale(0, 0, 0); truckMesh.setMatrixAt(i, m4); continue; }
      const pi = i % 2;
      const u = (time * 0.045 + i / nT) % 1;
      pointOn(pi, u, pt);
      const yy = Math.max(0, surfaceY(pt.x, pt.z));
      q.setFromAxisAngle(yAxis, pt.ang);
      m4.compose(pos3.set(pt.x, yy + 0.05, pt.z), q, scl.set(1, 1, 1));
      truckMesh.setMatrixAt(i, m4);
    }
    truckMesh.instanceMatrix.needsUpdate = true;
    // 사람: 공원이 된 뒤 계단과 강가를 걷는다
    const pk = restore(st.year).parks;
    for (let i = 0; i < PEOPLE; i++) {
      const d = pplData[i];
      if (pk < 0.6 || i >= Math.round(PEOPLE * pk)) { m4.makeScale(0, 0, 0); people.setMatrixAt(i, m4); continue; }
      const u = (d.ph + time * d.sp) % 1;
      let x, z;
      if (d.kind === 'stair') {
        const s = stairs[d.si];
        const zz = MOUNDS[0].cz + RU - 0.3 - (Math.abs(u * 2 - 1)) * (SL * curHu + 0.4);
        x = s.sx + d.off; z = zz;
      } else {
        x = lerp(-115, 140, u); z = 29.5 + d.off;
      }
      m4.makeTranslation(x, surfaceY(x, z) + 0.05, z);
      people.setMatrixAt(i, m4);
    }
    people.instanceMatrix.needsUpdate = true;
  }
  function frame() {
    if (!root.isConnected) return;
    const dt = Math.min(0.1, clock.getDelta());
    if (st.playing) {
      const next = st.year + dt * YEARS_PER_SEC;
      st.year = Math.min(YEAR_NOW, next);
      update();
      if (st.year >= YEAR_NOW) { st.playing = false; syncPlay(); update(true); }
    }
    controls.update();
    animateMovers(clock.elapsedTime);
    renderer.render(scene, camera);
    placeTags();
    requestAnimationFrame(frame);
  }

  if (typeof ResizeObserver === 'function') new ResizeObserver(resize).observe(canvasBox);
  root.addEventListener('dc:layout', resize);
  syncPlay();
  resize();
  update(true);
  frame();
}

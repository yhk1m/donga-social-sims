// © 2026 김용현
// 집 한 채를 집 값(model.js 의 house params)으로 짓는다. 다섯 모양은 교과서 54쪽 사진을 닮게:
//   wood  열대 고상 가옥: 나무 판자 벽, 높은 나무 기둥, 앞 툇마루와 난간, 계단, 골함석 급한 지붕
//   mud   사막의 흙집: 붉은 흙과 돌 벽, 평평한 지붕과 낮은 난간, 위에 한 층 더 올린 덩이, 작은 창
//   hanok 한옥: 돌 기단과 주춧돌, 나무 기둥, 흰 벽과 창호, 가운데 대청, 끝이 들린 기와지붕과 긴 처마, 굴뚝
//   log   통나무집: 쌓은 통나무 벽(모서리 엇갈림), 너와 지붕, 돌 굴뚝
//   tent  네네츠족의 춤: 가죽을 덮은 원뿔 텐트, 꼭대기로 삐져나온 장대
// 좌표: x = 집 앞면을 따라, y = 위, z = 앞(카메라 쪽). 땅 y = 0, 집 가운데가 원점.
import * as THREE from 'three';
import * as T from './textures.js';

const DEG = Math.PI / 180;

/** 재질 모음(한 번 만들어 계속 쓴다) */
export function createKit() {
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, ...o });
  return {
    log: std({ map: T.logTex() }),
    logEnd: std({ map: T.logEndTex() }),
    plank: std({ map: T.plankTex() }),
    metal: std({ map: T.metalTex(), roughness: 0.6, metalness: 0.25, side: THREE.DoubleSide }),
    shingle: std({ map: T.shingleTex(), side: THREE.DoubleSide }),
    tile: std({ map: T.tileTex(), side: THREE.DoubleSide }),
    plaster: std({ map: T.plasterTex() }),
    lattice: std({ map: T.latticeTex() }),
    mud: std({ map: T.mudTex() }),
    mudRoof: std({ map: T.mudTex(), color: 0xd8b8a0, side: THREE.DoubleSide }),
    hide: std({ map: T.hideTex(), side: THREE.DoubleSide }),
    stone: std({ map: T.stoneTex() }),
    maru: std({ map: T.maruTex() }),
    plain: std({ map: T.plainTex() }),
    plainRoof: std({ color: 0x9aa1ab, side: THREE.DoubleSide }),
    wood: std({ color: 0x6e4b2e }),
    woodLight: std({ color: 0x9a7149 }),
    woodGrey: std({ color: 0x7d6d5a }),
    dark: std({ color: 0x23272d, roughness: 0.5 }),
    glass: std({ color: 0x3b4d5e, roughness: 0.25, metalness: 0.1 }),
    ridge: std({ color: 0x4b4f55 }),
    mortar: std({ color: 0xe8e4da }),
    pole: std({ color: 0x5a4632 }),
    water: new THREE.MeshStandardMaterial({ color: 0x4f8fd6, roughness: 0.15, transparent: true, opacity: 0.75 }),
  };
}

// ---------- 작은 도우미 ----------
function scaleUV(g, sx, sy) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
}
/** 상자(가운데 좌표). 무늬가 늘어지지 않게 UV 를 실제 크기(m)에 맞춘다 */
function box(w, hgt, d, mat, x, y, z, tile = 1.6) {
  const g = new THREE.BoxGeometry(w, hgt, d);
  const uv = g.attributes.uv;
  const dims = [[d, hgt], [d, hgt], [w, d], [w, d], [w, hgt], [w, hgt]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    uv.setXY(i, (uv.getX(i) * dims[f][0]) / tile, (uv.getY(i) * dims[f][1]) / tile);
  }
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cyl(r, len, mat, seg = 10) {
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  scaleUV(g, 1, len / 1.6);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
/** 두 점을 잇는 기둥 */
function rod(a, b, r, mat) {
  const d = new THREE.Vector3().subVectors(b, a);
  const m = cyl(r, d.length(), mat, 6);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}

// ---------- 지붕 ----------
/**
 * 맞배지붕(용마루는 x 방향). hw, hd: 벽 윗면 절반 크기, zc: 지붕 가운데 z, yTop: 벽 위 높이.
 * pitch 0~1(0 평평, 1 = 42°), eaves 0~1(처마), curl 0~1(한옥처럼 처마 끝이 들림)
 */
function buildRoof(g, o) {
  const { hw, hd, zc = 0, yTop, pitch, eaves, curl = 0, mat, gableMat, parapet = false } = o;
  const e = 0.2 + eaves * (0.85 + 0.5 * curl);
  const info = { hw, hd, zc, yTop, e, flat: pitch < 0.04, a: pitch * 35 * DEG };
  if (info.flat) {
    const ee = parapet ? 0.06 : e;
    g.add(box(2 * (hw + ee), 0.22, 2 * (hd + ee), mat, 0, yTop + 0.11, zc));
    if (parapet) {
      const ph = 0.45, t = 0.22;
      g.add(box(2 * hw + 0.12, ph, t, mat, 0, yTop + 0.22 + ph / 2, zc + hd - t / 2 + 0.06));
      g.add(box(2 * hw + 0.12, ph, t, mat, 0, yTop + 0.22 + ph / 2, zc - hd + t / 2 - 0.06));
      g.add(box(t, ph, 2 * hd, mat, hw - t / 2 + 0.06, yTop + 0.22 + ph / 2, zc));
      g.add(box(t, ph, 2 * hd, mat, -hw + t / 2 - 0.06, yTop + 0.22 + ph / 2, zc));
    }
    info.yRidge = yTop + 0.22; info.yEave = yTop + 0.22;
    info.at = (x, z) => (Math.abs(x) <= hw + ee && Math.abs(z - zc) <= hd + ee ? yTop + 0.22 : null);
    return info;
  }
  // 두 마디 비탈: 용마루에서 벽까지는 a, 벽 밖 처마는 조금 눕게(한옥은 더 눕고 끝이 들린다)
  const tan = Math.tan(info.a);
  const tanE = Math.tan(info.a * (1 - 0.45 * curl));
  const rise = hd * tan;
  const span = hd + e;
  const uw = hd / span;
  const yAt = (u, v) => {
    const y = u <= uw ? yTop + rise * (1 - u / uw) : yTop - (u - uw) * span * tanE;
    return y + curl * 0.55 * Math.pow(Math.abs(v), 4) * Math.max(0, (u - uw * 0.5) / (1 - uw * 0.5));
  };
  const drop = rise + e * tanE;
  const NU = 10, NV = 24, X = hw + e;
  for (const sz of [-1, 1]) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
      const u = i / NU, v = -1 + (2 * j) / NV;
      const z = zc + sz * span * u, y = yAt(u, v);
      pos.push(v * X, y, z);
      uv.push((v * X) / 1.6, (u * Math.hypot(span, drop)) / 1.6);
    }
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
      const a = i * (NV + 1) + j, b = a + 1, c = a + NV + 1, d = c + 1;
      if (sz > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
  }
  // 박공 삼각형
  if (rise > 0.02) {
    for (const sx of [-1, 1]) {
      const sh = new THREE.Shape([new THREE.Vector2(-hd, 0), new THREE.Vector2(hd, 0), new THREE.Vector2(0, rise)]);
      const geo = new THREE.ShapeGeometry(sh);
      scaleUV(geo, 1 / 1.6, 1 / 1.6);
      const m = new THREE.Mesh(geo, gableMat);
      m.material.side = THREE.DoubleSide;
      m.rotation.y = Math.PI / 2;
      m.position.set(sx * (hw - 0.01), yTop, zc);
      m.castShadow = true;
      g.add(m);
    }
  }
  // 용마루
  g.add(box(2 * X + 0.1, 0.16 + 0.12 * curl, 0.24 + 0.1 * curl, curl > 0 ? o.ridgeMat : mat, 0, yTop + rise + 0.06, zc));
  if (curl > 0) g.add(box(2 * X + 0.1, 0.05, 0.36, o.mortarMat, 0, yTop + rise - 0.02, zc));
  info.yRidge = yTop + rise;
  info.yEave = yTop - e * tanE;
  info.at = (x, z) => {
    const dz = Math.abs(z - zc);
    if (Math.abs(x) > X || dz > span) return null;
    return yAt(dz / span, x / X);
  };
  return info;
}

// ---------- 창 ----------
/** 한 면(face)에 창을 낸다. face: { axis: 'z'|'x', sign, at, len, y0, y1 } */
function addWindows(g, kit, face, n, w, hgt, style, yMid) {
  if (n <= 0) return [];
  const centers = [];
  const step = face.len / n;
  for (let k = 0; k < n; k++) {
    const c = (face.off || 0) - face.len / 2 + step * (k + 0.5);
    const out = face.at + face.sign * 0.04;
    const put = (m, along, up, depthOff = 0) => {
      if (face.axis === 'z') m.position.set(c + along, yMid + up, out + face.sign * depthOff);
      else { m.position.set(out + face.sign * depthOff, yMid + up, c + along); m.rotation.y = Math.PI / 2; }
      g.add(m);
    };
    const paneMat = style === 'lattice' ? kit.lattice : style === 'hole' ? kit.dark : kit.glass;
    put(box(w, hgt, 0.06, paneMat, 0, 0, 0, 10), 0, 0);
    if (style !== 'hole') {
      const fm = style === 'lattice' ? kit.wood : style === 'cabin' ? kit.woodLight : kit.woodGrey;
      const t = 0.09;
      put(box(w + 2 * t, t, 0.1, fm, 0, 0, 0), 0, hgt / 2 + t / 2, 0.01);
      put(box(w + 2 * t, t, 0.1, fm, 0, 0, 0), 0, -hgt / 2 - t / 2, 0.01);
      put(box(t, hgt, 0.1, fm, 0, 0, 0), -w / 2 - t / 2, 0, 0.01);
      put(box(t, hgt, 0.1, fm, 0, 0, 0), w / 2 + t / 2, 0, 0.01);
      if (style === 'shutter') {   // 열대 집: 열어 젖힌 덧문
        for (const s of [-1, 1]) {
          const sh = box(w / 2, hgt, 0.05, kit.plank, 0, 0, 0);
          put(sh, s * (w * 0.75 + 0.1), 0, 0.05);
        }
      }
    } else {
      put(box(w + 0.18, 0.1, 0.12, kit.wood, 0, 0, 0), 0, hgt / 2 + 0.06, 0.02);   // 흙집 창 위 나무 인방
    }
    const p = new THREE.Vector3();
    if (face.axis === 'z') p.set(c, yMid, out); else p.set(out, yMid, c);
    centers.push(p);
  }
  return centers;
}

// ---------- 텐트(춤) ----------
function buildTent(g, kit) {
  const R = 2.9, H = 5.4;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(R, H, 28, 1, true), kit.hide);
  scaleUV(cone.geometry, 4, 2.4);
  cone.position.y = H / 2;
  cone.castShadow = true; cone.receiveShadow = true;
  g.add(cone);
  const apex = new THREE.Vector3(0, H - 0.05, 0);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + 0.2;
    const base = new THREE.Vector3(Math.cos(a) * (R - 0.05), 0, Math.sin(a) * (R - 0.05));
    const dir = new THREE.Vector3().subVectors(apex, base);
    const tip = apex.clone().addScaledVector(dir.normalize(), 1.1 + (k % 3) * 0.25);
    g.add(rod(base.clone().add(new THREE.Vector3(0, 0.02, 0)), tip, 0.045, kit.pole));
  }
  // 앞 출입구 덮개(조금 걷힌 모양)
  const door = new THREE.Shape([new THREE.Vector2(-0.55, 0), new THREE.Vector2(0.55, 0), new THREE.Vector2(0.05, 1.7)]);
  const dm = new THREE.Mesh(new THREE.ShapeGeometry(door), kit.dark);
  const a0 = Math.PI / 2;
  dm.position.set(Math.cos(a0) * (R - 0.02) * 0.985, 0.01, Math.sin(a0) * (R - 0.02) * 0.985);
  dm.rotation.x = -Math.atan2(R, H) * 0.98;
  g.add(dm);
  return {
    floorY: 0, top: H + 1,
    roof: { yRidge: H, yEave: 0, flat: false, hw: R, hd: R, e: 0, zc: 0, at: (x, z) => { const r = Math.hypot(x, z); return r <= R ? H * (1 - r / R) : null; } },
    anchors: {
      roof: new THREE.Vector3(-0.9, H + 0.9, 0.3),
      floor: new THREE.Vector3(-1.6, 0.4, R + 0.3),
      window: new THREE.Vector3(1.1, 2.4, R * 0.62),
      wall: new THREE.Vector3(R * 0.62, 1.6, R * 0.7),
    },
  };
}

// ---------- 집 ----------
/**
 * hp: model.js 의 집 값. 돌려줌: { group, floorY, top, roof(지붕 정보, at(x,z) = 지붕 높이), anchors(부분 이름표 자리), dispose() }
 */
export function buildHouse(hp, kit) {
  const g = new THREE.Group();
  let res;
  if (hp.type === 'tent') res = buildTent(g, kit);
  else res = buildBuilding(g, hp, kit);
  res.group = g;
  res.dispose = () => g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  return res;
}

function buildBuilding(g, hp, kit) {
  const type = hp.type;
  const DIM = { log: [7, 5.2, 2.5], wood: [7.2, 5, 2.4], hanok: [9.2, 4.8, 2.45], mud: [7.4, 5.6, 2.9], plain: [7, 5.2, 2.5] };
  const [W, D, WH] = DIM[type] || DIM.plain;
  const hw = W / 2, hd = D / 2;
  const wallMat = { log: kit.log, wood: kit.plank, hanok: kit.plaster, mud: kit.mud, plain: kit.plain }[type];
  const roofMat = { log: kit.shingle, wood: kit.metal, hanok: kit.tile, mud: kit.mudRoof, plain: kit.plainRoof }[type];

  // 바닥 높이
  let floorY = type === 'mud' ? 0 : 0.12;
  let plinthH = 0;
  if (hp.ondol) { plinthH = 0.55; floorY = plinthH + 0.38; }
  else if (type === 'hanok') { plinthH = 0.3; floorY = 0.55; }
  if (hp.lift > 0.02 && !hp.ondol) floorY = 0.3 + hp.lift * 1.75;
  const yTop = floorY + WH;

  // 기단(돌)과 굴뚝, 아궁이: 온돌일 때
  if (plinthH > 0) g.add(box(W + 1.4, plinthH, D + 1.4 + (hp.ondol && type !== 'hanok' ? 1.2 : 0), kit.stone, 0, plinthH / 2, hp.ondol && type !== 'hanok' ? 0.6 : 0));

  // 띄운 바닥: 나무 기둥과 바닥판
  const veranda = type === 'wood' && hp.lift > 0.25 ? 1.6 : 0;
  if (hp.lift > 0.02 && !hp.ondol) {
    const cols = [-hw, -hw / 3, hw / 3, hw], rows = [-hd, 0, hd];
    if (veranda) rows.push(hd + veranda);
    for (const x of cols) for (const z of rows) {
      const p = cyl(0.12, floorY, type === 'wood' ? kit.woodGrey : kit.wood, 8);
      p.position.set(x * 0.97, floorY / 2, z * 0.97);
      g.add(p);
    }
    g.add(box(W + 0.3, 0.16, D + 0.3 + veranda, type === 'wood' ? kit.plank : kit.wood, 0, floorY - 0.08, veranda / 2));
    if (veranda) {
      // 앞 툇마루 난간과 계단(사진처럼 오른쪽으로 내려가는 계단)
      const ry = floorY + 0.85, zf = hd + veranda;
      g.add(box(W * 0.62, 0.08, 0.08, kit.woodGrey, -W * 0.19, ry, zf));
      for (let k = 0; k <= 8; k++) g.add(box(0.06, 0.85, 0.06, kit.woodGrey, -hw + (k * W * 0.62) / 8, floorY + 0.42, zf));
      g.add(box(0.08, 0.08, veranda, kit.woodGrey, -hw, ry, hd + veranda / 2));
      const steps = Math.max(3, Math.round(floorY / 0.25));
      const sx0 = hw * 0.55;
      for (let k = 0; k < steps; k++) {
        const y = floorY - (k + 1) * (floorY / steps);
        g.add(box(1.1, 0.07, 0.36, kit.woodGrey, sx0, y + 0.035, zf + 0.25 + k * (2.2 / steps)));
      }
      g.add(rod(new THREE.Vector3(sx0 + 0.6, floorY + 0.8, zf), new THREE.Vector3(sx0 + 0.6, 0.8, zf + 2.4), 0.04, kit.woodGrey));
      // 지붕 받침 기둥
      for (const x of [-hw, 0, hw]) { const p = cyl(0.1, WH, kit.woodGrey, 8); p.position.set(x * 0.97, floorY + WH / 2, zf * 0.98); g.add(p); }
    }
  } else if (type !== 'mud' && !plinthH) {
    g.add(box(W + 0.2, 0.14, D + 0.2, kit.stone, 0, 0.07, 0));
  }

  // 벽
  const anchors = {};
  const yMidWin = floorY + WH * 0.52;
  let winStyle = { log: 'cabin', wood: 'shutter', hanok: 'lattice', mud: 'hole', plain: 'glass' }[type];
  if (type === 'wood' && hp.win < 0.7) winStyle = 'glass';
  const win = hp.win;
  const wW = 0.35 + 1.05 * win, wH = 0.32 + 0.95 * win;
  const nFront = win < 0.3 ? 2 : win < 0.7 ? 2 : 3;
  const nSide = win < 0.7 ? 1 : 2;

  if (type === 'log') {
    const r = 0.16, n = Math.floor((WH - r) / (2 * r * 0.92));
    const pitchY = (WH - r) / n;
    for (let i = 0; i < n; i++) {
      const y = floorY + pitchY * (i + 0.5);
      const off = i % 2 ? 0.0 : 0.18;
      for (const sz of [-1, 1]) {
        const m = cyl(r, W + 0.7 + off, kit.log, 12); m.rotation.z = Math.PI / 2; m.position.set(0, y, sz * hd); g.add(m);
      }
      for (const sx of [-1, 1]) {
        const m = cyl(r, D + 0.7 + (0.18 - off), kit.log, 12); m.rotation.x = Math.PI / 2; m.position.set(sx * hw, y + pitchY / 2 * 0.0, 0); g.add(m);
      }
    }
    g.add(box(W - 0.1, WH, D - 0.1, kit.log, 0, floorY + WH / 2, 0));
    // 돌 굴뚝(사진처럼 옆벽 바깥에 높이)
    const chH = yTop + 1.6 + hp.pitch * 2.2;
    g.add(box(1.0, chH, 0.9, kit.stone, hw + 0.55, chH / 2, -0.6));
  } else if (type === 'hanok') {
    // 나무 기둥(주춧돌 위), 흰 벽, 창호, 가운데 대청
    const bays = 4, bw = W / bays;
    const xs = Array.from({ length: bays + 1 }, (_, k) => -hw + k * bw);
    const colH = WH - 0.03;
    for (const z of [-hd, hd]) for (const x of xs) {
      g.add(box(0.42, 0.22, 0.42, kit.stone, x, floorY - 0.12, z));
      const c = cyl(0.13, colH, kit.wood, 10); c.position.set(x, floorY + colH / 2, z); g.add(c);
    }
    for (const sx of [-1, 1]) { const c = cyl(0.13, colH, kit.wood, 10); c.position.set(sx * hw, floorY + colH / 2, 0); g.add(c); g.add(box(0.42, 0.22, 0.42, kit.stone, sx * hw, floorY - 0.12, 0)); }
    // 마루(바닥판)
    g.add(box(W + 0.2, 0.14, D + 0.2, kit.maru, 0, floorY - 0.07, 0));
    // 뒤, 옆 흰 벽
    g.add(box(W - 0.05, WH, 0.16, kit.plaster, 0, floorY + WH / 2, -hd));
    for (const sx of [-1, 1]) g.add(box(0.16, WH, D, kit.plaster, sx * hw, floorY + WH / 2, 0));
    // 앞면: 가운데 두 칸은 대청(온돌을 골랐을 때 열린 마루), 양쪽 칸은 방(흰 벽 + 창호)
    const open = hp.ondol;
    for (let k = 0; k < bays; k++) {
      const cx = -hw + bw * (k + 0.5);
      const mid = k === 1 || k === 2;
      if (mid && open) {
        g.add(box(bw - 0.1, WH * 0.88, 0.1, kit.lattice, cx, floorY + WH * 0.44, -hd + 0.14, 1.2));   // 대청 뒤쪽 문
        continue;
      }
      g.add(box(bw - 0.26, WH, 0.16, kit.plaster, cx, floorY + WH / 2, hd));
    }
    // 창방(기둥 위 가로 나무)
    for (const z of [-hd, hd]) g.add(box(W + 0.1, 0.24, 0.22, kit.wood, 0, yTop - 0.2, z));
    for (const sx of [-1, 1]) g.add(box(0.22, 0.24, D + 0.1, kit.wood, sx * hw, yTop - 0.2, 0));
    // 창호: 방 칸마다 크기, 수는 win
    const doorH = Math.min(WH - 0.3, 0.5 + 1.5 * win);
    const roomBays = open ? [0, 3] : [0, 1, 2, 3];
    const per = win > 0.7 ? 2 : 1;
    const ww = Math.min(bw / per - 0.25, 0.35 + 0.75 * win);
    for (const k of roomBays) {
      const cx = -hw + bw * (k + 0.5);
      for (let q = 0; q < per; q++) {
        const x = cx - bw / 2 + (bw / per) * (q + 0.5);
        const y = floorY + (win > 0.7 ? 0.2 + doorH / 2 : WH * 0.55);
        g.add(box(ww, doorH, 0.06, kit.lattice, x, y, hd + 0.1, 10));
        g.add(box(ww + 0.12, 0.06, 0.08, kit.wood, x, y + doorH / 2 + 0.03, hd + 0.11));
        if (!anchors.window && k === 3) anchors.window = new THREE.Vector3(x, y + doorH / 2 + 0.2, hd + 0.4);
      }
    }
    addWindows(g, kit, { axis: 'x', sign: 1, at: hw + 0.08, len: D }, win > 0.7 ? 2 : 1, ww, Math.min(doorH, 1.3), 'lattice', floorY + WH * 0.55);
    if (!anchors.window) anchors.window = new THREE.Vector3(hw - bw / 2, floorY + WH * 0.55 + doorH / 2 + 0.2, hd + 0.4);
  } else if (type === 'mud') {
    g.add(box(W, WH, D, kit.mud, 0, floorY + WH / 2, 0, 2.2));
    if (hp.pitch < 0.04) {
      // 위에 한 층 더 올린 덩이(사진의 흙집처럼 층층이)
      const uw = W * 0.42, ud = D * 0.62, uh = 2.1;
      g.add(box(uw, uh, ud, kit.mud, -hw + uw / 2 + 0.2, yTop + 0.22 + uh / 2, -hd + ud / 2 + 0.15, 2.2));
      const ux = -hw + uw / 2 + 0.2, uz = -hd + ud / 2 + 0.15;
      const ug = new THREE.Group();
      buildRoof(ug, { hw: uw / 2, hd: ud / 2, zc: uz, yTop: yTop + 0.22 + uh, pitch: 0, eaves: 0, mat: kit.mudRoof, parapet: true });
      ug.position.x = ux;
      g.add(ug);
      addWindows(g, kit, { axis: 'z', sign: 1, at: uz + ud / 2, len: uw, off: ux }, 1, wW * 0.8, wH * 0.8, 'hole', yTop + 0.22 + uh * 0.55);
    }
    // 벽에서 삐져나온 나무 들보 끝
    for (let k = 0; k < 7; k++) { const b = cyl(0.06, 0.4, kit.wood, 6); b.rotation.x = Math.PI / 2; b.position.set(-hw + 0.5 + k * (W - 1) / 6, yTop - 0.15, hd + 0.15); g.add(b); }
  } else {
    // wood, plain: 판자벽 상자 + 모서리 기둥
    g.add(box(W, WH, D, wallMat, 0, floorY + WH / 2, 0, 1.6));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const c = cyl(0.1, WH, type === 'wood' ? kit.woodGrey : kit.wood, 8); c.position.set(sx * hw, floorY + WH / 2, sz * hd); g.add(c);
    }
  }

  // 앞, 옆 창 (한옥은 위에서 따로)
  if (type !== 'hanok') {
    const frontWin = addWindows(g, kit, { axis: 'z', sign: 1, at: hd + (type === 'log' ? 0.12 : 0), len: W * (type === 'log' ? 0.86 : 0.92) }, nFront, wW, wH, winStyle, yMidWin);
    const sideWin = addWindows(g, kit, { axis: 'x', sign: 1, at: hw + (type === 'log' ? 0.12 : 0), len: D * 0.8 }, nSide, wW, wH, winStyle, yMidWin);
    if (win > 0.7) addWindows(g, kit, { axis: 'x', sign: -1, at: -hw - (type === 'log' ? 0.12 : 0), len: D * 0.8 }, nSide, wW, wH, winStyle, yMidWin);
    anchors.window = veranda
      ? sideWin[sideWin.length - 1].clone().add(new THREE.Vector3(0.5, wH / 2 + 0.2, 0))
      : frontWin[frontWin.length - 1].clone().add(new THREE.Vector3(0, wH / 2 + 0.25, 0.4));
    // 문(앞면 가운데 아래, 창과 겹치지 않게 창 사이)
    if (type !== 'mud' || true) {
      const dx = nFront === 3 ? -W * 0.92 / 6 : 0;
      const dh = Math.min(WH - 0.25, 1.95);
      const doorMat = type === 'mud' ? kit.wood : type === 'wood' ? kit.plank : type === 'log' ? kit.woodLight : kit.wood;
      const door = box(0.95, dh, 0.08, doorMat, dx, floorY + dh / 2, hd + (type === 'log' ? 0.13 : 0.05));
      // 창과 겹치면 문을 빼고 창만 둔다
      if (!(nFront === 2 && wW > 1.6)) g.add(door);
    }
  }

  // 대청마루(앞 마루)와 굴뚝: 온돌을 고르면 어느 재료든
  if (hp.ondol) {
    if (type !== 'hanok') g.add(box(W * 0.6, 0.16, 1.3, kit.maru, 0, floorY - 0.06, hd + 0.75));
    const chx = -hw - 1.1, chz = -hd + 0.3;
    g.add(box(0.55, floorY + 1.3, 0.55, kit.stone, chx, (floorY + 1.3) / 2, chz));
    g.add(box(0.7, 0.45, 0.05, kit.dark, -hw - 0.72, plinthH * 0.5 + 0.05, 0.6));   // 아궁이
  }

  // 지붕
  const zc = veranda / 2;
  const roofHd = hd + veranda / 2;
  const roof = buildRoof(g, {
    hw, hd: roofHd, zc, yTop, pitch: hp.pitch, eaves: hp.eaves, curl: type === 'hanok' ? 1 : 0,
    mat: roofMat, gableMat: type === 'hanok' ? kit.plaster : wallMat, parapet: type === 'mud',
    ridgeMat: kit.ridge, mortarMat: kit.mortar,
  });
  // 한옥 처마 밑 서까래 끝
  if (type === 'hanok' && !roof.flat) {
    const n = 26, X = hw + roof.e * 0.85;
    for (const sz of [-1, 1]) for (let k = 0; k < n; k++) {
      const x = -X + (2 * X * (k + 0.5)) / n;
      const z = zc + sz * (roofHd + roof.e * 0.8);
      const y = roof.at(x, z);
      if (y == null) continue;
      const b = cyl(0.06, 0.18, kit.wood, 6); b.rotation.x = Math.PI / 2; b.position.set(x, y - 0.12, z); g.add(b);
    }
  }

  const top = Math.max(roof.yRidge, type === 'mud' && hp.pitch < 0.04 ? yTop + 2.8 : 0, type === 'log' ? yTop + 1.6 + hp.pitch * 2.2 : 0);
  anchors.roof = new THREE.Vector3(-hw * 0.45, roof.yRidge + 0.75, zc + (roof.flat ? 0 : 0.4));
  anchors.floor = new THREE.Vector3(-hw * 0.72, Math.max(0.35, floorY * 0.5), hd + (veranda || 0.2) + 0.5);
  anchors.wall = new THREE.Vector3(hw + 0.25, floorY + WH * 0.32, hd * 0.25);
  return { floorY, top, roof, anchors, W, D, yTop };
}

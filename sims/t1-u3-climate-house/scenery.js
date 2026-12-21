// © 2026 김용현
// 둘레 풍경(눈밭, 침엽수림, 우림, 사계절 들, 모래)과 날씨 알갱이(비, 눈, 모래바람, 땅의 열기)
// 집 둘레 반지름 9m 안은 평평하게 두고 바깥만 높낮이를 준다. 난수는 씨앗 고정.
import * as THREE from 'three';

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const SCENES = {
  snow: { sky: 0xa9c4de, fog: [90, 230], ground: [0xf2f5f9, 0xd3dde8], sun: 1.6, sunColor: 0xfff4e6, hemi: [0xe8f0ff, 0x9aa6b4, 1.25] },
  taiga: { sky: 0xb9d3e6, fog: [55, 160], ground: [0x55703f, 0x3e5a30], sun: 2.2, sunColor: 0xfff1dc, hemi: [0xd8e8ff, 0x4b5a3a, 1.05] },
  rainforest: { sky: 0xb7cbd6, fog: [45, 140], ground: [0x5f8f3c, 0x3f6f2a], sun: 2.3, sunColor: 0xfff0d0, hemi: [0xe4f0ff, 0x4b6b2f, 1.1] },
  field: { sky: 0xbcd7ee, fog: [60, 170], ground: [0x86a85a, 0x6c9147], sun: 2.4, sunColor: 0xfff2dc, hemi: [0xdfeaff, 0x7e8a60, 1.35] },
  desert: { sky: 0xd9e4ee, fog: [60, 180], ground: [0xe2c08a, 0xc99f66], sun: 3.0, sunColor: 0xfff0d6, hemi: [0xfff4e4, 0xb08a5a, 1.0] },
};

/** 땅 높이: 집 둘레는 평평, 바깥은 풍경마다 다른 기복 */
function heightFn(kind) {
  return (x, z) => {
    const r = Math.hypot(x, z);
    const k = smooth(9, 22, r);
    if (kind === 'desert') return k * (1.4 * Math.sin(x * 0.11 + Math.sin(z * 0.07) * 2) * Math.cos(z * 0.05) + 1.2 * Math.sin((x + z) * 0.06) + 1.4);
    if (kind === 'snow') return k * (0.8 * Math.sin(x * 0.07) * Math.cos(z * 0.09) + 0.6) + smooth(45, 75, r) * 10 * (0.6 + 0.4 * Math.sin(Math.atan2(z, x) * 3));
    if (kind === 'field') return k * (0.4 * Math.sin(x * 0.12) * Math.cos(z * 0.1)) + smooth(55, 95, r) * 9 * (0.55 + 0.45 * Math.sin(Math.atan2(z, x) * 2 + 1));
    return k * (0.45 * Math.sin(x * 0.15) * Math.cos(z * 0.13));
  };
}

export function createScenery(scene) {
  const root = new THREE.Group();
  scene.add(root);
  const groundGeo = new THREE.PlaneGeometry(220, 220, 110, 110);
  groundGeo.rotateX(-Math.PI / 2);
  groundGeo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(groundGeo.attributes.position.count * 3), 3));
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  ground.receiveShadow = true;
  root.add(ground);
  const props = {};
  let kind = null;
  let hAt = () => 0;

  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, ...o });
  const mats = {
    trunk: M(0x5b4128), conifer: M(0x2f5232), coniferDark: M(0x24432a), leaf: M(0x3f7a2e), leafDark: M(0x2e6124), palm: M(0x4f8a34),
    rock: M(0x9d8064), rockGrey: M(0x8a8f94), snowRock: M(0xeef2f6), hill: M(0x6f9150), reindeer: M(0x6b5644), antler: M(0xcab89c),
    water: M(0x6f93ad, { roughness: 0.3 }), grass: M(0x77a04c), autumn: M(0xc98a3a),
  };
  const sphere = new THREE.SphereGeometry(1, 12, 9), cone = new THREE.ConeGeometry(1, 1, 10), cylG = new THREE.CylinderGeometry(1, 1, 1, 7), dode = new THREE.DodecahedronGeometry(1);
  const mesh = (geo, mat, x, y, z, sx, sy = sx, sz = sx) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; };

  function ring(R, n, rMin, rMax, fn, avoid) {
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, r = rMin + Math.sqrt(R()) * (rMax - rMin);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (avoid && avoid(x, z)) continue;
      fn(x, z, R);
    }
  }
  // 카메라 쪽 앞(+z, +x)은 비워 집이 가리지 않게
  const front = (x, z) => z > 4 && z < 30 && Math.abs(x) < 26 && Math.hypot(x, z) < 30;

  function build(k) {
    const g = new THREE.Group();
    const R = rng({ snow: 1, taiga: 2, rainforest: 3, field: 4, desert: 5 }[k]);
    const h = heightFn(k);
    if (k === 'taiga' || k === 'snow') {
      const n = k === 'taiga' ? 120 : 10;
      ring(R, n, k === 'taiga' ? 11 : 30, k === 'taiga' ? 60 : 70, (x, z, R) => {
        const s = 0.8 + R() * 0.9, y = h(x, z);
        const mat = R() < 0.5 ? mats.conifer : mats.coniferDark;
        g.add(mesh(cylG, mats.trunk, x, y + 0.6 * s, z, 0.18 * s, 1.2 * s, 0.18 * s));
        for (let t = 0; t < 3; t++) g.add(mesh(cone, k === 'snow' && t === 2 ? mats.snowRock : mat, x, y + (1.6 + t * 1.5) * s, z, (1.9 - t * 0.5) * s, 2.6 * s, (1.9 - t * 0.5) * s));
      }, front);
    }
    if (k === 'snow') {
      // 순록 몇 마리(사진처럼 텐트 앞 눈밭에)
      const deer = (x, z, ry) => {
        const d = new THREE.Group();
        d.add(mesh(sphere, mats.reindeer, 0, 1.0, 0, 0.75, 0.38, 0.32));
        d.add(mesh(sphere, mats.reindeer, 0.72, 1.35, 0, 0.24, 0.2, 0.17));
        for (const [lx, lz] of [[0.45, 0.16], [0.45, -0.16], [-0.45, 0.16], [-0.45, -0.16]]) d.add(mesh(cylG, mats.reindeer, lx, 0.45, lz, 0.06, 0.9, 0.06));
        for (const s of [-1, 1]) { const a = mesh(cylG, mats.antler, 0.75, 1.75, s * 0.12, 0.03, 0.6, 0.03); a.rotation.z = -0.4; a.rotation.x = s * 0.4; d.add(a); }
        d.position.set(x, 0, z); d.rotation.y = ry; return d;
      };
      g.add(deer(-6.5, 5.5, 0.4), deer(5.8, 6.4, 2.6), deer(7.6, 3.2, 2.1), deer(-8.5, 2, -0.3));
      g.add(mesh(new THREE.BoxGeometry(1, 1, 1), mats.water, 0, 0.02, -34, 120, 0.05, 9));   // 텐트 뒤 호수
    }
    if (k === 'rainforest') {
      ring(R, 70, 11, 55, (x, z, R) => {
        const s = 0.9 + R() * 1.0, y = h(x, z);
        if (R() < 0.35) {   // 야자
          const H = 5 + R() * 3;
          g.add(mesh(cylG, mats.trunk, x, y + (H * s) / 2, z, 0.16 * s, H * s, 0.16 * s));
          for (let q = 0; q < 7; q++) {
            const a = (q / 7) * Math.PI * 2, leaf = mesh(sphere, mats.palm, x + Math.cos(a) * 1.2 * s, y + H * s - 0.2, z + Math.sin(a) * 1.2 * s, 1.5 * s, 0.12 * s, 0.4 * s);
            leaf.rotation.y = -a; leaf.rotation.z = -0.35; g.add(leaf);
          }
        } else {
          g.add(mesh(cylG, mats.trunk, x, y + 1.6 * s, z, 0.22 * s, 3.2 * s, 0.22 * s));
          for (let q = 0; q < 3; q++) g.add(mesh(sphere, q % 2 ? mats.leafDark : mats.leaf, x + (R() - 0.5) * 2 * s, y + (3.6 + R() * 1.5) * s, z + (R() - 0.5) * 2 * s, (1.6 + R()) * s, (1.3 + R() * 0.6) * s, (1.6 + R()) * s));
        }
      }, front);
      ring(R, 40, 9.5, 20, (x, z, R) => g.add(mesh(sphere, R() < 0.5 ? mats.leaf : mats.leafDark, x, 0.4, z, 0.9 + R(), 0.6 + R() * 0.4, 0.9 + R())), front);
    }
    if (k === 'field') {
      ring(R, 26, 13, 45, (x, z, R) => {
        const s = 0.9 + R() * 0.7, y = h(x, z);
        g.add(mesh(cylG, mats.trunk, x, y + 1.1 * s, z, 0.18 * s, 2.2 * s, 0.18 * s));
        g.add(mesh(sphere, R() < 0.2 ? mats.autumn : mats.leaf, x, y + 3 * s, z, 1.6 * s, 1.4 * s, 1.6 * s));
      }, front);
    }
    if (k === 'desert') {
      ring(R, 30, 10, 50, (x, z, R) => { const s = 0.3 + R() * 0.9; g.add(mesh(dode, R() < 0.6 ? mats.rock : mats.rockGrey, x, h(x, z) + s * 0.3, z, s, s * 0.7, s)); }, null);
    }
    return { g, h };
  }

  /** 풍경 바꾸기 */
  function set(k) {
    if (k === kind) return;
    kind = k;
    if (!props[k]) { props[k] = build(k); root.add(props[k].g); }
    for (const [kk, p] of Object.entries(props)) p.g.visible = kk === k;
    hAt = props[k].h;
    const pos = groundGeo.attributes.position, col = groundGeo.attributes.color;
    const [c1, c2] = SCENES[k].ground.map((c) => new THREE.Color(c));
    const R = rng(9), tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, hAt(x, z));
      tmp.copy(c1).lerp(c2, 0.5 + 0.5 * Math.sin(x * 0.3 + z * 0.17) * Math.cos(z * 0.21) * 0.8 + (R() - 0.5) * 0.25);
      col.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    pos.needsUpdate = true; col.needsUpdate = true;
    groundGeo.computeVertexNormals();
  }
  return { set, get kind() { return kind; }, heightAt: (x, z) => hAt(x, z) };
}

// ---------- 날씨 ----------
const BOX = 16, TOP = 16;
/**
 * 날씨 알갱이. update(dt, w, house) 에서 w = { rain, snow, sand, heat } (0~1),
 * house = { roofAt(x,z) | null, floorY, footprint: [hw, hd], eave: { y, hd, e, pitch, zc } }
 */
export function createWeather(scene) {
  const R = rng(77);
  const g = new THREE.Group();
  scene.add(g);

  // 비: 짧은 선
  const NR = 900;
  const rainPos = new Float32Array(NR * 6);
  const rain = Array.from({ length: NR }, () => ({ x: (R() * 2 - 1) * BOX, y: R() * TOP, z: (R() * 2 - 1) * BOX, v: 13 + R() * 4 }));
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainLines = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x3f74b8, transparent: true, opacity: 0.6 }));
  rainLines.frustumCulled = false;
  g.add(rainLines);

  // 처마에서 떨어지는 물줄기
  const ND = 260;
  const dripPos = new Float32Array(ND * 6);
  const drips = Array.from({ length: ND }, () => ({ x: 0, y: -10, z: 0, v: 0, live: false }));
  const dripGeo = new THREE.BufferGeometry();
  dripGeo.setAttribute('position', new THREE.BufferAttribute(dripPos, 3));
  const dripLines = new THREE.LineSegments(dripGeo, new THREE.LineBasicMaterial({ color: 0x2f63a8, transparent: true, opacity: 0.85 }));
  dripLines.frustumCulled = false;
  g.add(dripLines);

  // 동그란 알갱이(캔버스로 그린 원)
  const dotC = document.createElement('canvas');
  dotC.width = dotC.height = 32;
  const dx = dotC.getContext('2d');
  const grd = dx.createRadialGradient(16, 16, 2, 16, 16, 15);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.6, 'rgba(255,255,255,0.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  dx.fillStyle = grd; dx.beginPath(); dx.arc(16, 16, 15, 0, Math.PI * 2); dx.fill();
  const dot = new THREE.CanvasTexture(dotC);
  const pointsOf = (n, color, size, opacity) => {
    const pos = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, map: dot, alphaTest: 0.2, transparent: true, opacity, sizeAttenuation: true, depthWrite: false }));
    pts.frustumCulled = false;
    g.add(pts);
    return { pos, geo, pts };
  };
  const NS = 900, snowP = pointsOf(NS, 0xffffff, 0.2, 0.95);
  const snow = Array.from({ length: NS }, () => ({ x: (R() * 2 - 1) * BOX, y: R() * TOP, z: (R() * 2 - 1) * BOX, v: 0.9 + R() * 0.8, ph: R() * 6.28 }));
  const NA = 700, sandP = pointsOf(NA, 0xc9955a, 0.11, 0.8);
  const sand = Array.from({ length: NA }, () => ({ x: (R() * 2 - 1) * BOX, y: R() * 3.2, z: (R() * 2 - 1) * BOX, v: 7 + R() * 5, ph: R() * 6.28 }));
  const NH = 360, heatP = pointsOf(NH, 0xf08a3c, 0.14, 0.55);
  const heat = Array.from({ length: NH }, () => ({ x: (R() * 2 - 1) * 10, y: R() * 3, z: (R() * 2 - 1) * 10, v: 0.7 + R() * 0.6, ph: R() * 6.28 }));
  // 지붕에 고인 물(평평하거나 완만한 지붕에 큰비)
  const puddle = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x4f8fd6, roughness: 0.1, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
  puddle.rotation.x = -Math.PI / 2;
  puddle.visible = false;
  g.add(puddle);

  let time = 0;
  function update(dt, w, hs) {
    time += dt;
    const roofAt = hs?.roofAt || (() => null);
    // 비
    const nRain = Math.round(NR * w.rain);
    for (let i = 0; i < NR; i++) {
      const p = rain[i];
      if (i >= nRain) { rainPos.fill(0, i * 6, i * 6 + 6); continue; }
      p.y -= p.v * dt;
      p.x += 0.8 * dt;
      const ry = roofAt(p.x, p.z);
      if (p.y < 0 || (ry != null && p.y < ry)) {
        // 지붕에 닿은 빗물은 처마에서 떨어진다
        if (ry != null && hs.eave && hs.eave.pitch > 0.04 && R() < 0.5) spawnDrip(p.x, hs);
        p.y = TOP * (0.7 + R() * 0.3); p.x = (R() * 2 - 1) * BOX; p.z = (R() * 2 - 1) * BOX;
      }
      rainPos.set([p.x, p.y, p.z, p.x - 0.03, p.y + 0.55, p.z], i * 6);
    }
    rainGeo.attributes.position.needsUpdate = true;
    rainLines.visible = nRain > 0;
    for (let i = 0; i < ND; i++) {
      const d = drips[i];
      if (d.live) { d.v += 9.8 * dt; d.y -= d.v * dt; if (d.y < 0) d.live = false; }
      if (d.live) dripPos.set([d.x, d.y, d.z, d.x, d.y + 0.35, d.z], i * 6); else dripPos.fill(0, i * 6, i * 6 + 6);
    }
    dripGeo.attributes.position.needsUpdate = true;
    dripLines.visible = nRain > 0;
    // 눈
    const nSnow = Math.round(NS * w.snow);
    for (let i = 0; i < NS; i++) {
      const p = snow[i];
      if (i >= nSnow) { snowP.pos.set([0, -50, 0], i * 3); continue; }
      p.y -= p.v * dt; p.x += Math.sin(time + p.ph) * 0.4 * dt + 0.3 * dt;
      const ry = roofAt(p.x, p.z);
      if (p.y < 0 || (ry != null && p.y < ry)) { p.y = TOP; p.x = (R() * 2 - 1) * BOX; p.z = (R() * 2 - 1) * BOX; }
      snowP.pos.set([p.x, p.y, p.z], i * 3);
    }
    snowP.geo.attributes.position.needsUpdate = true;
    snowP.pts.visible = nSnow > 0;
    // 모래바람: 낮게 옆으로
    const nSand = Math.round(NA * w.sand);
    for (let i = 0; i < NA; i++) {
      const p = sand[i];
      if (i >= nSand) { sandP.pos.set([0, -50, 0], i * 3); continue; }
      p.x += p.v * dt; p.y += Math.sin(time * 3 + p.ph) * 0.6 * dt;
      if (p.x > BOX) { p.x = -BOX; p.y = R() * 3.2; p.z = (R() * 2 - 1) * BOX; }
      sandP.pos.set([p.x, Math.max(0.05, p.y), p.z], i * 3);
    }
    sandP.geo.attributes.position.needsUpdate = true;
    sandP.pts.visible = nSand > 0;
    // 땅의 열기: 땅에서 피어오른다(띄운 바닥이면 바닥 밑으로 빠져나감)
    const nHeat = Math.round(NH * w.heat);
    for (let i = 0; i < NH; i++) {
      const p = heat[i];
      if (i >= nHeat) { heatP.pos.set([0, -50, 0], i * 3); continue; }
      p.y += p.v * dt; p.x += Math.sin(time * 2 + p.ph) * 0.3 * dt;
      if (p.y > 3.2) { p.y = 0; p.x = (R() * 2 - 1) * 10; p.z = (R() * 2 - 1) * 10; }
      heatP.pos.set([p.x, p.y, p.z], i * 3);
    }
    heatP.geo.attributes.position.needsUpdate = true;
    heatP.pts.visible = nHeat > 0;
    // 지붕 물 고임
    const e = hs?.eave;
    if (e && e.pitch < 0.25 && w.rain > 0.4 && hs.type !== 'tent') {
      puddle.visible = true;
      puddle.scale.set(2 * e.hw * 0.9, 2 * e.hd * 0.9, 1);
      puddle.position.set(0, e.yRidge + 0.03 + (e.pitch > 0.04 ? 0.02 : 0), e.zc);
      puddle.material.opacity = 0.45 + 0.35 * Math.min(1, w.rain);
    } else puddle.visible = false;
  }
  function spawnDrip(x, hs) {
    const d = drips.find((q) => !q.live);
    if (!d) return;
    const e = hs.eave;
    const side = R() < 0.5 ? -1 : 1;
    d.x = Math.max(-e.hw - e.e, Math.min(e.hw + e.e, x));
    d.z = e.zc + side * (e.hd + e.e);
    d.y = e.yEave;
    d.v = 0; d.live = true;
  }
  function clear() { for (const d of drips) d.live = false; puddle.visible = false; }
  return { update, clear, group: g };
}

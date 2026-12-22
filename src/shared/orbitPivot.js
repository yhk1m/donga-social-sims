// © 2026 김용현
// src/shared/orbitPivot.js: 3D 무대를 두 번 누르면(마우스 더블클릭, 손가락 두 번 탭) 그 자리를 회전 중심으로 옮긴다.
//
//   const pivot = attachPivot({ controls, camera, scene });
//   pivot.reset();    // 옮기는 중이면 멈추고 표시를 지운다(자료의 「처음 보기」 버튼이 카메라를 되돌릴 때 함께 부른다)
//   pivot.dispose();  // 이벤트를 모두 뗀다
//
//   선택 사항
//   - targets: 고를 수 있는 물체 목록(배열이나 배열을 돌려주는 함수). 없으면 scene 안 전부.
//   - resolve(px, py, rect): 화면을 여러 칸으로 나눠 그리는 자료용. { ndc: [x, y], objects, scene, viewH } 나 null.
//   - bounds: 중심을 가둘 상자 { min: [x, y, z], max: [x, y, z] }(값을 null 로 두면 그 축은 제한 없음), 함수도 된다.
//   - groundY: 물체를 못 맞혔을 때 쓸 바닥 높이. 없으면 지금 중심 높이의 수평면.
//   - onStart(): 옮기기 시작할 때(자료의 카메라 애니메이션을 멈추는 데 쓴다).
//   - onPivot(point): 옮긴 뒤(aria-live 알림 등).
//   - reducedMotion: true 면 바로 옮긴다. 없으면 prefers-reduced-motion 을 따른다.
//
//   고르지 않는 물체: userData.noPivot 이 참인 물체와 그 자식, 보이지 않는 물체, 스프라이트, 점, 선,
//   거의 투명한 재질(불투명도 0.25 미만), 재질의 자르기 면(clippingPlanes) 바깥쪽에 있는 부분.
import * as THREE from 'three';
import {
  PIVOT_MS, MARK_MS, shiftPivot, clampToBounds, rayPlaneY, easeInOut, tweenStep, worldPerPixels, createTapTracker,
} from './orbitPivotCore.js';

export { shiftPivot, clampToBounds, rayPlaneY, easeInOut, tweenStep, worldPerPixels, createTapTracker };

const MIN_OPACITY = 0.25;
const MARK_PX = 13;   // 표시 고리 반지름(화면 픽셀)

const v3 = (v) => [v.x, v.y, v.z];

function cssColor(el, names, fallback) {
  const cs = getComputedStyle(el);
  const c = document.createElement('canvas').getContext('2d');
  for (const n of names) {
    const raw = cs.getPropertyValue(n).trim();
    if (!raw || !c) continue;
    c.fillStyle = '#000001';
    c.fillStyle = raw;   // 브라우저가 읽을 수 있는 색이면 #rrggbb 나 rgba() 로 바뀐다
    const out = c.fillStyle;
    if (out !== '#000001') return out;
  }
  return fallback;
}

function pickable(obj, marker) {
  if (obj.isSprite || obj.isPoints || obj.isLine) return false;
  for (let a = obj; a; a = a.parent) {
    if (a === marker || !a.visible || a.userData?.noPivot) return false;
  }
  const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
  return mats.some((m) => m && m.visible !== false && m.colorWrite !== false && !(m.transparent && m.opacity < MIN_OPACITY));
}

function insideClip(hit) {
  const mats = Array.isArray(hit.object.material) ? hit.object.material : [hit.object.material];
  const m = (hit.face && mats[hit.face.materialIndex]) || mats[0];
  const planes = m?.clippingPlanes;
  if (!planes || !planes.length) return true;
  return planes.every((p) => p.distanceToPoint(hit.point) >= -1e-6);
}

export function attachPivot({
  controls, camera, scene, targets, dom = controls.domElement, resolve, bounds, groundY,
  onStart, onPivot, onChange, reducedMotion,
}) {
  const ray = new THREE.Raycaster();
  const ndcV = new THREE.Vector2();
  let tween = null;          // { t0, delta, e, raf }
  let mark = null;           // { group, scene, t0, point, viewH, raf }
  let lastTouchPivot = -1e9;
  let lastPoint = null;      // 마지막으로 옮긴 중심(확인용)

  // ---------- 표시(고리와 점) ----------
  const markGroup = new THREE.Group();
  markGroup.userData.noPivot = true;
  markGroup.renderOrder = 999;
  const matOf = () => new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
  const haloMat = matOf(), ringMat = matOf(), dotMat = matOf();
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.62, 1.12, 48), haloMat);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.74, 1, 48), ringMat);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), dotMat);
  [halo, ring, dot].forEach((m, k) => { m.renderOrder = 999 + k; m.raycast = () => {}; markGroup.add(m); });

  const isReduced = () => (typeof reducedMotion === 'function' ? reducedMotion()
    : reducedMotion != null ? reducedMotion
      : typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

  function stopTween() {
    if (tween) { cancelAnimationFrame(tween.raf); tween = null; }
  }
  function hideMark() {
    if (!mark) return;
    cancelAnimationFrame(mark.raf);
    mark.scene.remove(markGroup);
    mark = null;
    onChange?.();
  }

  // ---------- 고르기 ----------
  function pick(clientX, clientY) {
    const rect = dom.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const px = clientX - rect.left, py = clientY - rect.top;
    const r = resolve
      ? resolve(px, py, rect)
      : { ndc: [(px / rect.width) * 2 - 1, -(py / rect.height) * 2 + 1], scene, viewH: rect.height };
    if (!r) return null;
    const list = r.objects ?? (typeof targets === 'function' ? targets() : targets) ?? r.scene?.children ?? [];
    camera.updateMatrixWorld();
    ndcV.set(r.ndc[0], r.ndc[1]);
    ray.setFromCamera(ndcV, camera);
    const hit = ray.intersectObjects(list, true).find((x) => pickable(x.object, markGroup) && insideClip(x));
    let p = hit ? v3(hit.point) : null;
    if (!p) p = rayPlaneY(v3(ray.ray.origin), v3(ray.ray.direction), groundY ?? controls.target.y);
    if (!p) return null;
    return { point: p, scene: r.scene ?? scene, viewH: r.viewH ?? rect.height, hit: !!hit };
  }

  // ---------- 옮기기 ----------
  function pivotTo(found) {
    stopTween();
    const b = typeof bounds === 'function' ? bounds() : bounds;
    const point = clampToBounds(found.point, b);
    lastPoint = point;
    const { delta } = shiftPivot(v3(controls.target), v3(camera.position), point);
    onStart?.();
    const apply = (d) => {
      controls.target.x += d[0]; controls.target.y += d[1]; controls.target.z += d[2];
      camera.position.x += d[0]; camera.position.y += d[1]; camera.position.z += d[2];
    };
    if (isReduced()) {
      apply(delta);
      controls.update();
      onChange?.();
    } else {
      tween = { t0: performance.now(), delta, e: 0, raf: 0 };
      const step = (now) => {
        if (!tween) return;
        const e = easeInOut((now - tween.t0) / PIVOT_MS);
        apply(tweenStep(tween.delta, tween.e, e));
        tween.e = e;
        onChange?.();
        if (e >= 1) tween = null; else tween.raf = requestAnimationFrame(step);
      };
      tween.raf = requestAnimationFrame(step);
    }
    showMark(point, found.scene, found.viewH);
    onPivot?.(point);
  }

  function showMark(point, sc, viewH) {
    hideMark();
    if (!sc) return;
    ringMat.color.set(cssColor(dom, ['--accent', '--ink'], '#1f7a55'));
    dotMat.color.copy(ringMat.color);
    haloMat.color.set(cssColor(dom, ['--surface'], '#ffffff'));
    sc.add(markGroup);
    mark = { scene: sc, t0: performance.now(), point: new THREE.Vector3(...point), viewH, raf: 0 };
    const reduced = isReduced();
    const step = (now) => {
      if (!mark) return;
      const t = (now - mark.t0) / MARK_MS;
      if (t >= 1) { hideMark(); return; }
      const fade = t < 0.65 ? 1 : 1 - (t - 0.65) / 0.35;
      const grow = reduced ? 1 : 0.7 + 0.3 * easeInOut(Math.min(1, t / 0.25));
      const s = worldPerPixels(camera.position.distanceTo(mark.point), camera.fov ?? 45, mark.viewH, MARK_PX) * grow;
      markGroup.position.copy(mark.point);
      markGroup.quaternion.copy(camera.quaternion);
      markGroup.scale.setScalar(s);
      haloMat.opacity = 0.85 * fade; ringMat.opacity = fade; dotMat.opacity = fade;
      onChange?.();
      mark.raf = requestAnimationFrame(step);
    };
    step(mark.t0);
  }

  // ---------- 이벤트 ----------
  function onDbl(e) {
    if (e.button !== 0) return;
    if (performance.now() - lastTouchPivot < 700) return;   // 손가락 두 번 탭 뒤 따라오는 dblclick 은 무시
    const f = pick(e.clientX, e.clientY);
    if (f) { e.preventDefault(); pivotTo(f); }
  }
  // 두 번 눌러 옆 글자가 선택되지 않게
  function onMouseDown(e) { if (e.detail > 1) e.preventDefault(); }
  const taps = createTapTracker();
  function isTouch(e) { return e.pointerType === 'touch' || e.pointerType === 'pen'; }
  function onPDown(e) { if (isTouch(e)) taps.down(e.pointerId, e.clientX, e.clientY, performance.now()); }
  function onPUp(e) {
    if (!isTouch(e)) return;
    if (taps.up(e.pointerId, e.clientX, e.clientY, performance.now()) !== 'double') return;
    const f = pick(e.clientX, e.clientY);
    if (f) { lastTouchPivot = performance.now(); pivotTo(f); }
  }
  function onPCancel(e) { if (isTouch(e)) taps.cancel(e.pointerId); }
  const onControlStart = () => stopTween();   // 옮기는 도중 끌기 시작하면 그 자리에서 멈춘다

  dom.addEventListener('dblclick', onDbl);
  dom.addEventListener('mousedown', onMouseDown);
  dom.addEventListener('pointerdown', onPDown);
  dom.addEventListener('pointerup', onPUp);
  dom.addEventListener('pointercancel', onPCancel);
  controls.addEventListener('start', onControlStart);

  const api = {
    reset() { stopTween(); hideMark(); },
    dispose() {
      api.reset();
      dom.removeEventListener('dblclick', onDbl);
      dom.removeEventListener('mousedown', onMouseDown);
      dom.removeEventListener('pointerdown', onPDown);
      dom.removeEventListener('pointerup', onPUp);
      dom.removeEventListener('pointercancel', onPCancel);
      controls.removeEventListener('start', onControlStart);
      for (const m of markGroup.children) { m.geometry.dispose(); m.material.dispose(); }
    },
    /** 확인용: 지금 중심, 카메라 위치, 거리, 옮기는 중인지 */
    state() {
      return { target: v3(controls.target), position: v3(camera.position), distance: camera.position.distanceTo(controls.target), moving: !!tween, marked: !!mark, lastPoint };
    },
    /** 확인용: 화면 좌표(clientX, clientY)를 두 번 누르면 고를 점(옮기지는 않음) */
    pickAt(x, y) { const f = pick(x, y); return f && { point: f.point, hit: f.hit }; },
  };
  // 헤드리스 확인용 손잡이(캔버스 요소에만 붙고 전역은 건드리지 않는다)
  dom.dsOrbitPivot = api;
  return api;
}

// © 2026 김용현
// src/shared/orbitPivotCore.js: 두 번 눌러 회전 중심 바꾸기의 순수 계산(three 없이 시험할 수 있게 따로 둔다)
//   점과 방향은 [x, y, z] 배열로 다룬다. three 쪽 연결은 orbitPivot.js.

export const DOUBLE_TAP_MS = 300;   // 두 번째 탭이 이 시간 안에 눌려야 두 번 탭
export const DOUBLE_TAP_PX = 20;    // 두 탭 사이 거리가 이 안이어야 두 번 탭
export const TAP_MOVE_PX = 10;      // 누른 채 이만큼 넘게 움직이면 탭이 아니라 끌기
export const TAP_HOLD_MS = 500;     // 이보다 오래 누르면 탭이 아님
export const PIVOT_MS = 300;        // 중심 옮기는 시간
export const MARK_MS = 1000;        // 표시가 보이는 시간

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** 새 중심(point)으로 옮길 때의 중심과 카메라 위치. 카메라는 같은 만큼 평행 이동한다(보는 방향, 거리 그대로). */
export function shiftPivot(target, position, point) {
  const delta = sub(point, target);
  return { target: [point[0], point[1], point[2]], position: add(position, delta), delta };
}

/**
 * 점을 상자 안에 가둔다. bounds = { min: [x, y, z], max: [x, y, z] }, 각 값은 null 이나 undefined 면 제한 없음.
 * bounds 가 없으면 그대로 돌려준다.
 */
export function clampToBounds(p, bounds) {
  const r = [p[0], p[1], p[2]];
  if (!bounds) return r;
  for (let i = 0; i < 3; i++) {
    const lo = bounds.min?.[i], hi = bounds.max?.[i];
    if (lo != null && r[i] < lo) r[i] = lo;
    if (hi != null && r[i] > hi) r[i] = hi;
  }
  return r;
}

/** 광선(origin, dir)이 높이 y 인 수평면과 앞쪽에서 만나는 점. 나란하거나 뒤쪽이면 null. */
export function rayPlaneY(origin, dir, y) {
  if (Math.abs(dir[1]) < 1e-9) return null;
  const t = (y - origin[1]) / dir[1];
  if (!(t > 0) || !Number.isFinite(t)) return null;
  return [origin[0] + dir[0] * t, y, origin[2] + dir[2] * t];
}

/** 0~1 을 부드럽게(앞뒤가 느린 곡선) */
export function easeInOut(t) {
  const u = Math.min(1, Math.max(0, t));
  return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
}

/**
 * 옮기는 도중 한 프레임에 더할 양. 진행도 e0 에서 e1 로 갈 때 delta 의 (e1 - e0) 만큼.
 * 덧셈으로 옮기므로 OrbitControls 의 관성(damping) 회전과 함께 써도 어긋나지 않는다.
 */
export function tweenStep(delta, e0, e1) {
  const k = e1 - e0;
  return [delta[0] * k, delta[1] * k, delta[2] * k];
}

/** 화면에서 점 크기를 일정하게: 거리 dist 에서 px 픽셀이 되는 월드 길이(원근 카메라, fov 는 도) */
export function worldPerPixels(dist, fovDeg, viewportH, px = 1) {
  return (2 * dist * Math.tan((fovDeg * Math.PI) / 360) / Math.max(1, viewportH)) * px;
}

/**
 * 두 번 탭 판정. down(id, x, y, t), up(id, x, y, t) 를 포인터 이벤트마다 부른다.
 * up 은 'double'(두 번 탭), 'single'(탭 하나), null(탭 아님: 끌기, 길게 누르기, 여러 손가락) 을 돌려준다.
 * 두 번째 탭의 누름이 첫 탭을 뗀 뒤 ms 안이고, 두 탭 자리가 px 안이면 두 번 탭.
 */
export function createTapTracker({ ms = DOUBLE_TAP_MS, px = DOUBLE_TAP_PX, movePx = TAP_MOVE_PX, holdMs = TAP_HOLD_MS } = {}) {
  const downs = new Map();
  let multi = false;   // 손가락 둘 이상이 한 번이라도 겹치면 모두 손을 뗄 때까지 탭 아님
  let last = null;     // 마지막 탭 { x, y, t(뗀 때) }
  return {
    down(id, x, y, t) {
      downs.set(id, { x, y, t });
      if (downs.size > 1) { multi = true; last = null; }
    },
    up(id, x, y, t) {
      const d = downs.get(id);
      downs.delete(id);
      if (!d) return null;
      if (multi) { if (!downs.size) multi = false; return null; }
      if (Math.hypot(x - d.x, y - d.y) > movePx || t - d.t > holdMs) { last = null; return null; }
      if (last && d.t - last.t <= ms && Math.hypot(x - last.x, y - last.y) <= px) { last = null; return 'double'; }
      last = { x, y, t };
      return 'single';
    },
    cancel(id) {
      downs.delete(id);
      if (!downs.size) multi = false;
      last = null;
    },
  };
}

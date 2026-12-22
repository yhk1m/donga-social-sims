// tests/shared/orbitPivot.test.mjs: 두 번 눌러 회전 중심 바꾸기의 순수 계산
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  shiftPivot, clampToBounds, rayPlaneY, easeInOut, tweenStep, worldPerPixels, createTapTracker,
  DOUBLE_TAP_MS, DOUBLE_TAP_PX, PIVOT_MS, MARK_MS,
} from '../../src/shared/orbitPivotCore.js';

const close = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const closeV = (a, b, eps = 1e-9) => a.every((v, i) => close(v, b[i], eps));
const len = (v) => Math.hypot(...v);
const sub = (a, b) => a.map((v, i) => v - b[i]);

test('정한 값: 두 번 탭 300ms, 20px, 옮기기 약 300ms, 표시 약 1초', () => {
  assert.equal(DOUBLE_TAP_MS, 300);
  assert.equal(DOUBLE_TAP_PX, 20);
  assert.equal(PIVOT_MS, 300);
  assert.equal(MARK_MS, 1000);
});

test('shiftPivot: 중심은 누른 곳, 카메라는 같은 만큼 평행 이동(방향과 거리 그대로)', () => {
  const target = [1, 2, 3], pos = [11, 12, 13], point = [-4, 0, 7.5];
  const r = shiftPivot(target, pos, point);
  assert.deepEqual(r.target, point);
  assert.ok(closeV(r.delta, [-5, -2, 4.5]));
  assert.ok(closeV(r.position, [6, 10, 17.5]));
  assert.ok(closeV(sub(r.position, r.target), sub(pos, target)));
  assert.ok(close(len(sub(r.position, r.target)), len(sub(pos, target))));
});

test('shiftPivot: 같은 자리를 누르면 움직이지 않음', () => {
  const r = shiftPivot([1, 1, 1], [5, 5, 5], [1, 1, 1]);
  assert.deepEqual(r.delta, [0, 0, 0]);
  assert.deepEqual(r.position, [5, 5, 5]);
});

test('clampToBounds: 상자 안에 가두고, null 인 축과 bounds 없음은 그대로', () => {
  const b = { min: [-10, null, -5], max: [10, 4, null] };
  assert.deepEqual(clampToBounds([20, -100, -9], b), [10, -100, -5]);
  assert.deepEqual(clampToBounds([3, 9, 99], b), [3, 4, 99]);
  assert.deepEqual(clampToBounds([3, 9, 99], null), [3, 9, 99]);
  assert.deepEqual(clampToBounds([1, 2, 3], { max: [0, 0, 0] }), [0, 0, 0]);
});

test('rayPlaneY: 앞쪽 수평면과 만나는 점, 나란하거나 뒤쪽이면 null', () => {
  assert.deepEqual(rayPlaneY([0, 10, 0], [0, -1, 0], 0), [0, 0, 0]);
  const p = rayPlaneY([0, 10, 0], [1, -1, 2], 2);
  assert.ok(closeV(p, [8, 2, 16]));
  assert.equal(rayPlaneY([0, 10, 0], [1, 0, 0], 0), null);
  assert.equal(rayPlaneY([0, 10, 0], [0, 1, 0], 0), null);
});

test('easeInOut: 0 에서 0, 1 에서 1, 가운데 0.5, 늘 커짐, 범위 밖은 잘림', () => {
  assert.equal(easeInOut(0), 0);
  assert.equal(easeInOut(1), 1);
  assert.ok(close(easeInOut(0.5), 0.5));
  assert.equal(easeInOut(-1), 0);
  assert.equal(easeInOut(2), 1);
  let prev = 0;
  for (let t = 0.05; t <= 1; t += 0.05) { const e = easeInOut(t); assert.ok(e >= prev); prev = e; }
});

test('tweenStep: 조각을 모두 더하면 정확히 delta', () => {
  const delta = [3, -6, 9];
  const acc = [0, 0, 0];
  let e0 = 0;
  for (const t of [0.1, 0.33, 0.5, 0.71, 0.9, 1.2]) {
    const e1 = easeInOut(t);
    tweenStep(delta, e0, e1).forEach((v, i) => { acc[i] += v; });
    e0 = e1;
  }
  assert.ok(closeV(acc, delta, 1e-12));
});

test('worldPerPixels: 거리에 비례, 화면 높이에 반비례', () => {
  const a = worldPerPixels(10, 90, 200, 1);
  assert.ok(close(a, 0.1));   // 2*10*tan(45도)/200
  assert.ok(close(worldPerPixels(20, 90, 200, 1), 2 * a));
  assert.ok(close(worldPerPixels(10, 90, 400, 1), a / 2));
  assert.ok(close(worldPerPixels(10, 90, 200, 13), 13 * a));
});

test('두 번 탭: 300ms 안, 20px 안이면 double', () => {
  const t = createTapTracker();
  t.down(1, 100, 100, 0);
  assert.equal(t.up(1, 101, 100, 80), 'single');
  t.down(1, 110, 105, 300);   // 뗀 뒤 220ms
  assert.equal(t.up(1, 110, 105, 360), 'double');
  // 바로 이어지는 세 번째 탭은 새 첫 탭
  t.down(1, 110, 105, 420);
  assert.equal(t.up(1, 110, 105, 480), 'single');
});

test('두 번 탭: 늦거나 멀면 double 아님', () => {
  const t = createTapTracker();
  t.down(1, 0, 0, 0); t.up(1, 0, 0, 50);
  t.down(1, 0, 0, 351); assert.equal(t.up(1, 0, 0, 400), 'single');   // 301ms 뒤
  t.down(1, 25, 0, 450); assert.equal(t.up(1, 25, 0, 480), 'single'); // 25px 떨어짐
  t.down(1, 30, 0, 600); assert.equal(t.up(1, 30, 0, 640), 'double'); // 5px, 120ms
});

test('두 번 탭: 끌기, 길게 누르기, 두 손가락은 탭이 아님', () => {
  const t = createTapTracker();
  t.down(1, 0, 0, 0); assert.equal(t.up(1, 30, 0, 100), null);      // 끌기
  t.down(1, 0, 0, 200); assert.equal(t.up(1, 0, 0, 900), null);     // 길게
  t.down(1, 0, 0, 1000); assert.equal(t.up(1, 0, 0, 1050), 'single');
  t.down(2, 0, 0, 1100); t.down(3, 50, 0, 1110);                     // 두 손가락(오므리기)
  assert.equal(t.up(2, 0, 0, 1150), null);
  assert.equal(t.up(3, 50, 0, 1160), null);
  t.down(4, 0, 0, 1200); assert.equal(t.up(4, 0, 0, 1230), 'single'); // 두 손가락 뒤 첫 탭은 다시 하나부터
});

test('두 번 탭: cancel 뒤에는 처음부터', () => {
  const t = createTapTracker();
  t.down(1, 0, 0, 0); t.up(1, 0, 0, 40);
  t.down(1, 0, 0, 100); t.cancel(1);
  t.down(1, 0, 0, 150); assert.equal(t.up(1, 0, 0, 180), 'single');
});

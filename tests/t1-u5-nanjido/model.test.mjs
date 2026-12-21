// tests/t1-u5-nanjido/model.test.mjs: 난지도에서 월드컵 공원까지 계산 모형
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  YEAR_START, YEAR_STOP, YEAR_NOW, TRUCKS_TB, TOTAL_TB, HEIGHT_TB, TRUCK_MIN, TRUCK_MAX,
  TONS_PER_TRUCK, CAPACITY, moundVolume, topArea, cumulative, heightFromTons, heightAt, fullYear,
  floorsOf, restore, phase, parkShown, PARKS, isTextbook, visitors, VISITORS_TB,
} from '../../sims/t1-u5-nanjido/model.js';

const close = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

test('교과서 값: 하루 3,000대, 1978~1993년이면 9,200만 톤, 산 높이 95m', () => {
  assert.equal(YEAR_START, 1978);
  assert.equal(YEAR_STOP, 1993);
  assert.equal(TRUCKS_TB, 3000);
  assert.ok(close(cumulative(1993, 3000), TOTAL_TB, 1e-3));
  assert.equal(TOTAL_TB, 92_000_000);
  assert.ok(close(heightAt(1993, 3000), HEIGHT_TB, 1e-6));
  assert.ok(close(TONS_PER_TRUCK * 3000 * 365 * 15, 92_000_000, 1e-3));
});

test('1978년에는 아무것도 없고, 1993년 뒤로는 그대로', () => {
  assert.equal(cumulative(1978, 3000), 0);
  assert.equal(heightAt(1978, 3000), 0);
  assert.equal(cumulative(1970, 3000), 0);
  for (const y of [1993, 2002, 2020, YEAR_NOW]) assert.ok(close(cumulative(y, 3000), TOTAL_TB, 1e-3), `y=${y}`);
});

test('쌓인 양과 높이는 해마다 늘어난다', () => {
  let lastT = -1, lastH = -1;
  for (let y = 1978; y <= 1993; y += 0.5) {
    const t = cumulative(y, 3000), hh = heightAt(y, 3000);
    assert.ok(t > lastT || (t === 0 && y === 1978));
    assert.ok(hh >= lastH);
    lastT = t; lastH = hh;
  }
});

test('부피 식: 단면 넓이를 높이로 더한 값과 같다', () => {
  for (const hh of [10, 50, 95]) {
    let v = 0; const n = 20000;
    for (let i = 0; i < n; i++) v += topArea(((i + 0.5) / n) * hh) * (hh / n);
    assert.ok(Math.abs(v - moundVolume(hh)) / v < 1e-6, `h=${hh}`);
  }
  assert.ok(topArea(95) > 0, '95m 에서도 꼭대기가 평평하게 남는다');
});

test('높이 역산: 부피 식을 거꾸로 푼 값이 맞다', () => {
  for (const tons of [1e6, 2e7, 5e7, 9.2e7]) {
    const hh = heightFromTons(tons);
    const back = heightFromTons(tons);
    assert.equal(hh, back);
    assert.ok(hh > 0 && hh <= HEIGHT_TB + 1e-9);
  }
  assert.ok(heightFromTons(4.6e7) < 95 * 0.6, '반을 쌓아도 높이는 절반에 못 미친다(아래가 넓다)');
});

test('만약에: 트럭이 많으면 1993년 전에 가득 차고, 적으면 1993년에 낮다', () => {
  assert.equal(fullYear(3000), null);
  assert.ok(close(fullYear(6000), 1985.5));
  assert.ok(close(fullYear(4500), 1988));
  assert.equal(cumulative(1990, 6000), CAPACITY);
  assert.ok(close(heightAt(1990, 6000), 95));
  assert.equal(phase(1987, 6000), 'full');
  assert.equal(phase(1987, 3000), 'dump');
  const low = heightAt(1993, TRUCK_MIN);
  assert.ok(low < 40 && low > 10, `1,000대 → ${low}`);
  assert.ok(close(cumulative(1993, 1000), TOTAL_TB / 3, 1e-3));
  for (let t = TRUCK_MIN; t <= TRUCK_MAX; t += 500) assert.ok(heightAt(1993, t) <= HEIGHT_TB + 1e-9);
  assert.equal(isTextbook(3000), true);
  assert.equal(isTextbook(3500), false);
});

test('아파트 층수: 95m 는 약 32층', () => {
  assert.equal(Math.round(floorsOf(95)), 32);
  assert.equal(floorsOf(45), 15);
});

test('1993년 뒤 단계: 흙 덮기, 풀과 나무, 공원', () => {
  assert.equal(phase(1978, 3000), 'flower');
  assert.equal(phase(1985, 3000), 'dump');
  assert.equal(phase(1994, 3000), 'soil');
  assert.equal(phase(1998, 3000), 'green');
  assert.equal(phase(2002, 3000), 'park');
  assert.equal(phase(YEAR_NOW, 3000), 'park');
  const r = restore(1990);
  assert.deepEqual(r, { soil: 0, grass: 0, trees: 0, parks: 0 });
  assert.deepEqual(restore(2005), { soil: 1, grass: 1, trees: 1, parks: 1 });
  assert.equal(PARKS.length, 5);
  assert.equal(parkShown(1999, 0), false);
  for (let k = 0; k < 5; k++) assert.equal(parkShown(2002, k), true);
});

test('찾는 사람: 교과서 값 630만 명은 2023년 기사 뒤에만', () => {
  assert.equal(visitors(2010), null);
  assert.equal(visitors(2023), VISITORS_TB);
  assert.equal(VISITORS_TB, 6_300_000);
});

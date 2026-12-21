// tests/s1-u5-altitude/model.test.mjs — 고도 엘리베이터: 높이에서 기온, 가까운 도시, 눈금, 단면
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  tempAt, nearestCity, clothingAt, zoneAt, clampHeight, climateScale, summary, profileAt, PROFILE,
  LAPSE, BASE, H_MIN, H_MAX, NEAR_M, PREDICT_ANSWER,
} from '../../sims/s1-u5-altitude/model.js';
import { CITIES } from '../../sims/s1-u5-altitude/data/cities.js';

const byId = (id) => CITIES.find((c) => c.id === id);

test('저지 기준 높이에서는 기준 기온, 100m 오를 때마다 LAPSE 만큼 낮아진다', () => {
  assert.equal(tempAt(BASE.elev), BASE.temp);
  assert.equal(tempAt(BASE.elev + 100), Math.round((BASE.temp - LAPSE) * 10) / 10);
  assert.equal(tempAt(BASE.elev + 1000), Math.round((BASE.temp - LAPSE * 10) * 10) / 10);
  for (let h = 0; h < 5000; h += 250) assert.ok(tempAt(h + 250) < tempAt(h), `${h}m 보다 ${h + 250}m 가 서늘하다`);
});

test('모형 기온이 고산 도시 관측 연평균과 3℃ 안쪽으로 맞는다', () => {
  for (const c of CITIES) {
    const obs = summary(c).mean;
    assert.ok(Math.abs(tempAt(c.elev) - obs) <= 3, `${c.name}: 모형 ${tempAt(c.elev)} 관측 ${obs}`);
  }
  // 보고타 높이(2,547m)의 모형 기온은 우리나라 봄 날씨쯤(12~18℃)
  assert.ok(tempAt(2547) >= 12 && tempAt(2547) < 18);
});

test('가까운 도시: 높이 차가 가장 작은 도시와 그 차이', () => {
  const r = nearestCity(2600, CITIES);
  assert.equal(r.city.id, 'bogota');
  assert.equal(r.diff, 2547 - 2600);
  assert.equal(r.near, true);
  assert.equal(nearestCity(0, CITIES).city.id, 'manaus');
  assert.equal(nearestCity(5000, CITIES).city.id, 'elalto');
  assert.equal(nearestCity(3700, CITIES).city.id, 'lapaz');
  assert.equal(nearestCity(1300, CITIES).near, false);
  // 두 도시 사이 가운데(보고타 2,547, 키토 2,850 → 2,698.5)
  assert.equal(nearestCity(2690, CITIES).city.id, 'bogota');
  assert.equal(nearestCity(2710, CITIES).city.id, 'quito');
  for (const c of CITIES) assert.equal(nearestCity(c.elev, CITIES).city.id, c.id);
  assert.ok(NEAR_M > 0);
});

test('옷차림과 높이 구간', () => {
  assert.equal(clothingAt(tempAt(92)), 'short');
  assert.equal(clothingAt(tempAt(2547)), 'jacket');
  assert.equal(clothingAt(tempAt(4058)), 'coat');
  assert.equal(clothingAt(tempAt(5000)), 'thick');
  assert.equal(zoneAt(92), 'lowland');
  assert.equal(zoneAt(1500), 'slope');
  assert.equal(zoneAt(2000), 'alpine');
  assert.equal(zoneAt(4000), 'alpine');
  assert.equal(zoneAt(4058), 'high');
});

test('높이 자르기: 범위와 단위', () => {
  assert.equal(clampHeight(-50), H_MIN);
  assert.equal(clampHeight(9999), H_MAX);
  assert.equal(clampHeight(2544), 2540);
  assert.equal(clampHeight(2547, 1), 2547);
});

test('기후 그래프 눈금: 모든 도시가 들어가고 두 축 칸 수가 같다', () => {
  const s = climateScale(CITIES);
  assert.equal((s.tMax - s.tMin) / 10, s.rMax / 100);
  for (const c of CITIES) {
    for (const t of c.temp) assert.ok(t >= s.tMin && t <= s.tMax);
    for (const r of c.rain) assert.ok(r >= 0 && r <= s.rMax);
  }
  assert.deepEqual(s, { tMin: -10, tMax: 30, rMax: 400, steps: 4 });
});

test('자료: 열두 달 값, 저지 도시 하나, 고산 도시는 교과서의 2,000m 넘는 곳', () => {
  for (const c of CITIES) {
    assert.equal(c.temp.length, 12, c.name);
    assert.equal(c.rain.length, 12, c.name);
  }
  assert.equal(CITIES.filter((c) => c.lowland).length, 1);
  for (const c of CITIES.filter((x) => !x.lowland)) assert.ok(c.elev >= 2000, c.name);
  assert.ok(byId('elalto').elev > 4000, '엘 알토는 4,000m 넘는 곳 (교과서 21쪽)');
  // 둘 다 일 년 내내 기온 변화가 작다 (연교차 3℃ 미만), 높이만큼 낮다
  assert.ok(summary(byId('manaus')).range < 3);
  assert.ok(summary(byId('bogota')).range < 3);
  assert.ok(summary(byId('bogota')).mean < summary(byId('manaus')).mean - 10);
  assert.equal(PREDICT_ANSWER, 'bogota');
});

test('단면 모식도: 도시 자리의 땅 높이가 도시 해발 고도와 같다', () => {
  for (const c of CITIES) assert.equal(Math.round(profileAt(c.x)), c.elev, c.name);
  for (let i = 1; i < PROFILE.length; i++) assert.ok(PROFILE[i][0] > PROFILE[i - 1][0], 'x 는 늘어난다');
  assert.ok(profileAt(0) < 0, '왼쪽 끝은 바다');
});

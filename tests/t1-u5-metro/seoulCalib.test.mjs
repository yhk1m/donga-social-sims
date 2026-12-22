// © 2026 김용현
// 서울 격자 칸 인구 보정(seoulModel.js calibratedPop, densClass) 시험
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DATA, GRID, METRO_CELLS, calibratedPop, cellDensity, densClass, metroAt, cellAt, cellCenter, project, mapYear, unitAt,
  PLACES, ROUTES, SEOUL_STAGES, DENS_URBAN, DENS_SUBURB,
} from '../../sims/t1-u5-metro/seoulModel.js';

const at = (lon, lat) => metroAt(...project(lon, lat));
const unitCells = (id) => { const u = DATA.units.findIndex((x) => x.id === id); return GRID.unit.map((v, k) => (v === u ? k : -1)).filter((k) => k >= 0); };
const mean = (arr, ks) => ks.reduce((a, k) => a + arr[k], 0) / ks.length;

test('지도 연도: 첫 단계는 1975년(그 앞 시군구 값이 없음), 뒤는 대표 연도와 같다', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(mapYear), [1975, 1980, 1995, 2010, 2020]);
  for (let i = 1; i < 5; i++) assert.equal(mapYear(i), SEOUL_STAGES[i].year);
});

test('보정한 칸 인구의 시군구 합 = KOSIS 시군구 인구(모든 단계, 65곳)', () => {
  for (let i = 0; i < 5; i++) {
    const p = calibratedPop(i), ky = DATA.years.indexOf(mapYear(i));
    const sum = new Float64Array(DATA.units.length);
    GRID.unit.forEach((u, k) => { sum[u] += p[k]; });
    DATA.units.forEach((u, n) => assert.ok(Math.abs(sum[n] - u.pop[ky]) < 1e-6 * u.pop[ky] + 1e-6, `${u.id} ${mapYear(i)}`));
    for (const v of p) assert.ok(v >= 0 && Number.isFinite(v));
  }
});

test('강남은 1975년에 낮고 1995년에 높다, 서울 도심은 1975년에 높다', () => {
  const gn = unitCells('S:강남구'), jr = unitCells('S:종로구');
  const d75 = cellDensity(0), d95 = cellDensity(2);
  assert.ok(mean(d95, gn) > 4 * mean(d75, gn), '강남 평균 밀도 1995 > 1975의 4배');
  assert.ok(mean(d75, jr) > mean(d75, gn), '1975년 종로 > 강남');
  assert.ok(mean(d95, gn) > mean(d95, jr), '1995년 강남 > 종로');
  const cbd = at(126.992, 37.571);   // 종로3가
  assert.ok(d75[cbd] > 15000 && d75[cbd] > cellDensity(4)[cbd], '도심 칸은 1975년에 높고 뒤에 줄어듦(교외화)');
});

test('신도시 자리는 개발 뒤에 솟는다(분당, 일산, 동탄)', () => {
  const cases = [['분당', 127.123, 37.385, 2], ['일산', 126.773, 37.659, 2], ['동탄', 127.07, 37.2, 3]];
  for (const [n, lo, la, built] of cases) {
    const k = at(lo, la);
    const d = [0, 1, 2, 3, 4].map((i) => cellDensity(i)[k]);
    assert.ok(d[built] > 4 * d[0], `${n}: 단계 ${built + 1} 밀도가 1975년의 4배 넘음 ${d.map(Math.round)}`);
    assert.ok(densClass(d[built]) === 2, `${n}: 개발 단계에서 도시 중심 등급`);
  }
  assert.equal(densClass(cellDensity(0)[at(127.07, 37.2)]), 0, '동탄 1975년은 촌락, 녹지');
});

test('밀도 등급 문턱: 1,500명과 300명(도시화 정도 칸 기준)', () => {
  assert.equal(DENS_URBAN, 1500); assert.equal(DENS_SUBURB, 300);
  assert.equal(densClass(1500), 2); assert.equal(densClass(1499), 1);
  assert.equal(densClass(300), 1); assert.equal(densClass(299.9), 0);
  // 시기가 지날수록 도시 중심 칸이 늘어난다
  const n2 = [0, 1, 2, 3, 4].map((i) => cellDensity(i).filter((d) => densClass(d) === 2).length);
  for (let i = 1; i < 5; i++) assert.ok(n2[i] >= n2[i - 1], `${n2}`);
});

test('칸 찾기: 중심 좌표로 다시 찾으면 같은 칸, 이름표와 노선은 수도권 칸 위', () => {
  for (const c of [0, 777, METRO_CELLS[100], GRID.cls.length - 1]) assert.equal(cellAt(...cellCenter(c)), c);
  for (const p of PLACES) assert.notEqual(unitAt(...project(p.lon, p.lat)), -1, p.name);
  // 노선은 격자 밖으로 나가는 끝(경부고속도로 남쪽)이 있어도 되지만, 첫 점은 격자 안
  for (const r of ROUTES) assert.notEqual(cellAt(...project(...r.pts[0])), -1, r.id);
});

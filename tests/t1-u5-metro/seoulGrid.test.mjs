// © 2026 김용현
// 서울 버전 격자 자료(sims/t1-u5-metro/data/seoulGrid.js) 시험
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import G from '../../sims/t1-u5-metro/data/seoulGrid.js';
import DATA from '../../sims/t1-u5-metro/data/seoulData.js';

const metroIdx = [];
for (let c = 0; c < G.cls.length; c++) if ('123'.includes(G.cls[c])) metroIdx.push(c);
const sum = (a) => a.reduce((s, v) => s + v, 0);
const sidoSum = (y, code) => sum(G.pop[y].filter((_, k) => G.cls[metroIdx[k]] === code));
const Y = (year) => G.years.indexOf(year);

test('칸 수와 배열 길이', () => {
  assert.equal(G.cls.length, G.cols * G.rows);
  assert.match(G.cls, /^[0-5]+$/);
  assert.ok(metroIdx.length >= 2000 && metroIdx.length <= 4000, `수도권 칸 ${metroIdx.length}`);
  assert.equal(G.unit.length, metroIdx.length);
  assert.deepEqual(G.years, [1975, 1980, 1995, 2010, 2020]);
  assert.deepEqual(G.stageYears, [1970, 1980, 1995, 2010, 2020]);
  for (const a of [...G.pop, ...G.built]) assert.equal(a.length, metroIdx.length);
  assert.deepEqual(G.proj, DATA.proj);
});

test('자료 파일 150KB 이하', () => {
  const size = statSync(new URL('../../sims/t1-u5-metro/data/seoulGrid.js', import.meta.url)).size;
  assert.ok(size <= 150 * 1024, `${size} bytes`);
});

test('값 범위', () => {
  for (const a of G.pop) for (const v of a) assert.ok(Number.isInteger(v) && v >= 0 && v < 200000, `인구 ${v}`);
  for (const a of G.built) for (const v of a) assert.ok(Number.isInteger(v) && v >= 0 && v <= 100, `건물 ${v}`);
  assert.ok(Math.max(...G.built.at(-1)) >= 30, '2020년 도심 칸 건물 비율이 30% 넘는 곳이 있다');
});

test('소속: 시군구 순번이 칸 소속 시도와 맞고, 서울 칸 넓이가 서울 넓이와 비슷', () => {
  const code = { S: '1', I: '2', G: '3' };
  G.unit.forEach((u, k) => assert.equal(code[DATA.units[u].sido], G.cls[metroIdx[k]]));
  const area = (s) => DATA.units.filter((u) => u.sido === s).reduce((a, u) => a + u.area, 0);
  const cellA = G.cell * G.cell;
  for (const [s, c] of [['S', '1'], ['I', '2'], ['G', '3']]) {
    const n = [...G.cls].filter((v) => v === c).length;
    assert.ok(Math.abs(n * cellA - area(s)) / area(s) < 0.12, `${s} 칸 넓이 ${n * cellA} 지도 넓이 ${area(s)}`);
  }
  // 바다, 그 밖의 남한, 북한 칸도 있다(바탕 땅)
  for (const c of '045') assert.ok(G.cls.includes(c), c);
});

test('큰 물: 한강 칸이 이어져 있고 서울을 지난다', () => {
  assert.ok(G.river.length >= 20);
  assert.ok(G.river.every((c) => '123'.includes(G.cls[c])));
  assert.ok(G.river.filter((c) => G.cls[c] === '1').length >= 8);
});

test('시기가 갈수록 시가지 칸(건물 비율 10% 이상)이 늘어난다', () => {
  const n = G.built.map((a) => a.filter((v) => v >= 10).length);
  for (let i = 1; i < n.length; i++) assert.ok(n[i] > n[i - 1], n.join(' '));
  assert.ok(n.at(-1) > 2 * n[0], n.join(' '));
});

test('큰 흐름: 서울 인구는 1990년대 뒤 정체, 경기 인구는 계속 증가', () => {
  const s = G.years.map((_, y) => sidoSum(y, '1'));
  const g = G.years.map((_, y) => sidoSum(y, '3'));
  assert.ok(s[Y(1980)] > s[Y(1975)]);
  assert.ok(s[Y(2020)] <= s[Y(1995)] * 1.03, `서울 ${s.join(' ')}`);
  for (let i = 1; i < g.length; i++) assert.ok(g[i] > g[i - 1], `경기 ${g.join(' ')}`);
  assert.ok(g[Y(2020)] > s[Y(2020)], '2020년 경기 > 서울');
});

// GHSL 의 이른 시기(1975~1985) 경기 값은 KOSIS 보다 18~31% 많다(되짚어 추정한 시기라서). 보정하지 않고 그대로 둔다.
test('검증 표: 칸 인구 시도 합과 KOSIS 차이가 1990년부터 ±10%, 그 전 ±35% 안', () => {
  assert.deepEqual(G.check.years, DATA.years);
  for (const name of ['서울', '인천', '경기']) {
    G.check[name].forEach((v, k) => {
      const ko = DATA.sido[name][k];
      const tol = DATA.years[k] >= 1990 ? 0.1 : 0.35;
      assert.ok(Math.abs(v - ko) / ko < tol, `${name} ${DATA.years[k]} ${v} ${ko}`);
    });
  }
  // check 의 다섯 연도 값은 pop 배열 합과 같다
  G.years.forEach((year, y) => {
    const k = G.check.years.indexOf(year);
    assert.ok(Math.abs(G.check['서울'][k] - sidoSum(y, '1')) <= metroIdx.length);
  });
});

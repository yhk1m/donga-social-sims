// © 2026 김용현
// tests/t1-u5-metro/seoul.test.mjs: 대도시권 형성 과정 서울 버전 모형(seoulModel.js)
// 기대값은 KOSIS 인구총조사 표에서 직접 읽은 값이다(scripts/t1-u5-metro/raw 의 CSV).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DATA, SEOUL_STAGES, ROUTES, PLACES, FIXED_PLACES, GREENBELT, stageStats, densities, chartSeries, crossing, tableRows,
  project, unitAt, densify, SOURCES,
} from '../../sims/t1-u5-metro/seoulModel.js';

// [연도, 서울, 경기와 인천, 전국] — KOSIS 표 값
const KOSIS = [
  [1970, 5525262, 3353272, 31435252],                 // 총조사인구 총괄(시도), 경기는 인천 포함
  [1980, 8364379, 3703761 + 1230101, 37436315],       // 2010년 행정구역 기준 인구 추이
  [1995, 10231217, 7649741 + 2308188, 44608726],
  [2010, 9794304, 11379459 + 2662509, 48580293],
  [2020, 9586195, 13511676 + 2945454, 51829136],      // 등록센서스
];

test('단계마다 읽는 수치가 KOSIS 표 값과 같다', () => {
  assert.equal(SEOUL_STAGES.length, KOSIS.length);
  KOSIS.forEach(([y, s, g, n], i) => {
    const st = stageStats(i);
    assert.equal(st.year, y);
    assert.equal(SEOUL_STAGES[i].year, y);
    assert.equal(st.seoul, s, `서울 ${y}`);
    assert.equal(st.ggic, g, `경기와 인천 ${y}`);
    assert.equal(st.nation, n, `전국 ${y}`);
  });
});

test('수도권 비율 = (서울 + 경기 + 인천) ÷ 전국, 2020년 50.2%(통계청 발표와 같음)', () => {
  const want = ['28.2', '35.5', '45.3', '49.1', '50.2'];
  KOSIS.forEach(([, s, g, n], i) => {
    assert.ok(Math.abs(stageStats(i).share - ((s + g) / n) * 100) < 1e-9);
    assert.equal(stageStats(i).share.toFixed(1), want[i]);
  });
  // 2019년에 절반을 넘었다는 통계청 발표와 어긋나지 않게: 2015년은 절반 아래, 2020년은 위
  const k15 = DATA.years.indexOf(2015);
  const s15 = (DATA.sido['서울'][k15] + DATA.sido['경기'][k15] + DATA.sido['인천'][k15]) / DATA.sido['전국'][k15];
  assert.ok(s15 < 0.5 && stageStats(4).share > 50);
});

test('경기 인구는 인구총조사 2000년과 2005년 사이에 서울을 앞지른다', () => {
  assert.deepEqual(crossing(), [2000, 2005]);
  const { years, seoul, gg } = chartSeries();
  const k = years.indexOf(2000);
  assert.ok(gg[k] < seoul[k] && gg[k + 1] > seoul[k + 1]);
  assert.equal(gg[0], null, '1970년 경기는 2010년 경계 값이 없어 그리지 않는다');
});

test('서울 인구는 인구총조사 연도 가운데 1990년이 가장 많다(단계 설명 문장)', () => {
  const { years, seoul } = chartSeries();
  assert.equal(years[seoul.indexOf(Math.max(...seoul))], 1990);
  assert.equal(Math.round(Math.max(...seoul) / 1e4), 1061);
  assert.equal(Math.round(DATA.early['서울'][0] / 1e4), 245);   // 1960년 약 245만 명
  assert.equal(Math.round(DATA.early['서울'][2] / 1e4), 553);   // 1970년 약 553만 명
});

test('시군구 인구를 더하면 시도 인구와 같다(인천 중구와 동구는 하나로 묶음)', () => {
  assert.equal(DATA.units.length, 65);
  DATA.years.forEach((y, k) => {
    for (const [sido, key] of [['S', '서울'], ['I', '인천'], ['G', '경기']]) {
      const sum = DATA.units.filter((u) => u.sido === sido).reduce((a, u) => a + u.pop[k], 0);
      assert.equal(sum, DATA.sido[key][k], `${key} ${y}`);
    }
  });
  assert.equal(DATA.units.filter((u) => u.sido === 'S').length, 25);
  assert.equal(DATA.units.filter((u) => u.sido === 'G').length, 31);
});

test('밀도: 1960년대 단계는 시도 전체 값으로 고르고, 뒤 단계는 시군구마다 다르다', () => {
  const d0 = densities(0);
  const sVals = new Set(DATA.units.map((u, k) => (u.sido === 'S' ? d0[k].toFixed(6) : null)).filter(Boolean));
  assert.equal(sVals.size, 1);
  const d4 = densities(4);
  assert.ok(d4.every((v) => v > 0));
  assert.ok(new Set(d4.map((v) => v.toFixed(3))).size > 50);
  // 서울 도심(중구)은 1980년보다 2020년에 밀도가 낮다(교외화)
  const jung = DATA.units.findIndex((u) => u.id === 'S:중구');
  assert.ok(densities(1)[jung] > densities(4)[jung]);
});

test('표(그래프 대안)는 1960~2020년 인구총조사 13개 해', () => {
  const rows = tableRows();
  assert.deepEqual(rows.map((r) => r.year), [1960, 1966, 1970, 1975, 1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020]);
  assert.ok(rows.slice(0, 3).every((r) => r.ggWithIc && r.ic == null));
  assert.equal(rows.at(-1).share.toFixed(1), '50.2');
});

test('이름표와 교통망은 지도 위에, 단계 번호는 범위 안에', () => {
  for (const p of [...PLACES, ...FIXED_PLACES.filter((f) => !f.sea)]) {
    const [x, z] = project(p.lon, p.lat);
    assert.notEqual(unitAt(x, z), -1, `${p.name} 이 수도권 땅 밖`);
  }
  for (const p of PLACES) assert.ok(p.stage >= 0 && p.stage < SEOUL_STAGES.length);
  for (const r of ROUTES) {
    assert.ok(r.stage >= 0 && r.stage < SEOUL_STAGES.length, r.id);
    assert.ok(r.pts.length >= 2);
    const d = densify(r.pts.map(([lo, la]) => project(lo, la)), 0.6, r.loop);
    for (let k = 1; k < d.length; k++) assert.ok(Math.hypot(d[k][0] - d[k - 1][0], d[k][1] - d[k - 1][1]) <= 0.6 + 1e-9);
  }
  assert.equal(GREENBELT.stage, 1);   // 1971년 지정 → 1970년대 단계부터
});

test('화면 글: 가운데 점과 긴 대시 없음, 해요체', () => {
  const texts = SEOUL_STAGES.flatMap((s) => [s.text, s.link, s.name, s.period, s.btn])
    .concat(SOURCES, PLACES.map((p) => p.name), ROUTES.map((r) => r.name));
  for (const t of texts) assert.ok(!/[·—]/.test(t), t);
  for (const s of SEOUL_STAGES) assert.match(s.text, /요\.$/);
});

// tests/s1-u2-mountain-rain/model.test.mjs: 산맥이 비를 만든다: 공기 덩이 모형
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  profile, summary, sumZone, bins, ground, groundFull, arrival, accumFrac, floodLevel, ratio,
  ZONES, L, DX, COAST, CHERRA_X, CHERRA_Z, CREST_X, Q_DRY, SEASONS, RECORDS, REF_BIN_MAX,
} from '../../sims/s1-u2-mountain-rain/model.js';

const close = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

test('땅: 바다 0, 체라푼지는 교과서 사진의 해발 고도, 산 높이 0이면 모두 저지', () => {
  assert.equal(ground(100, 1), 0);
  assert.ok(close(groundFull(CHERRA_X), CHERRA_Z, 1));
  assert.ok(groundFull(CREST_X) > 6000);
  for (let x = COAST; x < L; x += 10) assert.ok(close(ground(x, 0), ground(COAST, 1)), `x=${x}`);
  assert.ok(close(ground(700, 0.5) - ground(COAST, 1), (groundFull(700) - ground(COAST, 1)) / 2));
});

test('같은 설정이면 같은 결과(난수 없음)', () => {
  assert.deepEqual(profile('summer', 0.35), profile('summer', 0.35));
});

test('비는 수증기보다 많이 내리지 않고, 공기 덩이 수증기는 마른 한계 아래로 떨어지지 않는다', () => {
  for (const h of [0, 0.3, 0.7, 1]) {
    const p = profile('summer', h);
    const land = p.rain.reduce((s, r, i) => (p.xs[i] + DX / 2 >= COAST ? s + r : s), 0);
    assert.ok(land <= SEASONS.summer.q0 - Q_DRY + 1e-9, `h=${h} 땅 위 비 ${land}`);
    for (const q of p.q) assert.ok(q >= Q_DRY - 1e-9);
    for (const r of p.rain) assert.ok(r >= 0);
  }
});

test('내려가는 비탈에서는 비가 내리지 않는다', () => {
  const p = profile('summer', 1);
  for (let i = 1; i < p.xs.length; i++) {
    const x = p.xs[i] + DX / 2;
    if (x >= COAST && p.z[i] < p.z[i - 1] - 1e-9) assert.equal(p.rain[i], 0, `x=${x}`);
  }
});

test('여름, 산이 그대로면 체라푼지 비탈에 비가 가장 많고 산 너머는 거의 마른다', () => {
  const s = summary('summer', 1);
  assert.ok(close(s.cherra, 100));
  assert.ok(s.peakX >= ZONES.cherra[0] && s.peakX < ZONES.cherra[1], `가장 많은 곳 ${s.peakX}`);
  assert.ok(s.lee < 1, `산 너머 ${s.lee}`);
  const b = bins(profile('summer', 1));
  assert.equal(b.indexOf(Math.max(...b)), Math.floor(CHERRA_X / 50) - 1);
  assert.ok(close(Math.max(...b), REF_BIN_MAX));
});

test('산을 낮출수록 체라푼지 비는 줄고 산 너머 비는 늘어난다 (산 높이별 위치별 강수 합)', () => {
  const hs = [1, 0.75, 0.5, 0.25, 0];
  const ss = hs.map((h) => summary('summer', h));
  for (let k = 1; k < ss.length; k++) {
    assert.ok(ss[k].cherra < ss[k - 1].cherra, `체라푼지 h=${hs[k]}`);
    assert.ok(ss[k].lee > ss[k - 1].lee, `산 너머 h=${hs[k]}`);
  }
  // 고정값(모형이 바뀌면 화면 문구도 다시 볼 것)
  assert.ok(Math.abs(ss[2].cherra - 66.9) < 0.1, `h=0.5 체라푼지 ${ss[2].cherra}`);
  assert.ok(Math.abs(ss[4].cherra - 15.2) < 0.1, `h=0 체라푼지 ${ss[4].cherra}`);
  assert.ok(Math.abs(ss[4].lee - 16.7) < 0.1, `h=0 산 너머 ${ss[4].lee}`);
});

test('산이 없으면 비가 한곳에 몰리지 않고 넓게 약하게 내린다', () => {
  const full = bins(profile('summer', 1));
  const flat = bins(profile('summer', 0));
  const land = (b) => b.slice(COAST / 50);
  assert.ok(Math.max(...land(flat)) < Math.max(...land(full)) / 3);
  const wet = (b) => land(b).filter((v) => v > REF_BIN_MAX * 0.05).length;
  assert.ok(wet(flat) > wet(full), `비 오는 칸 ${wet(flat)} > ${wet(full)}`);
  // 안쪽(북쪽 끝)까지 습한 바람이 들어간다
  assert.ok(profile('summer', 0).q.at(-1) > profile('summer', 1).q.at(-1) + 0.1);
});

test('방글라데시 쪽으로 모이는 비: 산이 그대로일 때 1, 산을 낮추면 줄어든다', () => {
  assert.ok(close(summary('summer', 1).flood, 1));
  assert.ok(summary('summer', 0).flood < summary('summer', 1).flood);
  assert.equal(floodLevel(1), 'high');
  assert.equal(floodLevel(summary('summer', 0).flood), 'mid');
  assert.equal(floodLevel(0.1), 'low');
});

test('겨울: 육지에서 바다로 부는 마른 바람이라 바다 쪽은 물론 어디에도 비가 없다', () => {
  for (const h of [1, 0.5, 0]) {
    const p = profile('winter', h);
    assert.equal(sumZone(p, ZONES.sea), 0, `h=${h} 바다`);
    assert.equal(sumZone(p, ZONES.lowland), 0, `h=${h} 저지`);
    assert.equal(p.rain.reduce((a, b) => a + b, 0), 0, `h=${h} 전체`);
    assert.equal(summary('winter', h).flood, 0);
  }
  assert.equal(SEASONS.winter.from, 'north');
});

test('바람 앞머리와 쌓이는 몫', () => {
  assert.equal(arrival(0, 'summer'), 0);
  assert.equal(arrival(L, 'winter'), 0);
  assert.ok(arrival(L, 'summer') > arrival(500, 'summer'));
  assert.equal(accumFrac(900, 0.05, 'summer'), 0, '앞머리가 닿기 전');
  assert.equal(accumFrac(900, 1, 'summer'), 1);
  assert.ok(accumFrac(450, 0.5, 'summer') > 0 && accumFrac(450, 0.5, 'summer') < 1);
});

test('교과서와 견주기 수치', () => {
  assert.equal(RECORDS.cherraRecord, 26470);
  assert.equal(Math.round(ratio(RECORDS.cherraRecord, RECORDS.seoul)), 19);
});

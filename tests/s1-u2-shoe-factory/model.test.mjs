// tests/s1-u2-shoe-factory/model.test.mjs — 신발 공장 모형: 차례별 원가, 숙련도, 임금 오름, 일자리, 교과서 경로
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DECADES, COUNTRY_IDS, WAGE, COND, PRICE, MATERIAL, LABOR_K, PAIRS, MOVE_COST, JOBS,
  staySoFar, skillFor, clusterBump, conditionsAt, unitCost, runDecade, runPath, jobsAfter,
  TEXTBOOK, TEXTBOOK_PATH, matchTextbook, bestPath,
} from '../../sims/s1-u2-shoe-factory/model.js';

test('차례는 1960년대부터 10년씩 6번, 나라는 유럽과 아시아 5개', () => {
  assert.deepEqual(DECADES, [1960, 1970, 1980, 1990, 2000, 2010]);
  assert.equal(COUNTRY_IDS.length, 6);
  for (const c of COUNTRY_IDS) { assert.equal(WAGE[c].length, 6); assert.equal(COND[c].length, 6); }
});

test('임금 지수는 어느 나라든 시간이 갈수록 오른다', () => {
  for (const c of COUNTRY_IDS) for (let d = 1; d < 6; d++) assert.ok(WAGE[c][d] >= WAGE[c][d - 1], `${c} ${DECADES[d]}`);
});

test('차례별 원가 계산: 재료비 + 임금 지수 x 계수 / (여건 x 숙련)', () => {
  // 1960년대 일본, 처음 가는 곳
  const c = unitCost(0, 'japan', []);
  assert.equal(c.material, MATERIAL);
  assert.equal(c.labor, Math.round(LABOR_K * 35 / 0.8 * 10) / 10);
  assert.equal(c.total, Math.round((MATERIAL + c.labor) * 10) / 10);
  // 1980년대 한국(대량 생산 도입으로 여건 1)
  assert.equal(unitCost(2, 'korea', []).labor, 4.8);
  // 손으로 계산: 1970년대 일본에 10년 머문 뒤 → 임금 80 x 1.08 = 86.4, 숙련 1.12, 여건 0.95
  const k = unitCost(1, 'japan', ['japan']);
  assert.equal(k.labor, Math.round(LABOR_K * 86.4 / (0.95 * 1.12) * 10) / 10);
});

test('같은 나라에 오래 둘수록 숙련도가 오르고(최대 2번), 공장이 모여 임금도 오른다(최대 3번)', () => {
  assert.equal(staySoFar(['japan', 'korea', 'korea'], 'korea'), 2);
  assert.equal(staySoFar(['korea', 'japan'], 'korea'), 0);
  assert.equal(skillFor(0), 1);
  assert.ok(skillFor(1) > skillFor(0) && skillFor(2) > skillFor(1));
  assert.equal(skillFor(5), skillFor(2));
  assert.ok(clusterBump(3) > clusterBump(1));
  assert.equal(clusterBump(9), clusterBump(3));
  const fresh = conditionsAt(3, 'china', ['japan', 'taiwan', 'korea']);
  const stayed = conditionsAt(3, 'china', ['china', 'china', 'china']);
  assert.ok(stayed.wage > fresh.wage && stayed.skill > fresh.skill);
});

test('10년 운영: 판 돈 - 만든 돈 - 옮긴 돈 = 번 돈', () => {
  const r = runDecade(2, 'korea', ['japan', 'taiwan']);
  assert.equal(r.prev, 'taiwan');
  assert.equal(r.moved, true);
  assert.equal(r.sales, PRICE * PAIRS);
  assert.equal(r.spend, Math.round(r.cost.total * PAIRS));
  assert.equal(r.profit, r.sales - r.spend - MOVE_COST);
  const stay = runDecade(1, 'japan', ['japan']);
  assert.equal(stay.moveCost, 0);
  // 첫 차례는 유럽에서 옮겨 온다
  assert.equal(runDecade(0, 'japan', []).moved, true);
  assert.equal(runDecade(0, 'europe', []).moved, false);
});

test('교과서 경로의 총이익이 한 나라에 머문 어떤 경로보다 크다', () => {
  const tb = runPath(TEXTBOOK_PATH).total;
  for (const c of COUNTRY_IDS) {
    const stay = runPath(Array(6).fill(c)).total;
    assert.ok(tb > stay, `교과서 ${tb} > ${c}에 머묾 ${stay}`);
  }
  assert.ok(tb > runPath(Array(6).fill('china')).total * 1.3, '가장 나은 한 나라(중국)보다도 30% 넘게 많다');
});

test('교과서 경로는 교과서 표와 6차례 모두 같고, 모형에서 가장 이익이 큰 길이다', () => {
  assert.equal(matchTextbook(TEXTBOOK_PATH), 6);
  assert.equal(TEXTBOOK.length, 6);
  const best = bestPath();
  assert.deepEqual(best.path, TEXTBOOK_PATH);
  assert.equal(matchTextbook(best.path), 6);
});

test('다른 길도 가능하다: 교과서와 한두 차례 다른 길도 이익이 크게 뒤지지 않는다', () => {
  const tb = runPath(TEXTBOOK_PATH).total;
  const alt = [
    ['japan', 'japan', 'korea', 'china', 'china', 'vietnam'],
    ['japan', 'taiwan', 'taiwan', 'china', 'china', 'vietnam'],
    ['japan', 'taiwan', 'korea', 'vietnam', 'vietnam', 'vietnam'],
  ];
  for (const p of alt) {
    const t = runPath(p).total;
    assert.ok(t > 0.85 * tb && t < tb, `${p.join(',')} ${t}`);
  }
});

test('공장이 떠난 나라는 일자리가 줄어든다(10년마다 40%만 남음), 머무는 나라는 그대로', () => {
  const path = ['japan', 'taiwan', 'korea', 'china'];
  const j2 = jobsAfter(path, 2);
  assert.equal(j2.korea, JOBS);
  assert.equal(j2.taiwan, Math.round(JOBS * 0.4 * 10) / 10);
  const j3 = jobsAfter(path, 3);
  assert.ok(j3.korea < j2.korea, '한국을 떠나면 부산 신발 공장 일자리가 준다');
  assert.equal(j3.china, JOBS);
  assert.equal(jobsAfter(['korea', 'korea'], 1).korea, JOBS);
});

test('같은 선택이면 같은 결과(난수 없음)', () => {
  const p = ['taiwan', 'korea', 'korea', 'vietnam', 'china', 'vietnam'];
  assert.deepEqual(runPath(p), runPath(p.slice()));
});

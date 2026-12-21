// tests/s1-u4-shifting/model.test.mjs — 이동식 화전 농업 모형: 칸 상태 전이, 수확, 인구별 숲 넓이, 플랜테이션
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLS, ROWS, VILLAGE, YMAX, YEAR_FACTOR, DEPLETE, RECOVER, FOREST_H, POP, PLANT_COLS, MAX_YEARS,
  createLand, step, autoPick, expectedHarvest, runAuto, toPlantation, compareFutures, stageOf, canBurn, willBarren,
  forestCount, barrenCount, plantationCount, fieldCount,
} from '../../sims/s1-u4-shifting/model.js';

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const firstForest = (L) => L.cells.find((x) => x.kind === 'forest');

test('처음 땅: 12 x 8 칸, 마을 4칸, 나머지는 다 자란 숲', () => {
  const L = createLand();
  assert.equal(L.cells.length, COLS * ROWS);
  assert.equal(L.cells.filter((x) => x.kind === 'village').length, VILLAGE.size);
  assert.equal(forestCount(L), COLS * ROWS - VILLAGE.size);
  assert.ok(L.cells.every((x) => x.kind === 'village' || stageOf(x) === 'mature'));
});

test('같은 씨앗이면 같은 땅, 같은 결과', () => {
  assert.deepEqual(createLand(5), createLand(5));
  const a = runAuto(createLand(), POP.mid, 25), b = runAuto(createLand(), POP.mid, 25);
  assert.deepEqual(a.history, b.history);
});

test('숲을 태우면 밭 1년째, 해마다 2년째, 3년째로 가며 수확이 줄고, 그다음 쉬는 땅이 된다', () => {
  let L = createLand();
  const x0 = firstForest(L);
  const h0 = x0.h;
  const harvests = [];
  let r = step(L, [x0.i], 0);
  assert.equal(r.land.cells[x0.i].kind, 'field');
  assert.equal(r.land.cells[x0.i].year, 2, '한 해가 지나 다음 해에는 2년째');
  harvests.push(r.report.harvest);
  L = r.land;
  for (let k = 0; k < 2; k++) { r = step(L, [], 0); harvests.push(r.report.harvest); L = r.land; }
  harvests.forEach((v, k) => assert.ok(near(v, YMAX * h0 * YEAR_FACTOR[k], 1e-3), `${k + 1}년째 ${v}`));
  assert.ok(harvests[0] > harvests[1] && harvests[1] > harvests[2], '해마다 수확이 준다');
  const c = L.cells[x0.i];
  assert.equal(c.kind, 'rest', '3년 농사 뒤 버린 밭은 쉬는 땅');
  assert.ok(near(c.h, h0 * DEPLETE), '땅심이 떨어진다');
  assert.equal(r.report.abandoned, 1);
});

test('쉬는 땅은 여러 해가 지나야 숲으로 돌아온다', () => {
  let L = createLand();
  const i = firstForest(L).i;
  for (let k = 0; k < 3; k++) L = step(L, k === 0 ? [i] : [], 0).land;
  const start = L.cells[i].h;
  const need = Math.ceil((FOREST_H - start) / RECOVER - 1e-9);
  assert.ok(need >= 3, `회복에 ${need}년`);
  for (let k = 0; k < need - 1; k++) L = step(L, [], 0).land;
  assert.equal(L.cells[i].kind, 'rest', `${need - 1}년 뒤에는 아직 쉬는 땅`);
  L = step(L, [], 0).land;
  assert.equal(L.cells[i].kind, 'forest', `${need}년 뒤 어린 숲`);
  assert.equal(stageOf(L.cells[i]), 'young');
  for (let k = 0; k < 10; k++) L = step(L, [], 0).land;
  assert.equal(stageOf(L.cells[i]), 'mature', '더 지나면 다 자란 숲');
});

test('덜 쉰 땅을 다시 태우면 3년 뒤 황폐한 땅이 된다', () => {
  let L = createLand();
  const i = firstForest(L).i;
  for (let k = 0; k < 3; k++) L = step(L, k === 0 ? [i] : [], 0).land;
  assert.equal(L.cells[i].kind, 'rest');
  assert.ok(canBurn(L.cells[i]) && willBarren(L.cells[i]));
  for (let k = 0; k < 3; k++) L = step(L, k === 0 ? [i] : [], 0).land;
  assert.equal(L.cells[i].kind, 'barren');
  for (let k = 0; k < 20; k++) L = step(L, [], 0).land;
  assert.equal(L.cells[i].kind, 'barren', '황폐한 땅은 오래 그대로');
  assert.ok(!canBurn(L.cells[i]), '황폐한 땅은 태울 수 없다');
});

test('마을과 밭은 태울 수 없고, 다음 해 예상 수확은 실제 수확과 같다', () => {
  const L = createLand();
  const v = [...VILLAGE][0];
  assert.ok(!canBurn(L.cells[v]));
  const pick = autoPick(L, POP.mid);
  const r = step(L, [...pick, v], POP.mid);
  assert.equal(r.land.cells[v].kind, 'village');
  assert.ok(near(expectedHarvest(L, pick), r.report.harvest, 1e-3));
  assert.ok(r.report.harvest >= POP.mid, '스스로 고르면 필요한 만큼 고른다');
  const L2 = r.land;
  const pick2 = autoPick(L2, POP.mid);
  assert.ok(near(expectedHarvest(L2, pick2), step(L2, pick2, POP.mid).report.harvest, 1e-3));
  assert.ok(pick2.every((i) => canBurn(L2.cells[i])));
});

test('인구별 30년 뒤 숲 넓이: 적음 > 보통 > 많음, 많음은 황폐한 땅이 생긴다', () => {
  const f = {}, b = {};
  for (const [k, p] of Object.entries(POP)) {
    const L = runAuto(createLand(), p, 30);
    f[k] = forestCount(L); b[k] = barrenCount(L);
  }
  assert.ok(f.few > f.mid && f.mid > f.many, JSON.stringify(f));
  assert.equal(b.few, 0);
  assert.equal(b.mid, 0);
  assert.ok(b.many > 0, JSON.stringify(b));
});

test('플랜테이션: 왼쪽 구역은 한 작물 농장이 되고 숲으로 돌아오지 않는다', () => {
  let L = toPlantation(runAuto(createLand(), POP.mid, 6));
  assert.equal(plantationCount(L), PLANT_COLS * ROWS);
  assert.ok(L.cells.filter((x) => x.c < PLANT_COLS).every((x) => x.kind === 'plantation'));
  assert.ok(!canBurn(L.cells[0]));
  const r = step(L, autoPick(L, POP.mid), POP.mid);
  assert.equal(r.report.export, PLANT_COLS * ROWS, '수출 작물은 해마다 같은 칸에서');
  L = runAuto(r.land, POP.mid, 30);
  assert.equal(plantationCount(L), PLANT_COLS * ROWS, '30년 뒤에도 농장 그대로');
  assert.equal(fieldCount(L) >= 0, true);
});

test('견주기: 같은 인구라도 플랜테이션 구역이 있으면 숲이 더 적고, 마을 식량은 화전 밭에서 따로 얻는다', () => {
  const L = runAuto(createLand(), POP.mid, 8);
  const c = compareFutures(L, POP.mid);
  assert.ok(c.plantation.forest < c.swidden.forest, JSON.stringify(c));
  assert.equal(c.swidden.exportCells, 0);
  assert.equal(c.plantation.exportCells, PLANT_COLS * ROWS);
  assert.ok(c.plantation.foodAvg >= POP.mid * 0.95 && c.swidden.foodAvg >= POP.mid * 0.95, '두 경우 모두 화전 밭으로 식량을 채운다');
});

test('60년까지 넘겨도 오류 없이 돈다', () => {
  for (const p of Object.values(POP)) {
    const L = runAuto(createLand(), p, MAX_YEARS);
    assert.equal(L.history.length, MAX_YEARS);
    assert.ok(L.history.every((h) => Number.isFinite(h.harvest) && h.forest >= 0));
  }
});

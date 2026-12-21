// tests/t1-u3-climate-house/model.test.mjs: 기후에 맞는 집 짓기 규칙과 집 값
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PARTS, PART_IDS, CLIMATES, PRESETS, judge, answerFor, keyParts, choiceToHouse, climateToHouse, regionOf,
  describeHouse, isTent, usedParts,
} from '../../sims/t1-u3-climate-house/model.js';

test('기후 카드 다섯 장, 교과서 54쪽의 다섯 집', () => {
  assert.deepEqual(CLIMATES.map((c) => c.id), ['tropical', 'dry', 'temperate', 'cold', 'polar']);
  for (const c of CLIMATES) assert.ok(c.text.length > 20 && c.lines.length >= 2);
});

test('다섯 기후 카드의 교과서 조합(정답)', () => {
  assert.deepEqual(answerFor('tropical'), { roof: 'steep', floor: 'raised', window: 'many', wall: 'wood' });
  assert.deepEqual(answerFor('dry'), { roof: 'flat', floor: null, window: 'small', wall: 'mud' });
  assert.deepEqual(answerFor('temperate'), { roof: 'steep', floor: 'ondol', window: 'many', wall: 'hanok' });
  assert.deepEqual(answerFor('cold'), { roof: null, floor: null, window: null, wall: 'log' });
  assert.deepEqual(answerFor('polar'), { roof: null, floor: null, window: null, wall: 'hide' });
});

test('정답 조합이면 allOk, 근거 없는 부분은 무엇을 골라도 괜찮다', () => {
  for (const c of CLIMATES) {
    const a = answerFor(c.id);
    const choice = Object.fromEntries(PART_IDS.map((p) => [p, a[p] ?? PARTS.find((x) => x.id === p).opts[0][0]]));
    const j = judge(c.id, choice);
    assert.equal(j.allOk, true, c.id);
    assert.equal(j.ok, keyParts(c.id).length);
    assert.equal(j.need, keyParts(c.id).length);
  }
});

test('모든 기후, 모든 부분, 모든 고른 것에 상태와 까닭이 있다', () => {
  for (const c of CLIMATES) for (const part of PARTS) for (const [opt] of part.opts) {
    const choice = { roof: 'gentle', floor: 'ground', window: 'mid', wall: 'wood', [part.id]: opt };
    if (isTent(choice) && part.id !== 'wall') continue;
    const r = judge(c.id, choice).parts.find((x) => x.part === part.id);
    assert.ok(['ok', 'bad', 'free'].includes(r.s), `${c.id} ${part.id} ${opt}`);
    assert.ok(r.why.length > 8);
    assert.ok(!/[·—]/.test(r.why), '가운데 점, 긴 대시 금지');
  }
});

test('틀린 조합은 allOk 가 아니고 틀린 부분을 짚는다', () => {
  const j = judge('tropical', { roof: 'flat', floor: 'ground', window: 'small', wall: 'mud' });
  assert.equal(j.allOk, false);
  assert.equal(j.ok, 0);
  assert.deepEqual(j.parts.map((p) => p.s), ['bad', 'bad', 'bad', 'bad']);
  const d = judge('dry', { roof: 'flat', floor: 'raised', window: 'many', wall: 'mud' });
  assert.equal(d.ok, 2);
  assert.equal(d.parts.find((p) => p.part === 'floor').s, 'free');
});

test('고르지 않은 부분은 missing, 가죽 텐트는 벽만 고르면 된다', () => {
  const j = judge('polar', { roof: null, floor: null, window: null, wall: 'hide' });
  assert.deepEqual(j.missing, []);
  assert.equal(j.allOk, true);
  assert.deepEqual(usedParts({ wall: 'hide' }), ['wall']);
  const m = judge('cold', { roof: 'steep', floor: null, window: null, wall: 'log' });
  assert.deepEqual(m.missing, ['floor', 'window']);
  assert.equal(m.allOk, false);
  // 열대에서 텐트: 지붕, 바닥, 창을 맞출 수 없어 틀림
  const t = judge('tropical', { roof: null, floor: null, window: null, wall: 'hide' });
  assert.equal(t.ok, 0);
  assert.equal(t.parts.filter((p) => p.s === 'bad').length, 4);
});

test('고른 부분 → 집 값', () => {
  const h = choiceToHouse({ roof: 'steep', floor: 'raised', window: 'many', wall: 'wood' });
  assert.deepEqual([h.type, h.pitch, h.lift, h.win, h.ondol], ['wood', 1, 1, 1, false]);
  const f = choiceToHouse({ roof: 'flat', floor: 'ondol', window: 'small', wall: 'mud' });
  assert.ok(f.pitch === 0 && f.ondol && f.win < 0.2 && f.wallT === 1);
  assert.equal(choiceToHouse({ wall: 'hide' }).type, 'tent');
  assert.equal(choiceToHouse({}).type, 'plain');
});

test('기후 바꿔 보기: 다섯 집 자리가 교과서 기후로 간다', () => {
  for (const [id, { t, p }] of Object.entries(PRESETS)) assert.equal(regionOf(t, p), id);
  const TYPE = { polar: 'tent', cold: 'log', temperate: 'hanok', tropical: 'wood', dry: 'mud' };
  for (const [id, { t, p }] of Object.entries(PRESETS)) assert.equal(climateToHouse(t, p).type, TYPE[id]);
});

test('비가 많을수록 지붕이 급하고 처마가 길다(89쪽), 덥고 습할수록 바닥이 뜨고 창이 크다(54쪽)', () => {
  const a = climateToHouse(0.6, 0.35), b = climateToHouse(0.6, 0.95);
  assert.ok(b.pitch >= a.pitch && b.eaves > a.eaves);
  const c = climateToHouse(0.75, 0.6), d = climateToHouse(1, 1);
  assert.equal(c.type, 'wood'); assert.equal(d.type, 'wood');
  assert.ok(d.lift > c.lift && d.win >= c.win);
  const dry = climateToHouse(0.9, 0.05);
  assert.ok(dry.pitch === 0 && dry.win < 0.3 && dry.wallT > 0.9);
  for (let t = 0; t <= 1; t += 0.05) for (let p = 0; p <= 1; p += 0.05) {
    const hp = climateToHouse(t, p);
    for (const k of ['pitch', 'eaves', 'lift', 'win', 'wallT']) assert.ok(hp[k] >= 0 && hp[k] <= 1, `${k} ${t} ${p}`);
  }
});

test('같은 값이면 같은 결과, 읽는 말이 있다', () => {
  assert.deepEqual(climateToHouse(0.33, 0.71), climateToHouse(0.33, 0.71));
  const w = describeHouse(climateToHouse(0.92, 0.92));
  assert.equal(w.roof, '급해요'); assert.equal(w.floor, '높이 띄웠어요'); assert.equal(w.window, '크고 많아요');
  assert.equal(describeHouse(climateToHouse(0.88, 0.08)).roof, '평평해요');
});

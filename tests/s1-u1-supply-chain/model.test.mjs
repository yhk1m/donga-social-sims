// © 2026 김용현
// 공급망 끊기 모형 시험: node --test tests/s1-u1-supply-chain/model.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARTS, EVENTS, BACKUPS, outcome, iGa, eulReul } from '../../sims/s1-u1-supply-chain/model.js';

const ALL = PARTS.map((p) => p.id);

test('교과서 부품 10개와 생산지', () => {
  const m = Object.fromEntries(PARTS.map((p) => [p.name, p.country]));
  assert.deepEqual(m, {
    유리: '프랑스', 에어컨: '일본', 에어백: '이탈리아', 오디오: '독일', 운전대: '미국',
    '전선 묶음': '중국', 범퍼: '중국', 타이어: '대한민국', '사이드 미러': '프랑스', 반도체: '미국',
  });
});

test('사건은 부품마다 하나씩 10개, 교과서 사건은 3개', () => {
  assert.equal(EVENTS.length, 10);
  assert.deepEqual(new Set(EVENTS.map((e) => e.part)), new Set(ALL));
  assert.deepEqual(EVENTS.filter((e) => e.book).map((e) => e.part).sort(), ['chip', 'glass', 'wire']);
  for (const p of PARTS) assert.ok(BACKUPS[p.id], `${p.name} 대신 보낼 나라`);
});

test('처음에는 부품이 하나도 없어 완성되지 않는다', () => {
  const r = outcome();
  assert.equal(r.kind, 'idle');
  assert.equal(r.have, 0);
  assert.equal(r.built, false);
});

test('부품이 오는 중이면 coming, 다 오면 완성', () => {
  assert.equal(outcome({ arrived: ['tire', 'aircon'] }).kind, 'coming');
  assert.equal(outcome({ arrived: ['tire', 'aircon'] }).have, 2);
  const r = outcome({ arrived: ALL });
  assert.equal(r.kind, 'ok');
  assert.equal(r.built, true);
});

test('사건 하나면 9개, 두 개면 8개, 늦어지는 주는 가장 긴 것', () => {
  const a = outcome({ arrived: ALL, cut: ['texas'] });
  assert.equal(a.kind, 'cut');
  assert.equal(a.have, 9);
  assert.equal(a.delayWeeks, 6);
  const b = outcome({ arrived: ALL, cut: ['gas', 'lockdown'] });
  assert.equal(b.have, 8);
  assert.equal(b.delayWeeks, 4);
  assert.deepEqual(b.missing.map((p) => p.id).sort(), ['glass', 'wire']);
});

test('부품이 다 오기 전에 사건이 나도 못 만든다', () => {
  assert.equal(outcome({ arrived: ['tire'], cut: ['fire'] }).kind, 'cut');
});

test('다른 나라에서도 받으면 다시 완성', () => {
  const r = outcome({ arrived: ALL, cut: ['texas', 'quake'], backup: true });
  assert.equal(r.kind, 'backup');
  assert.equal(r.have, 10);
  assert.equal(r.delayWeeks, 0);
  assert.equal(outcome({ arrived: ['tire'], cut: ['texas'], backup: true }).kind, 'coming', '나머지 부품이 아직 오는 중');
});

test('없는 사건은 오류', () => {
  assert.throws(() => outcome({ cut: ['nope'] }));
});

test('조사 고르기', () => {
  assert.equal(iGa('반도체'), '반도체가');
  assert.equal(iGa('전선 묶음'), '전선 묶음이');
  assert.equal(eulReul('유리'), '유리를');
  assert.equal(eulReul('전선 묶음'), '전선 묶음을');
});

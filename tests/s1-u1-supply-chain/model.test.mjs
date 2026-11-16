// © 2026 김용현
// 공급망 끊기 모형 시험: node --test tests/s1-u1-supply-chain/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARTS, EVENTS, BACKUPS, outcome, iGa, eulReul } from '../../sims/s1-u1-supply-chain/model.js';

test('교과서 부품 10개와 생산지', () => {
  const m = Object.fromEntries(PARTS.map((p) => [p.name, p.country]));
  assert.deepEqual(m, {
    유리: '프랑스', 에어컨: '일본', 에어백: '이탈리아', 오디오: '독일', 운전대: '미국',
    '전선 묶음': '중국', 범퍼: '중국', 타이어: '대한민국', '사이드 미러': '프랑스', 반도체: '미국',
  });
  for (const e of EVENTS) {
    assert.equal(PARTS.find((p) => p.id === e.part).iso, e.iso, `${e.id} 나라와 부품 생산지가 같아야 함`);
    assert.ok(BACKUPS[e.part], `${e.id} 부품을 대신 보낼 나라가 있어야 함`);
  }
});

test('사건이 없으면 부품 10개가 모두 와서 차를 만든다', () => {
  const r = outcome();
  assert.equal(r.kind, 'ok');
  assert.equal(r.have, 10);
  assert.equal(r.built, true);
  assert.equal(r.delayWeeks, 0);
});

test('사건이 나면 부품 하나가 빠져 차를 못 만들고 출고가 늦어진다', () => {
  for (const e of EVENTS) {
    const r = outcome(e.id);
    assert.equal(r.kind, 'cut');
    assert.equal(r.have, 9);
    assert.equal(r.built, false);
    assert.equal(r.part.id, e.part);
    assert.equal(r.delayWeeks, e.weeks);
  }
});

test('다른 나라에서도 받으면 다시 만든다', () => {
  const r = outcome('texas', true);
  assert.equal(r.kind, 'backup');
  assert.equal(r.built, true);
  assert.equal(r.have, 10);
  assert.equal(r.from.country, '대만');
  assert.equal(outcome(null, true).kind, 'ok', '사건이 없으면 받기 단추는 아무 일도 하지 않음');
});

test('없는 사건은 오류', () => {
  assert.throws(() => outcome('nope'));
});

test('조사 고르기', () => {
  assert.equal(iGa('반도체'), '반도체가');
  assert.equal(iGa('전선 묶음'), '전선 묶음이');
  assert.equal(eulReul('유리'), '유리를');
  assert.equal(eulReul('전선 묶음'), '전선 묶음을');
});

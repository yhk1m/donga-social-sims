// tests/t1-u3-wildfire/model.test.mjs — 산불 확산과 대응 모형: 땅, 같은 씨앗 같은 결과, 바람, 마른 정도, 장비, 100m
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLS, ROWS, KIND, FIRE, BAN_M, CELL_HA, STEP_MIN,
  createLand, canIgnite, inBan, ignite, step, runTo, simulate, summarize, spreadP, isNight, hourAt, fmtDuration, fmtClock, colOf, rowOf,
} from '../../sims/t1-u3-wildfire/model.js';

const L = createLand();
const SEEDS = Array.from({ length: 16 }, (_, k) => k + 1);
/** 24행에서 숲까지 거리가 [lo, hi] m 인 첫 밭 칸 */
function spotAt(lo, hi, row = 24) {
  for (let c = 0; c < COLS; c++) {
    const i = row * COLS + c;
    if (L.kind[i] === KIND.FIELD && L.distForest[i] >= lo && L.distForest[i] <= hi) return i;
  }
  throw new Error('칸 없음');
}
const NEAR = spotAt(0, 60);
const FAR = spotAt(300, 360);
const avg = (settings, maxSteps, key = 'ha') => SEEDS.reduce((a, seed) => a + (simulate(L, { ...settings, seed }, maxSteps)[key] ?? 0), 0) / SEEDS.length;

test('땅: 60 x 40 칸, 왼쪽 숲, 가운데 밭과 마을, 오른쪽 바다', () => {
  assert.equal(L.kind.length, COLS * ROWS);
  for (let r = 0; r < ROWS; r++) {
    assert.equal(L.kind[r * COLS], KIND.FOREST, `${r}행 맨 왼쪽은 숲`);
    assert.equal(L.kind[r * COLS + COLS - 1], KIND.WATER, `${r}행 맨 오른쪽은 바다`);
  }
  assert.ok(L.villageCells > 30);
  assert.ok([...L.kind].includes(KIND.ROAD));
  // 숲은 밭보다 높다
  const mean = (k) => { let s = 0, n = 0; for (let i = 0; i < L.kind.length; i++) if (L.kind[i] === k) { s += L.elev[i]; n++; } return s / n; };
  assert.ok(mean(KIND.FOREST) > mean(KIND.FIELD) + 300);
});

test('불씨는 밭에만, 숲에서 100m 안과 밖 밭이 모두 있다', () => {
  assert.ok(canIgnite(L, NEAR) && canIgnite(L, FAR));
  assert.equal(canIgnite(L, 0), false);                 // 숲
  assert.equal(canIgnite(L, COLS - 1), false);          // 바다
  assert.ok(inBan(L, NEAR) && !inBan(L, FAR));
  assert.ok(L.distForest[NEAR] <= BAN_M && L.distForest[FAR] > BAN_M);
  assert.throws(() => ignite(L, { spot: 0 }));
});

test('길과 물에는 불이 옮지 않는다', () => {
  const road = [...L.kind].indexOf(KIND.ROAD), water = [...L.kind].indexOf(KIND.WATER);
  const s = { wind: 'west', windK: 'strong', dry: 'dry', time: 'day' };
  assert.equal(spreadP(L, s, road - 1, road), 0);
  assert.equal(spreadP(L, s, water - 1, water), 0);
});

test('같은 설정, 같은 씨앗이면 같은 결과', () => {
  const st = { spot: NEAR, wind: 'west', windK: 'strong', dry: 'dry', time: 'night', cctv: true, seed: 9 };
  assert.deepEqual(simulate(L, st), simulate(L, st));
  const a = runTo(L, ignite(L, st), 30), b = runTo(L, ignite(L, st), 30);
  assert.deepEqual([...a.fire], [...b.fire]);
});

test('바람이 강할수록 같은 시간(2시간)에 탄 넓이가 크다', () => {
  for (const wind of ['west', 'east']) {
    const base = { spot: FAR, wind, dry: 'normal' };
    const none = avg({ ...base, windK: 'none' }, 12), weak = avg({ ...base, windK: 'weak' }, 12), strong = avg({ ...base, windK: 'strong' }, 12);
    assert.ok(none < weak && weak < strong, `${wind}: ${none} < ${weak} < ${strong}`);
  }
});

test('더 말랐을수록 같은 시간(2시간)에 탄 넓이가 크다', () => {
  for (const spot of [NEAR, FAR]) {
    const base = { spot, windK: 'weak', wind: 'west' };
    const m = avg({ ...base, dry: 'moist' }, 12), n = avg({ ...base, dry: 'normal' }, 12), d = avg({ ...base, dry: 'dry' }, 12);
    assert.ok(m < n && n < d, `${m} < ${n} < ${d}`);
  }
});

test('AI CCTV 를 켜면 발견까지 걸린 시간이 짧다(낮, 밤 모두)', () => {
  for (const time of ['day', 'night']) for (const seed of SEEDS.slice(0, 6)) {
    const base = { spot: NEAR, windK: 'weak', wind: 'west', dry: 'dry', time, seed };
    const off = simulate(L, base), on = simulate(L, { ...base, cctv: true });
    assert.ok(on.detectMin != null && off.detectMin != null);
    assert.ok(on.detectMin < off.detectMin, `${time} ${seed}: ${on.detectMin} < ${off.detectMin}`);
  }
});

test('장비를 모두 켜면 끝까지 탄 넓이가 평균으로 작다, 밤에는 드론 열화상 카메라만 켜도 작다', () => {
  const base = { spot: NEAR, windK: 'strong', wind: 'west', dry: 'dry' };
  assert.ok(avg({ ...base, cctv: true, drone: true }) < avg(base));
  assert.ok(avg({ ...base, time: 'night', drone: true }) < avg({ ...base, time: 'night' }));
});

test('숲에서 100m 안에서 태운 불이 100m 밖보다 평균으로 크게 번진다', () => {
  for (const dry of ['normal', 'dry']) {
    const base = { windK: 'none', dry, cctv: true };
    assert.ok(avg({ ...base, spot: NEAR }) > avg({ ...base, spot: FAR }) * 2, dry);
  }
});

test('한 걸음씩: 처음 불씨 한 칸, 시간이 흐르고, 끝나면 타는 칸이 없다', () => {
  const run = ignite(L, { spot: FAR, dry: 'normal' });
  assert.equal(run.fire[FAR], FIRE.BURNING);
  step(L, run);
  assert.equal(run.step, 1);
  runTo(L, run);
  assert.ok(run.done);
  assert.equal([...run.fire].filter((v) => v === FIRE.BURNING).length, 0);
  const r = summarize(L, run);
  assert.equal(r.ha, r.cells * CELL_HA);
  assert.equal(r.minutes, run.step * STEP_MIN);
});

test('시각과 글자', () => {
  assert.equal(hourAt({ time: 'day' }, 0), 13);
  assert.equal(isNight({ time: 'day' }, 0), false);
  assert.equal(isNight({ time: 'night' }, 0), true);
  assert.equal(isNight({ time: 'day' }, 6 * 6), true);   // 오후 1시 + 6시간 = 저녁 7시
  assert.equal(fmtDuration(200), '3시간 20분');
  assert.equal(fmtDuration(40), '40분');
  assert.equal(fmtClock(22.5), '오후 10시 30분');
  assert.equal(fmtClock(0), '오전 12시');
  assert.ok(colOf(61) === 1 && rowOf(61) === 1);
});

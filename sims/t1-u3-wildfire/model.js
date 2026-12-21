// © 2026 김용현
// 산불은 어떻게 번질까: 확산과 대응 (통합사회 1, 63쪽 역량 탐구 (나)). 화면과 떨어진 순수 함수만 둔다.
// 시험: tests/t1-u3-wildfire/model.test.mjs
//
// 땅: 위에서 본 가상 지역 60 x 40 칸, 한 칸 = 50m x 50m(0.25ha). 왼쪽 산지 숲, 가운데 밭과 마을, 오른쪽 바다.
//   바닷가 길(남북), 마을에서 바닷가로 가는 길(동서), 밭을 가로지르는 개울. 길과 물에는 불이 붙지 않는다.
// 확산: 한 걸음 = 10분. 타는 칸은 둘레 8칸에 걸음마다 확률 p 로 불을 옮긴다.
//   p = 연료 기본값 x 마른 정도 x 바람(옮겨 가는 방향과 바람 방향이 같을수록 큼) x 비탈(오르막일수록 큼) x (대각선 0.7)
//   불이 붙은 칸은 정해진 걸음 동안 타고(숲 4, 밭 2, 마을 3) 탄 자리가 된다.
// 발견: 불 난 넓이(타는 칸 + 탄 칸)가 기준을 넘으면 발견한다. 장비가 없으면 사람이 연기를 봐야 해서 기준이 크고(밤에는 더 큼),
//   AI CCTV(24시간 산불 감시)가 있으면 낮과 밤 모두 작은 불도 찾는다. 마을에 불이 닿으면 바로 발견한다.
// 진화: 발견 30분 뒤 진화대가 닿아 걸음마다 타는 칸 몇 개를 끈다(마을에 가까운 칸부터). 끄는 힘은 시간이 갈수록 커진다.
//   밤에는 불 가장자리를 찾기 어려워 힘이 줄고, 드론 열화상 카메라가 있으면 밤에도 낮만큼 끈다(교과서: 야간에도 확산과 이동 확인).
// 난수는 씨앗 고정(mulberry32). 같은 설정, 같은 씨앗이면 같은 결과.
// 수치는 원리를 보여 주려고 정한 값이다(교과서 수치 아님). 화면의 「자료 출처」에 밝힌다.

export const COLS = 60;
export const ROWS = 40;
export const CELL_M = 50;          // 한 칸 변(m)
export const CELL_HA = 0.25;       // 한 칸 넓이(ha)
export const STEP_MIN = 10;        // 한 걸음(분)
export const MAX_STEPS = 72 * 6;   // 72시간이면 멈춘다
export const SEED = 2023;

export const KIND = { FOREST: 0, FIELD: 1, VILLAGE: 2, ROAD: 3, WATER: 4 };
export const FIRE = { NONE: 0, BURNING: 1, BURNT: 2 };

export const FUEL = [0.2, 0.12, 0.09, 0, 0];      // 칸 종류별 기본 확률
export const BURN_STEPS = [4, 2, 3, 0, 0];        // 칸 종류별 타는 걸음
export const DRY = { moist: 0.45, normal: 1, dry: 1.55 };
export const WIND_K = { none: 0, weak: 0.8, strong: 1.6 };
export const WIND_UP = 1.6;     // 바람 부는 쪽으로는 1 + 1.6 x 세기 x cos 배
export const WIND_BACK = 0.45;  // 거슬러서는 1 - 0.45 x 세기 x |cos| 배(가장 작아도 0.25배)
export const JUMP = 0.3;        // 바람이 불면 바람 부는 쪽 두 칸 앞에도 불똥이 옮을 수 있다(바로 옆 확률의 0.3 x 세기/1.6 배)
export const WIND_TO = { west: [1, 0], north: [0, 1], east: [-1, 0], south: [0, -1] };   // 불어오는 쪽 → 부는 방향(열, 행)
export const START_HOUR = { day: 13, night: 22 };
export const DETECT = { none: { day: 40, night: 110 }, cctv: { day: 3, night: 3 } };   // 발견하는 불 넓이(칸)
export const ARRIVE_STEPS = 3;                    // 발견 뒤 진화대가 닿기까지(30분)
export const SUPPRESS = { base: 1, grow: 0.5, max: 30, night: 0.4, drone: 1.25 };
export const BAN_M = 100;                         // 산림으로부터 100m 이내 소각 전면 금지(교과서 63쪽)

/** 씨앗 고정 난수 (mulberry32) */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const idx = (c, r) => r * COLS + c;
export const colOf = (i) => i % COLS;
export const rowOf = (i) => Math.floor(i / COLS);

/** 숲 가장자리 열(행마다 들쭉날쭉) */
export const forestEdge = (r) => Math.round(24 + 3 * Math.sin(r / 5 + 1) + 1.6 * Math.sin(r / 2.3));
/** 바다가 시작하는 열 */
export const coastCol = (r) => Math.round(53 + 1.4 * Math.sin(r / 6 + 0.5));
/** 개울이 지나는 행 */
const streamRow = (c) => Math.round(33 + 1.5 * Math.sin(c / 4));
export const VILLAGE_C = { c: 40, r: 17 };

/** 땅 만들기 (늘 같은 땅) */
export function createLand() {
  const n = COLS * ROWS;
  const kind = new Uint8Array(n);
  const elev = new Float32Array(n);
  for (let r = 0; r < ROWS; r++) {
    const edge = forestEdge(r), coast = coastCol(r);
    for (let c = 0; c < COLS; c++) {
      const i = idx(c, r);
      let k;
      if (c >= coast) k = KIND.WATER;
      else if (c === coast - 2) k = KIND.ROAD;
      else if (c < edge) k = KIND.FOREST;
      else k = KIND.FIELD;
      if (k === KIND.FIELD) {
        const dx = (c - VILLAGE_C.c) / 4.6, dy = (r - VILLAGE_C.r) / 3.9;
        if (dx * dx + dy * dy <= 1) k = KIND.VILLAGE;
        else if (r === VILLAGE_C.r && c > VILLAGE_C.c && c < coast - 2) k = KIND.ROAD;   // 마을에서 바닷가 길로
        else if (Math.abs(r - streamRow(c)) === 0) k = KIND.WATER;                        // 개울
      }
      kind[i] = k;
      if (c < edge) {
        // 산지: 서쪽으로 갈수록 높고 능선이 굽이친다(최고 약 1,000m)
        const base = ((edge - c) / edge) * 820;
        elev[i] = 60 + base + 110 * Math.sin(r / 4.2 + c / 6) * Math.min(1, (edge - c) / 6);
      } else if (c < coast) {
        elev[i] = Math.max(2, 4 + (coast - c) * 2.4);
      } else elev[i] = 0;
    }
  }
  // 숲까지 거리(m): 숲이 아닌 칸에서 가장 가까운 숲 칸 가운데까지
  const forestCells = [];
  for (let i = 0; i < n; i++) if (kind[i] === KIND.FOREST) forestCells.push(i);
  const distForest = new Float32Array(n);
  const edgeCells = forestCells.filter((i) => {
    const c = colOf(i), r = rowOf(i);
    return c + 1 < COLS && kind[idx(c + 1, r)] !== KIND.FOREST;
  });
  for (let i = 0; i < n; i++) {
    if (kind[i] === KIND.FOREST) continue;
    const c = colOf(i), r = rowOf(i);
    let best = Infinity;
    for (const j of edgeCells) {
      const d = Math.hypot(colOf(j) - c, rowOf(j) - r);
      if (d < best) best = d;
    }
    distForest[i] = best * CELL_M;
  }
  // 마을 가운데까지 거리(칸): 진화대가 마을에 가까운 불부터 끈다
  const distVillage = new Float32Array(n);
  for (let i = 0; i < n; i++) distVillage[i] = Math.hypot(colOf(i) - VILLAGE_C.c, rowOf(i) - VILLAGE_C.r);
  let villageCells = 0;
  for (let i = 0; i < n; i++) if (kind[i] === KIND.VILLAGE) villageCells++;
  return { kind, elev, distForest, distVillage, villageCells };
}

/** 불씨를 놓을 수 있는 칸: 밭만 (밭에서 쓰레기를 태운 곳) */
export const canIgnite = (land, i) => i >= 0 && i < COLS * ROWS && land.kind[i] === KIND.FIELD;
/** 숲에서 100m 안인 밭 */
export const inBan = (land, i) => land.kind[i] === KIND.FIELD && land.distForest[i] <= BAN_M;

export const DEFAULTS = { wind: 'west', windK: 'none', dry: 'normal', time: 'day', cctv: false, drone: false, spot: -1, seed: SEED };

/** 지금 시각(0~24시) */
export const hourAt = (s, step) => (START_HOUR[s.time] + (step * STEP_MIN) / 60) % 24;
export const isNight = (s, step) => { const hh = hourAt(s, step); return hh >= 19 || hh < 6; };

/** 칸 a 에서 이웃 b 로 불이 옮을 확률(한 걸음) */
export function spreadP(land, s, a, b) {
  const kb = land.kind[b];
  const base = FUEL[kb];
  if (!base) return 0;
  const dc = colOf(b) - colOf(a), dr = rowOf(b) - rowOf(a);
  const diag = dc !== 0 && dr !== 0;
  const len = Math.hypot(dc, dr);
  let wind = 1;
  const wk = WIND_K[s.windK] || 0;
  if (wk) {
    const [wx, wy] = WIND_TO[s.wind];
    const cos = (dc * wx + dr * wy) / len;
    wind = cos >= 0 ? 1 + WIND_UP * wk * cos : Math.max(0.25, 1 + WIND_BACK * wk * cos);
  }
  const slope = (land.elev[b] - land.elev[a]) / (CELL_M * len);
  const slopeF = Math.min(2, Math.max(0.6, 1 + 1.4 * slope));
  const p = base * DRY[s.dry] * wind * slopeF * (diag ? 0.7 : 1);
  return Math.min(0.95, p);
}

/** 불씨 놓기: 진행 상태 만들기 */
export function ignite(land, settings) {
  const s = { ...DEFAULTS, ...settings };
  if (!canIgnite(land, s.spot)) throw new Error('불씨는 밭에만 놓을 수 있어요');
  const n = COLS * ROWS;
  const fire = new Uint8Array(n);
  const left = new Uint8Array(n);
  fire[s.spot] = FIRE.BURNING;
  left[s.spot] = BURN_STEPS[land.kind[s.spot]];
  return {
    s, fire, left, ext: new Uint8Array(n), step: 0, rs: (s.seed >>> 0) || 1,
    detectedAt: null, detectedBy: null, arriveAt: null, capAcc: 0, done: false, timedOut: false,
    burning: 1, burnt: 0,
  };
}

function nextRand(run) {
  // run.rs 에 난수 상태를 두어(복사해도 이어지게) 같은 씨앗이면 같은 수열
  run.rs = (run.rs + 0x6d2b79f5) >>> 0;
  let t = Math.imul(run.rs ^ (run.rs >>> 15), 1 | run.rs);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** 지금 불 난 넓이(칸) */
export const fireArea = (run) => run.burning + run.burnt;

/** 10분 한 걸음 나아가기 (run 을 고친다) */
export function step(land, run) {
  if (run.done) return run;
  const { s, fire, left } = run;
  const n = COLS * ROWS;
  const night = isNight(s, run.step);
  // 1. 번지기
  const newly = [];
  for (let i = 0; i < n; i++) {
    if (fire[i] !== FIRE.BURNING) continue;
    const c = colOf(i), r = rowOf(i);
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dc && !dr) continue;
      const cc = c + dc, rr = r + dr;
      if (cc < 0 || cc >= COLS || rr < 0 || rr >= ROWS) continue;
      const j = idx(cc, rr);
      if (fire[j] !== FIRE.NONE) continue;
      const p = spreadP(land, s, i, j);
      if (p > 0 && nextRand(run) < p) newly.push(j);
    }
    const wk = WIND_K[s.windK] || 0;
    if (wk) {
      const [wx, wy] = WIND_TO[s.wind];
      const cc = c + 2 * wx, rr = r + 2 * wy;
      if (cc >= 0 && cc < COLS && rr >= 0 && rr < ROWS) {
        const j = idx(cc, rr);
        if (fire[j] === FIRE.NONE) {
          const p = spreadP(land, s, i, j) * JUMP * (wk / WIND_K.strong);
          if (p > 0 && nextRand(run) < p) newly.push(j);
        }
      }
    }
  }
  // 2. 타는 칸은 줄고 다 타면 탄 자리
  for (let i = 0; i < n; i++) {
    if (fire[i] !== FIRE.BURNING) continue;
    left[i] -= 1;
    if (left[i] <= 0) { fire[i] = FIRE.BURNT; run.burning--; run.burnt++; }
  }
  for (const j of newly) {
    if (fire[j] !== FIRE.NONE) continue;
    fire[j] = FIRE.BURNING; left[j] = BURN_STEPS[land.kind[j]]; run.burning++;
  }
  run.step += 1;
  // 3. 발견
  if (run.detectedAt == null && run.burning > 0) {
    const by = s.cctv ? 'cctv' : 'none';
    const need = DETECT[by][isNight(s, run.step) ? 'night' : 'day'];
    let hitVillage = false;
    for (const j of newly) if (land.kind[j] === KIND.VILLAGE) { hitVillage = true; break; }
    if (fireArea(run) >= need) { run.detectedAt = run.step; run.detectedBy = by; }
    else if (hitVillage) { run.detectedAt = run.step; run.detectedBy = 'village'; }
    if (run.detectedAt != null) run.arriveAt = run.detectedAt + ARRIVE_STEPS;
  }
  // 4. 진화
  if (run.arriveAt != null && run.step > run.arriveAt && run.burning > 0) {
    const nightNow = isNight(s, run.step);
    let cap = Math.min(SUPPRESS.max, SUPPRESS.base + SUPPRESS.grow * (run.step - run.arriveAt));
    if (nightNow && !s.drone) cap *= SUPPRESS.night;
    if (s.drone) cap *= SUPPRESS.drone;
    run.capAcc += cap;
    let k = Math.floor(run.capAcc);
    run.capAcc -= k;
    if (k > 0) {
      const list = [];
      for (let i = 0; i < n; i++) if (fire[i] === FIRE.BURNING) list.push(i);
      list.sort((a, b) => land.distVillage[a] - land.distVillage[b] || a - b);
      for (const i of list.slice(0, k)) { fire[i] = FIRE.BURNT; left[i] = 0; run.ext[i] = 1; run.burning--; run.burnt++; }
    }
  }
  void night;
  if (run.burning <= 0) run.done = true;
  else if (run.step >= MAX_STEPS) { run.done = true; run.timedOut = true; }
  return run;
}

/** 끝까지 (또는 maxSteps 걸음까지) 돌리기 */
export function runTo(land, run, maxSteps = Infinity) {
  while (!run.done && run.step < maxSteps) step(land, run);
  return run;
}

/** 결과 요약 */
export function summarize(land, run) {
  let forest = 0, field = 0, village = 0;
  for (let i = 0; i < run.fire.length; i++) {
    if (run.fire[i] === FIRE.NONE) continue;
    const k = land.kind[i];
    if (k === KIND.FOREST) forest++; else if (k === KIND.FIELD) field++; else if (k === KIND.VILLAGE) village++;
  }
  const cells = fireArea(run);
  return {
    minutes: run.step * STEP_MIN,
    cells, ha: cells * CELL_HA, forest, field, village,
    detectMin: run.detectedAt == null ? null : run.detectedAt * STEP_MIN,
    detectedBy: run.detectedBy,
    done: run.done, timedOut: run.timedOut,
  };
}

/** 설정 하나로 끝까지 돌린 결과(시험, 견주기용) */
export function simulate(land, settings, maxSteps = Infinity) {
  const run = runTo(land, ignite(land, settings), maxSteps);
  return summarize(land, run);
}

/** 분을 "3시간 20분" 꼴로 */
export function fmtDuration(min) {
  const hh = Math.floor(min / 60), mm = Math.round(min % 60);
  if (!hh) return `${mm}분`;
  return mm ? `${hh}시간 ${mm}분` : `${hh}시간`;
}
/** 시각을 "오후 3시 20분" 꼴로 */
export function fmtClock(hour) {
  const hh = Math.floor(hour), mm = Math.round((hour - hh) * 60) % 60;
  const ap = hh < 12 ? '오전' : '오후';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${ap} ${h12}시${mm ? ` ${mm}분` : ''}`;
}

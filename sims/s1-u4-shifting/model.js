// © 2026 김용현
// 이동식 화전 농업 모형 (사회 ① 68쪽). 화면과 떨어진 순수 함수만 둔다. 시험: tests/s1-u4-shifting/model.test.mjs
//
// 땅은 12 x 8 칸, 가운데 2 x 2 칸은 마을. 칸마다 땅심 h(0~1)를 둔다.
//   숲: h 0.5 이상(0.85 이상이면 다 자란 숲). 쉬는 땅: h 0.5 아래(풀과 덤불이 자라며 회복 중).
//   태우면 밭이 되고, 태울 때의 땅심 h0 로 3년 농사짓는다. 수확 = YMAX x h0 x (1년째 1, 2년째 0.65, 3년째 0.35).
//   3년이 지나면 밭을 버린다. 땅심은 h0 x 0.3 으로 떨어지고 쉬는 땅이 되어 해마다 0.05씩 회복한다.
//   이때 땅심이 0.15 아래로 떨어지면(덜 쉰 땅, 곧 h0 가 0.5 아래인 쉬는 땅을 태운 경우) 황폐한 땅이 된다.
//   황폐한 땅은 40년이 지나야 쉬는 땅으로 돌아온다(시뮬레이션 60년 안에서는 거의 그대로).
//   플랜테이션 칸은 한 작물(카카오) 농장이라 숲으로 돌아오지 않고, 거둔 것은 수출용이라 마을 식량에 넣지 않는다.
// 수치는 원리를 보여 주려고 정한 값이다(교과서 수치 아님). 화면의 「자료 출처」에 밝힌다.

export const COLS = 12;
export const ROWS = 8;
export const YMAX = 5;                       // 다 자란 숲을 태운 밭 한 칸의 첫해 수확(명분)
export const YEAR_FACTOR = [1, 0.65, 0.35];  // 1년째, 2년째, 3년째
export const FARM_YEARS = YEAR_FACTOR.length;
export const DEPLETE = 0.3;                  // 3년 농사 뒤 남는 땅심 비율
export const RECOVER = 0.05;                 // 쉬는 땅, 숲이 해마다 되찾는 땅심
export const FOREST_H = 0.5;                 // 이 땅심부터 숲(어린 숲)
export const MATURE_H = 0.85;                // 이 땅심부터 다 자란 숲
export const BARREN_BELOW = 0.15;            // 버린 밭의 땅심이 이보다 낮으면 황폐한 땅
export const BARREN_YEARS = 40;              // 황폐한 땅이 쉬는 땅으로 돌아오는 햇수
export const MAX_YEARS = 60;
export const POP = { few: 20, mid: 40, many: 70 };
export const PLANT_COLS = 4;                 // 플랜테이션 구역: 왼쪽 4열(32칸)
export const VILLAGE = new Set([[5, 3], [6, 3], [5, 4], [6, 4]].map(([c, r]) => r * COLS + c));
export const VILLAGE_CENTER = { c: 6, r: 4 };   // 칸 모서리 좌표(5~6열, 3~4행 한가운데)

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

const round = (x, d = 1e6) => Math.round(x * d) / d;

/** 처음 땅: 마을 둘레 모두 다 자란 숲(땅심 0.88~1, 씨앗 고정) */
export function createLand(seed = 68) {
  const R = rng(seed);
  const cells = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      if (VILLAGE.has(i)) cells.push({ i, c, r, kind: 'village', h: 0, h0: 0, year: 0, t: 0 });
      else cells.push({ i, c, r, kind: 'forest', h: round(0.88 + 0.12 * R()), h0: 0, year: 0, t: 0 });
    }
  }
  return { cells, year: 0, history: [], plantation: false };
}

export const cloneLand = (land) => ({ ...land, cells: land.cells.map((x) => ({ ...x })), history: land.history.slice() });

/** 그림에 쓰는 칸 단계 */
export function stageOf(cell) {
  switch (cell.kind) {
    case 'forest': return cell.h >= MATURE_H ? 'mature' : 'young';
    case 'rest': return 'rest';
    case 'field': return `field${cell.year}`;
    default: return cell.kind;   // barren, plantation, village
  }
}

export const canBurn = (cell) => cell.kind === 'forest' || cell.kind === 'rest';
/** 이 칸을 태우면 3년 농사 뒤 황폐해지는가 */
export const willBarren = (cell) => canBurn(cell) && cell.h * DEPLETE < BARREN_BELOW;
/** 이 칸을 올해 태우면 첫해 수확 */
export const firstYield = (cell) => YMAX * cell.h * YEAR_FACTOR[0];
const fieldYield = (cell) => YMAX * cell.h0 * YEAR_FACTOR[cell.year - 1];

/** 다음 해에 거둘 양: 지금 밭(다음 해 차례) + 새로 태울 칸 */
export function expectedHarvest(land, burn = []) {
  const set = new Set(burn);
  let sum = 0;
  for (const x of land.cells) {
    if (x.kind === 'field') sum += fieldYield(x);
    else if (set.has(x.i) && canBurn(x)) sum += firstYield(x);
  }
  return round(sum, 1e3);
}

const dist = (x) => Math.hypot(x.c + 0.5 - VILLAGE_CENTER.c, x.r + 0.5 - VILLAGE_CENTER.r);

/** 마을 사람들이 스스로 고르기: 필요한 식량이 찰 때까지 땅심 높은 칸부터, 같으면 마을에서 가까운 칸부터 */
export function autoPick(land, need, already = []) {
  const picked = already.filter((i) => canBurn(land.cells[i]));
  let exp = expectedHarvest(land, picked);
  if (exp >= need) return picked;
  const taken = new Set(picked);
  const cand = land.cells.filter((x) => canBurn(x) && !taken.has(x.i))
    .sort((a, b) => Math.round(b.h * 20) - Math.round(a.h * 20) || dist(a) - dist(b) || a.i - b.i);
  for (const x of cand) {
    if (exp >= need) break;
    picked.push(x.i);
    exp += firstYield(x);
  }
  return picked;
}

export const countKind = (land, pred) => land.cells.filter(pred).length;
export const forestCount = (land) => countKind(land, (x) => x.kind === 'forest');
export const matureCount = (land) => countKind(land, (x) => x.kind === 'forest' && x.h >= MATURE_H);
export const barrenCount = (land) => countKind(land, (x) => x.kind === 'barren');
export const plantationCount = (land) => countKind(land, (x) => x.kind === 'plantation');
export const fieldCount = (land) => countKind(land, (x) => x.kind === 'field');
export const restCount = (land) => countKind(land, (x) => x.kind === 'rest');

/**
 * 한 해 넘기기. burn: 올해 태울 칸 번호들, pop: 마을 사람 수.
 * 돌려줌: { land: 새 땅, report: { year, harvest, need, burned, abandoned, barrenNew, regrown, export } }
 */
export function step(land, burn, pop) {
  const L = cloneLand(land);
  const burned = [];
  for (const i of new Set(burn)) {
    const x = L.cells[i];
    if (!x || !canBurn(x)) continue;
    Object.assign(x, { kind: 'field', h0: x.h, year: 1, t: 0 });
    burned.push(i);
  }
  let harvest = 0;
  for (const x of L.cells) if (x.kind === 'field') harvest += fieldYield(x);
  harvest = round(harvest, 1e3);
  const exportCells = plantationCount(L);

  // 한 해가 지난 뒤
  let abandoned = 0, barrenNew = 0, regrown = 0;
  for (const x of L.cells) {
    if (x.kind === 'field') {
      if (x.year >= FARM_YEARS) {
        abandoned++;
        const left = round(x.h0 * DEPLETE);
        if (left < BARREN_BELOW) { Object.assign(x, { kind: 'barren', h: left, t: 0, year: 0 }); barrenNew++; }
        else Object.assign(x, { kind: 'rest', h: left, t: 0, year: 0 });
      } else x.year++;
    } else if (x.kind === 'rest') {
      x.h = round(Math.min(1, x.h + RECOVER)); x.t++;
      if (x.h >= FOREST_H) { x.kind = 'forest'; regrown++; }
    } else if (x.kind === 'forest') {
      x.h = round(Math.min(1, x.h + RECOVER));
    } else if (x.kind === 'barren') {
      x.t++;
      if (x.t >= BARREN_YEARS) Object.assign(x, { kind: 'rest', h: BARREN_BELOW, t: 0 });
    }
  }
  L.year = land.year + 1;
  const rec = { year: L.year, forest: forestCount(L), harvest, need: pop, barren: barrenCount(L), plantation: exportCells };
  L.history.push(rec);
  return { land: L, report: { ...rec, burned: burned.length, abandoned, barrenNew, regrown, export: exportCells } };
}

/** 마을 사람들이 스스로 골라 years 해를 넘긴다 */
export function runAuto(land, pop, years) {
  let L = land;
  for (let k = 0; k < years; k++) L = step(L, autoPick(L, pop), pop).land;
  return L;
}

/** 플랜테이션 구역(왼쪽 4열)을 한 작물 농장으로 바꾼다. 그 칸의 숲, 밭, 쉬는 땅은 모두 농장이 된다 */
export function toPlantation(land) {
  const L = cloneLand(land);
  for (const x of L.cells) if (x.c < PLANT_COLS && x.kind !== 'village') Object.assign(x, { kind: 'plantation', h: 0, h0: 0, year: 0, t: 0 });
  L.plantation = true;
  return L;
}

/**
 * 견주기: 지금 땅에서 years 해 동안 (가) 화전 농업만 이어 갈 때, (나) 플랜테이션 구역을 만들 때.
 * 두 경우 모두 마을 사람들이 스스로 고른다고 본다.
 */
export function compareFutures(land, pop, years = 20) {
  const run = (start) => {
    let L = start, food = 0, short = 0;
    for (let k = 0; k < years; k++) {
      const res = step(L, autoPick(L, pop), pop);
      L = res.land; food += res.report.harvest;
      if (res.report.harvest < pop) short++;
    }
    return { forest: forestCount(L), barren: barrenCount(L), foodAvg: round(food / years, 10), shortYears: short, exportCells: plantationCount(L) };
  };
  return { years, pop, swidden: run(land), plantation: run(toPlantation(land)) };
}

// © 2026 김용현
// 신발 공장은 어디로: 공장 위치를 10년마다 고르는 모형 (DOM 없는 순수 계산부, Node 시험 대상)
// 모든 수치는 「모형 수치」다. 실제 임금 통계가 아니다. 교과서(사회 ① 40쪽) 표의 차례
// (1960년대 일본, 1970년대 타이완, 1980년대 한국, 1990년대 이후 중국과 베트남)가 가장 이익이 되도록 맞췄고,
// 다른 길도 이익을 낼 수 있게 차이를 너무 크게 두지 않았다.

export const DECADES = [1960, 1970, 1980, 1990, 2000, 2010];
export const COUNTRY_IDS = ['europe', 'japan', 'taiwan', 'korea', 'china', 'vietnam'];

/**
 * 임금 지수: 1960년대 유럽 = 100. 산업이 자라면서 오르는 흐름(나라 전체).
 * 내 공장이 머물면 공장이 더 모여 조금 더 오른다(clusterBump).
 */
export const WAGE = {
  europe: [100, 140, 180, 210, 240, 260],
  japan: [35, 80, 130, 170, 180, 185],
  taiwan: [18, 30, 55, 95, 120, 135],
  korea: [14, 24, 40, 90, 130, 150],
  china: [6, 7, 8, 14, 28, 55],
  vietnam: [5, 6, 7, 10, 16, 28],
};

/**
 * 생산 여건(0~1): 공장을 돌릴 전기, 도로, 항구, 기계가 얼마나 갖춰졌는지.
 * 한국 1980년대는 교과서 표의 「대량 생산 도입」을 여건이 크게 좋아진 것으로 나타냈다.
 */
export const COND = {
  europe: [1, 1, 1, 1, 1, 1],
  japan: [0.8, 0.95, 1, 1, 1, 1],
  taiwan: [0.25, 0.75, 0.85, 0.9, 0.95, 1],
  korea: [0.2, 0.4, 1, 1, 1, 1],
  china: [0.05, 0.08, 0.15, 0.55, 0.8, 0.9],
  vietnam: [0.03, 0.05, 0.08, 0.22, 0.6, 0.8],
};

export const PRICE = 20;          // 신발 한 켤레 판 값(달러, 내내 같다고 가정)
export const MATERIAL = 6;        // 한 켤레 재료비(달러)
export const LABOR_K = 0.12;      // 임금 지수 1, 여건 1, 숙련 1일 때 한 켤레 노동비(달러)
export const PAIRS = 1000;        // 10년 동안 만드는 신발(만 켤레)
export const MOVE_COST = 1000;    // 공장을 다른 나라로 옮길 때 드는 돈(만 달러)
export const JOBS = 2;            // 공장이 돌아갈 때 일자리(만 개)
export const JOBS_KEEP = 0.4;     // 공장이 떠난 뒤 10년마다 남는 몫(협력 공장도 하나둘 떠남)
export const START = 'europe';    // 1950년대에 공장이 있던 곳

const r1 = (x) => Math.round(x * 10) / 10;

/** 이 나라에 앞서 연달아 머문 10년 수 (path: 앞 차례까지 고른 나라 배열) */
export function staySoFar(path, c) {
  let n = 0;
  for (let i = path.length - 1; i >= 0 && path[i] === c; i--) n++;
  return n;
}

/** 숙련도: 같은 나라에 오래 둘수록 일손이 익숙해진다. 처음 1, 10년 더 1.12, 20년 이상 1.24 */
export function skillFor(stay) {
  return 1 + 0.12 * Math.min(stay, 2);
}

/** 공장이 모이면 임금이 조금 더 오른다: 머문 10년마다 8%, 최대 3번 */
export function clusterBump(stay) {
  return 1 + 0.08 * Math.min(stay, 3);
}

/** d 번째 차례(0부터)에 나라 c 의 형편. path 는 그 앞 차례까지 고른 나라들 */
export function conditionsAt(d, c, path = []) {
  const stay = staySoFar(path, c);
  return {
    wage: r1(WAGE[c][d] * clusterBump(stay)),
    cond: COND[c][d],
    skill: skillFor(stay),
    stay,
  };
}

/** 한 켤레 원가 { material, labor, total } (달러, 소수 한 자리) */
export function unitCost(d, c, path = []) {
  const { wage, cond, skill } = conditionsAt(d, c, path);
  const labor = r1((LABOR_K * wage) / (cond * skill));
  return { material: MATERIAL, labor, total: r1(MATERIAL + labor) };
}

/** 한 차례(10년) 운영 결과. prev: 앞 차례 공장 나라(첫 차례는 START) */
export function runDecade(d, c, path = []) {
  const prev = path.length ? path[path.length - 1] : START;
  const cost = unitCost(d, c, path);
  const moved = prev !== c;
  const sales = PRICE * PAIRS;
  const spend = Math.round(cost.total * PAIRS);
  const moveCost = moved ? MOVE_COST : 0;
  return { decade: DECADES[d], country: c, prev, moved, cost, sales, spend, moveCost, profit: sales - spend - moveCost };
}

/** 고른 나라 배열 전체를 굴린다 → 차례별 결과와 합계 */
export function runPath(path) {
  const rows = path.map((c, d) => runDecade(d, c, path.slice(0, d)));
  return { rows, total: rows.reduce((s, r) => s + r.profit, 0) };
}

/** d 번째 차례가 끝난 뒤 나라별 신발 공장 일자리(만 개). 공장이 떠난 나라는 10년마다 줄어든다 */
export function jobsAfter(path, upto = path.length - 1) {
  const jobs = Object.fromEntries(COUNTRY_IDS.map((c) => [c, 0]));
  jobs[START] = JOBS; // 1950년대 유럽 공장
  for (let d = 0; d <= upto; d++) {
    for (const c of COUNTRY_IDS) jobs[c] = r1(jobs[c] * JOBS_KEEP);
    jobs[path[d]] = JOBS;
  }
  // 아주 작아지면 0
  for (const c of COUNTRY_IDS) if (jobs[c] < 0.1) jobs[c] = 0;
  return jobs;
}

/** 교과서 표의 차례 (1990년대 이후는 중국, 베트남 둘 다 교과서와 같음) */
export const TEXTBOOK = [['japan'], ['taiwan'], ['korea'], ['china', 'vietnam'], ['china', 'vietnam'], ['china', 'vietnam']];
/** 교과서 차례를 따르는 한 가지 길(모형에서 가장 이익이 큰 길) */
export const TEXTBOOK_PATH = ['japan', 'taiwan', 'korea', 'china', 'vietnam', 'vietnam'];

/** 고른 길이 교과서와 같은 차례 수 */
export function matchTextbook(path) {
  return path.reduce((n, c, d) => n + (TEXTBOOK[d].includes(c) ? 1 : 0), 0);
}

/** 모든 길(6^6) 가운데 가장 이익이 큰 길 (시험과 교사 확인용) */
export function bestPath() {
  let best = null;
  const n = DECADES.length;
  const path = [];
  (function go(d) {
    if (d === n) {
      const t = runPath(path).total;
      if (!best || t > best.total) best = { path: path.slice(), total: t };
      return;
    }
    for (const c of COUNTRY_IDS) { path.push(c); go(d + 1); path.pop(); }
  })(0);
  return best;
}

// © 2026 김용현
// 고도 엘리베이터: 계산부 (DOM 없음, Node 시험 대상)
// 기온 모형은 「모형 수치」다: 저지(마나우스) 연평균 기온에서 100m 올라갈 때마다 LAPSE ℃씩 낮아진다고 둔다.
// LAPSE 0.5 는 이 자료의 고산 도시 네 곳 관측 연평균을 마나우스와 견주어 맞춘 값(최소 제곱 약 0.48)이다.

export const LAPSE = 0.5;          // ℃ / 100m
export const BASE = { elev: 92, temp: 27.4 };   // 마나우스 해발 고도(m), 연평균 기온(℃, INMET 1991~2020)
export const H_MIN = 0;
export const H_MAX = 5000;
export const NEAR_M = 150;         // 이 높이 차 안이면 「그 도시 높이」로 본다

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const round1 = (v) => Math.round(v * 10) / 10;

/** 높이(m)를 범위 안으로, step(m) 단위로 */
export function clampHeight(h, step = 10) {
  return clamp(Math.round(h / step) * step, H_MIN, H_MAX);
}

/** 높이 h(m)의 연평균 기온(모형, ℃, 소수 한 자리) */
export function tempAt(h) {
  return round1(BASE.temp - (LAPSE * (h - BASE.elev)) / 100);
}

/** 높이 h 와 해발 고도가 가장 가까운 도시. { city, diff(m, 부호 있음: 도시 - h), near } */
export function nearestCity(h, cities) {
  let best = null;
  for (const c of cities) {
    const d = c.elev - h;
    if (!best || Math.abs(d) < Math.abs(best.diff) || (Math.abs(d) === Math.abs(best.diff) && c.elev < best.city.elev)) best = { city: c, diff: d };
  }
  if (best) best.near = Math.abs(best.diff) <= NEAR_M;
  return best;
}

/** 기온(℃)에 맞는 옷차림 단계 */
export function clothingAt(t) {
  if (t >= 24) return 'short';
  if (t >= 18) return 'long';
  if (t >= 12) return 'jacket';
  if (t >= 6) return 'coat';
  return 'thick';
}

/** 높이 구간: 저지, 산비탈, 고산 기후 지역(2,000~4,000m, 교과서 87쪽), 4,000m 넘는 곳 */
export function zoneAt(h) {
  if (h < 1000) return 'lowland';
  if (h < 2000) return 'slope';
  if (h <= 4000) return 'alpine';
  return 'high';
}

export const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
export const range = (a) => Math.max(...a) - Math.min(...a);
export const sum = (a) => a.reduce((s, v) => s + v, 0);

/** 도시 한 곳의 요약: 연평균 기온, 연교차(가장 따뜻한 달 - 가장 추운 달), 연 강수량 */
export function summary(c) {
  return { mean: round1(mean(c.temp)), range: round1(range(c.temp)), rain: Math.round(sum(c.rain)) };
}

/**
 * 기후 그래프 눈금: 모든 도시가 들어가는 하나의 눈금(도시를 바꿔도 그대로).
 * 기온 tMin~tMax(10℃ 간격), 강수량 0~rMax(100mm 간격), 두 축 칸 수를 맞춘다.
 */
export function climateScale(cities) {
  const ts = cities.flatMap((c) => c.temp), rs = cities.flatMap((c) => c.rain);
  const tMax = Math.max(30, Math.ceil(Math.max(...ts) / 10) * 10);
  let tMin = Math.min(0, Math.floor(Math.min(...ts) / 10) * 10);
  let rMax = Math.max(100, Math.ceil(Math.max(...rs) / 100) * 100);
  let n = Math.max((tMax - tMin) / 10, rMax / 100);
  tMin = tMax - n * 10;
  rMax = n * 100;
  return { tMin, tMax, rMax, steps: n };
}

/**
 * 단면 모식도: 왼쪽 태평양, 가운데 안데스, 오른쪽 아마존 저지. [x(0~1), 높이(m)].
 * 도시 자리(x)에는 그 도시 해발 고도의 평평한 턱을 둔다. 높이만 맞춘 그림이고 거리는 실제와 다르다.
 */
export const PROFILE = [
  [0.0, -300], [0.05, 0], [0.09, 300], [0.15, 2000], [0.21, 5300], [0.245, 4500],
  [0.265, 4058], [0.31, 4058], [0.325, 3800], [0.335, 3650], [0.365, 3650], [0.38, 3900],
  [0.43, 5600], [0.47, 4200], [0.495, 2850], [0.535, 2850], [0.555, 2700], [0.57, 2547],
  [0.61, 2547], [0.66, 1400], [0.72, 500], [0.8, 180], [0.86, 110], [0.87, 92], [0.91, 92], [1.0, 60],
];
export const COAST_X = 0.05;

/** 단면 높이(m)를 x 에서 (선형 보간) */
export function profileAt(x) {
  const p = PROFILE;
  if (x <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) {
    if (x <= p[i][0]) {
      const [x0, z0] = p[i - 1], [x1, z1] = p[i];
      return z0 + ((z1 - z0) * (x - x0)) / (x1 - x0);
    }
  }
  return p[p.length - 1][1];
}

/** 예상 문제의 교과서 답: 고산 도시 보고타 (교과서 87쪽 「무더운 평지보다 인간 생활에 적합」) */
export const PREDICT_ANSWER = 'bogota';

// © 2026 김용현
// 난지도에서 월드컵 공원까지: 계산 모형 (순수 함수, 난수 없음)
// 교과서 값(통합사회 1 130쪽): 1978년 매립 시작, 하루 트럭 3,000대 분량, 95m 높이 쓰레기 산 두 개,
//   매립된 쓰레기 9,200만 톤, 1993년 매립 중단, 5개 테마 공원, 매년 약 630만 명.
// 모형 가정(교과서에 없는 값, 화면 「모형과 단순화」에 밝힌다):
//   - 트럭 한 대가 싣는 양은 교과서 값이 맞도록 정한다: 3,000대 x 365일 x 15년 = 9,200만 톤.
//   - 두 산은 같은 모양, 쓰레기를 반씩 받는다.
//   - 산 모양은 경기장 모양(가운데 선분 + 둥근 끝) 받침에서 일정한 기울기로 올라가는 평평한 꼭대기 산.
//     높이 95m 에서 쓰레기 4,600만 톤이 되도록 부피와 무게를 맞춘다. 산이 가득 차는 높이는 95m(교과서 값).
//   - 1993년 뒤 흙 덮기, 풀, 나무, 공원 이름이 나타나는 때는 그림 흐름을 위해 정한 값이다.

export const YEAR_START = 1978;       // 교과서: 1978년 매립 시작
export const YEAR_STOP = 1993;        // 교과서: 1993년 매립 중단
export const YEAR_NOW = 2026;         // 지금
export const TRUCKS_TB = 3000;        // 교과서: 하루 트럭 3,000대 분량
export const TOTAL_TB = 92_000_000;   // 교과서: 9,200만 톤
export const HEIGHT_TB = 95;          // 교과서: 95m
export const MOUNDS = 2;              // 교과서: 쓰레기 산 두 개
export const VISITORS_TB = 6_300_000; // 교과서: 매년 약 630만 명 (2023년 기사)
export const VISITORS_YEAR = 2023;
export const TRUCK_MIN = 1000;
export const TRUCK_MAX = 6000;
export const TRUCK_STEP = 500;
export const FLOOR_M = 3;             // 아파트 한 층 높이(어림)
export const APT_FLOORS = 15;

/** 트럭 한 대가 하루에 싣는 양(톤): 교과서 값이 정확히 맞도록 정한다 */
export const TONS_PER_TRUCK = TOTAL_TB / (TRUCKS_TB * 365 * (YEAR_STOP - YEAR_START));

// 산 모양 (미터): 받침 반지름 R, 가운데 선분 반길이 L, 기울기 S(높이 1m 오를 때 안쪽으로 들어가는 m)
export const SHAPE = { R: 230, L: 300, S: 1.5 };

/** 높이 h(m)까지 쌓인 산 하나의 부피(m³). 높이 y 에서 단면 = π r² + 4 L r, r = R - S y */
export function moundVolume(h, shape = SHAPE) {
  const { R, L, S } = shape;
  const hh = Math.max(0, Math.min(h, R / S));
  const r0 = R, r1 = R - S * hh;
  return (Math.PI * (r0 ** 3 - r1 ** 3) / 3 + 2 * L * (r0 ** 2 - r1 ** 2)) / S;
}

/** 산 하나 꼭대기 넓이(m²): 높이 h 의 단면 */
export function topArea(h, shape = SHAPE) {
  const r = Math.max(0, shape.R - shape.S * h);
  return Math.PI * r * r + 4 * shape.L * r;
}

/** 산 하나가 품는 쓰레기(톤)와 부피의 비: 95m 에서 4,600만 톤이 되게 */
export const TONS_PER_M3 = (TOTAL_TB / MOUNDS) / moundVolume(HEIGHT_TB);

/** 산이 가득 차는 양(톤, 두 산 합): 95m 까지 = 9,200만 톤 */
export const CAPACITY = TOTAL_TB;

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** 하루 트럭 수로 한 해에 들어오는 쓰레기(톤) */
export function tonsPerYear(trucks) {
  return trucks * 365 * TONS_PER_TRUCK;
}

/** 산이 가득 차는 해 (1993년 안에 안 차면 null) */
export function fullYear(trucks) {
  const y = YEAR_START + CAPACITY / tonsPerYear(trucks);
  return y < YEAR_STOP - 1e-9 ? y : null;
}

/** year 까지 쌓인 쓰레기(톤, 두 산 합). 1993년에 멈추고, 가득 차면 더 늘지 않는다 */
export function cumulative(year, trucks) {
  const t = clamp(year, YEAR_START, YEAR_STOP) - YEAR_START;
  return Math.min(CAPACITY, tonsPerYear(trucks) * t);
}

/** 쌓인 쓰레기(톤, 두 산 합)에서 산 높이(m). 부피 식을 거꾸로 푼다(이분법) */
export function heightFromTons(tons) {
  const v = (Math.max(0, tons) / MOUNDS) / TONS_PER_M3;
  if (v <= 0) return 0;
  let lo = 0, hi = SHAPE.R / SHAPE.S;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (moundVolume(m) < v) lo = m; else hi = m;
  }
  return Math.min(HEIGHT_TB, (lo + hi) / 2);
}

export function heightAt(year, trucks) {
  return heightFromTons(cumulative(year, trucks));
}

/** 아파트 몇 층 높이인가 */
export function floorsOf(m) {
  return m / FLOOR_M;
}

// 1993년 뒤 바뀌는 과정 (그림 흐름용 시기)
export const RESTORE = {
  soil: [1993, 1996],     // 흙으로 덮기
  grass: [1995, 1999],    // 풀이 자라기
  trees: [1997, 2002],    // 나무 심기
  parks: [1999.5, 2002],  // 공원 이름이 차례로
};
const ramp = (y, [a, b]) => clamp((y - a) / (b - a), 0, 1);

/** 1993년 뒤 흙, 풀, 나무, 공원 진행(0~1) */
export function restore(year) {
  return {
    soil: ramp(year, RESTORE.soil),
    grass: ramp(year, RESTORE.grass),
    trees: ramp(year, RESTORE.trees),
    parks: ramp(year, RESTORE.parks),
  };
}

/** 교과서 130쪽의 5개 테마 공원 (나타나는 차례) */
export const PARKS = ['하늘 공원', '노을 공원', '난지 한강 공원', '난지천 공원', '평화의 공원'];

/** k번째 공원 이름이 보이는가 */
export function parkShown(year, k) {
  return restore(year).parks >= (k + 0.5) / PARKS.length;
}

/** 지금 단계: 'flower' 꽃섬, 'dump' 매립 중, 'full' 가득 참, 'soil' 흙 덮기, 'green' 풀과 나무, 'park' 공원 */
export function phase(year, trucks) {
  if (year < YEAR_START + 0.15) return 'flower';
  if (year < YEAR_STOP) {
    const fy = fullYear(trucks);
    return fy != null && year >= fy ? 'full' : 'dump';
  }
  const r = restore(year);
  if (r.parks >= 1) return 'park';
  if (r.soil < 1) return 'soil';
  return 'green';
}

/** 교과서 값으로 굴리는가 (아니면 「만약에」 계산) */
export function isTextbook(trucks) {
  return trucks === TRUCKS_TB;
}

/** 한 해 찾는 사람: 교과서 값은 2023년 기사 이후에만 숫자로 */
export function visitors(year) {
  return year >= VISITORS_YEAR ? VISITORS_TB : null;
}

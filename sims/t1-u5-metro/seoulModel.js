// © 2026 김용현
// 서울 버전 모형: 실제 수도권의 시기별 인구(KOSIS 인구총조사)와 정책, 교통망 연도. DOM 없이 계산만 한다(시험: tests/t1-u5-metro).
// 화면에 쓰는 수치와 연도는 모두 아래 SOURCES 의 출처에서 확인한 값이다. 지어낸 값은 없다.
// 철도와 도로의 모양은 지나는 곳(역, 나들목)의 위치를 이은 모식이다(경로 자체는 화면에 "모식"으로 밝힌다).
import DATA from './data/seoulData.js';
import GRID from './data/seoulGrid.js';

export { DATA, GRID };

// build_map.mjs 와 같은 투영: km 단위, 동쪽 x, 남쪽 z
const { lon0, lat0, R } = DATA.proj;
const K = Math.cos((lat0 * Math.PI) / 180);
export function project(lon, lat) {
  return [R * ((lon - lon0) * Math.PI / 180) * K, -R * ((lat - lat0) * Math.PI / 180)];
}

// ---------- 단계 ----------
// year: 그 단계를 대표하는 인구총조사 연도(지도 높이와 읽는 수치가 이 해 값이다)
// text 의 **낱말** 은 교과서(통합사회 1, 124~125쪽) 용어
export const SEOUL_STAGES = [
  {
    key: 's60', btn: '1960', period: '1960년대', name: '서울로 인구 집중', year: 1970,
    text: '**산업화**로 일자리가 서울에 모이자 촌락 사람들이 서울로 옮겨 오는 **이촌 향도**가 크게 일어났어요. 서울 인구는 1960년 약 245만 명에서 1970년 약 553만 명으로 늘었어요.',
    link: '가상 도시 1단계 「도시 형성」처럼 **도시화**가 빠르게 일어나는 때예요.',
  },
  {
    key: 's70', btn: '1970', period: '1970년대', name: '강남 개발과 위성 도시', year: 1980,
    text: '서울 인구가 계속 늘자 한강 남쪽 강남(영동) 지역이 새 시가지로 개발됐어요. 1971년 서울 둘레에 개발 제한 구역을 정했고, 1974년 수도권 전철이 다니기 시작했어요. 서울 철거민이 옮겨 간 성남(1973년 시 승격), 공업 도시로 만든 반월(지금 안산, 1976년 조성 시작)처럼 서울 둘레에 **위성 도시**가 자랐어요.',
    link: '가상 도시 2단계 「도시 성장: 도심 고밀화」처럼 인구가 밀집하고 지가가 올라요.',
  },
  {
    key: 's80', btn: '1980', period: '1980~90년대', name: '교외화와 1기 신도시', year: 1995,
    text: '서울의 주거 기능이 서울 밖으로 분산되는 **교외화**가 뚜렷해졌어요. 1989년 분당, 일산, 평촌, 산본, 중동에 **신도시**를 짓기로 했고 1991년부터 입주가 시작됐어요. 인구총조사로 서울 인구는 1990년(약 1,061만 명)이 가장 많았고, 1995년에는 줄었어요.',
    link: '가상 도시 3단계 「교외화」처럼 주거 기능이 도시 주변 지역으로 분산돼요.',
  },
  {
    key: 's00', btn: '2000', period: '2000년대', name: '2기 신도시와 대도시권 확대', year: 2010,
    text: '인구총조사 2000년과 2005년 사이에 경기 인구가 서울 인구를 앞질렀어요. 판교, 동탄, 광교, 김포 한강, 파주 운정 같은 2기 **신도시**가 서울에서 더 먼 곳에 들어섰고, 2007년 서울외곽순환고속도로가 모두 이어졌어요.',
    link: '가상 도시 4단계 「대도시권 형성」처럼 분산된 기능이 중심 도시와 연계되며 **대도시권**이 넓어져요.',
  },
  {
    key: 's10', btn: '2010~', period: '2010년대 이후', name: '수도권 인구가 절반을 넘음', year: 2020,
    text: '2019년 수도권 인구가 전국 인구의 절반을 넘었어요(2020년 인구총조사 50.2%). 2018~2019년 남양주 왕숙, 하남 교산, 인천 계양, 고양 창릉, 부천 대장 같은 3기 **신도시**가 발표됐고, 2024년 수도권 광역 급행 철도(GTX) A 노선이 서울과 먼 신도시를 잇기 시작했어요.',
    link: '가상 도시 4단계 「대도시권 형성」이 더 넓은 범위로 이어지는 모습이에요.',
  },
];

// ---------- 교통망과 개발 제한 구역 ----------
// stage: 처음 보이는 단계 번호. pts: [경도, 위도]
export const ROUTES = [
  { id: 'gyeongin-exp', kind: 'road', stage: 0, name: '경인고속도로(1968년)',
    pts: [[126.891, 37.527], [126.836, 37.5235], [126.78, 37.505], [126.73, 37.495], [126.665, 37.47]] },
  { id: 'gyeongbu-exp', kind: 'road', stage: 0, name: '경부고속도로(1970년)',
    pts: [[127.0108, 37.5292], [127.02, 37.492], [127.038, 37.47], [127.104, 37.4], [127.11, 37.282], [127.12, 37.235], [127.082, 37.145], [127.172, 37.01], [127.25, 36.86]] },
  { id: 'line1', kind: 'rail', stage: 1, name: '수도권 전철(1974년)',
    pts: [[126.6168, 37.4766], [126.6807, 37.4649], [126.7245, 37.4895], [126.7827, 37.484], [126.8819, 37.503], [126.9074, 37.5157], [126.9425, 37.5141], [126.9648, 37.5298], [126.9716, 37.5413], [126.9707, 37.5547], [126.9769, 37.5657], [126.9831, 37.5702], [127.0098, 37.5714], [127.0469, 37.5801], [127.0619, 37.6236]] },
  { id: 'line1-s', kind: 'rail', stage: 1, name: '수도권 전철(1974년)',
    pts: [[126.8819, 37.503], [126.8826, 37.4815], [126.9025, 37.4348], [126.9227, 37.4017], [126.9434, 37.3722], [126.9481, 37.3207], [127.0001, 37.2659]] },
  { id: 'line2', kind: 'rail', stage: 2, name: '2호선 순환(1984년)', loop: true,
    pts: [[126.9769, 37.5657], [126.9918, 37.5663], [127.008, 37.5653], [127.0371, 37.5612], [127.0559, 37.5445], [127.07, 37.5404], [127.1001, 37.5133], [127.0631, 37.5089], [127.0276, 37.4979], [127.0143, 37.4935], [126.9816, 37.4766], [126.9527, 37.4812], [126.9297, 37.4842], [126.895, 37.4925], [126.8913, 37.5088], [126.8966, 37.5258], [126.9025, 37.5348], [126.9139, 37.5495], [126.9369, 37.5552], [126.9562, 37.5573]] },
  { id: 'ansan', kind: 'rail', stage: 2, name: '안산선(1988년)',
    pts: [[126.9434, 37.3722], [126.933, 37.358], [126.8664, 37.3027], [126.8386, 37.3163], [126.7887, 37.3271]] },
  { id: 'gwacheon', kind: 'rail', stage: 2, name: '과천선(1993~1994년)',
    pts: [[126.9434, 37.3722], [126.9636, 37.3943], [126.9767, 37.4016], [126.9895, 37.4262], [126.9965, 37.433], [126.989, 37.4637], [126.9816, 37.4766]] },
  { id: 'bundang', kind: 'rail', stage: 2, name: '분당선(1994년)',
    pts: [[127.1018, 37.4873], [127.129, 37.4321], [127.1233, 37.385], [127.1089, 37.3399]] },
  { id: 'ilsan', kind: 'rail', stage: 2, name: '일산선(1996년)',
    pts: [[126.9139, 37.648], [126.8326, 37.6343], [126.8114, 37.6317], [126.788, 37.643], [126.7614, 37.6701], [126.7473, 37.6761]] },
  { id: 'ring-1991', kind: 'road', stage: 2, name: '서울외곽순환고속도로 판교~구리(1991년)',
    pts: [[127.104, 37.4], [127.14, 37.43], [127.16, 37.512], [127.195, 37.543], [127.15, 37.585]] },
  { id: 'ring-2007', kind: 'road', stage: 3, name: '서울외곽순환고속도로 전 구간(2007년)',
    pts: [[127.15, 37.585], [127.14, 37.645], [127.06, 37.72], [126.97, 37.695], [126.915, 37.665], [126.84, 37.655], [126.795, 37.59], [126.745, 37.555], [126.77, 37.505], [126.745, 37.465], [126.8, 37.405], [126.85, 37.392], [126.925, 37.37], [126.965, 37.395], [127.0, 37.405], [127.104, 37.4]] },
  { id: 'gtx-a-s', kind: 'rail', stage: 4, name: 'GTX A 수서~동탄(2024년)',
    pts: [[127.1018, 37.4873], [127.1213, 37.3947], [127.1056, 37.299], [127.0957, 37.2005]] },
  { id: 'gtx-a-n', kind: 'rail', stage: 4, name: 'GTX A 운정중앙~서울역(2024년)',
    pts: [[126.762, 37.7243], [126.7475, 37.6644], [126.8114, 37.6317], [126.9213, 37.6191], [126.9707, 37.5547]] },
];

// 개발 제한 구역(1971년 첫 지정): 세종로 사거리에서 반경 15km 를 따라 폭 2~10km (국가기록원). 화면에는 반경 15~21km 띠로 양식화한다.
export const GREENBELT = { stage: 1, lon: 126.9768, lat: 37.5714, r0: 15, r1: 21 };

// 이름표: kind 'new' 신도시, 'sat' 위성 도시, 'dev' 개발 지역
export const PLACES = [
  { name: '강남(영동) 개발', kind: 'dev', stage: 1, lon: 127.035, lat: 37.505 },
  { name: '성남', kind: 'sat', stage: 1, lon: 127.14, lat: 37.44 },
  { name: '반월(안산)', kind: 'sat', stage: 1, lon: 126.83, lat: 37.32 },
  { name: '분당', kind: 'new', stage: 2, lon: 127.12, lat: 37.38 },
  { name: '일산', kind: 'new', stage: 2, lon: 126.77, lat: 37.665 },
  { name: '평촌', kind: 'new', stage: 2, lon: 126.96, lat: 37.392 },
  { name: '산본', kind: 'new', stage: 2, lon: 126.93, lat: 37.36 },
  { name: '중동', kind: 'new', stage: 2, lon: 126.76, lat: 37.5 },
  { name: '판교', kind: 'new', stage: 3, lon: 127.1, lat: 37.39 },
  { name: '광교', kind: 'new', stage: 3, lon: 127.05, lat: 37.29 },
  { name: '동탄', kind: 'new', stage: 3, lon: 127.07, lat: 37.2 },
  { name: '김포 한강', kind: 'new', stage: 3, lon: 126.66, lat: 37.64 },
  { name: '파주 운정', kind: 'new', stage: 3, lon: 126.75, lat: 37.72 },
  { name: '남양주 왕숙', kind: 'new', stage: 4, lon: 127.18, lat: 37.63 },
  { name: '하남 교산', kind: 'new', stage: 4, lon: 127.22, lat: 37.53 },
  { name: '인천 계양', kind: 'new', stage: 4, lon: 126.73, lat: 37.55 },
  { name: '고양 창릉', kind: 'new', stage: 4, lon: 126.87, lat: 37.64 },
  { name: '부천 대장', kind: 'new', stage: 4, lon: 126.79, lat: 37.53 },
];
export const KIND_LABEL = { new: '신도시', sat: '위성 도시', dev: '' };
// 늘 보이는 땅 이름
export const FIXED_PLACES = [
  { name: '서울', lon: 126.99, lat: 37.56, big: true },
  { name: '인천', lon: 126.66, lat: 37.46 },
  { name: '서해', lon: 126.5, lat: 37.3, sea: true },
];

// ---------- 인구 ----------
const yi = (y) => DATA.years.indexOf(y);
/** 단계 i 의 읽는 수치: 서울, 경기와 인천, 전국, 수도권 비율(%) */
export function stageStats(i) {
  const { year } = SEOUL_STAGES[i];
  if (year < DATA.years[0]) {
    const k = DATA.early.years.indexOf(year);
    const seoul = DATA.early['서울'][k], ggic = DATA.early['경기'][k], nation = DATA.early['전국'][k];
    return { year, seoul, ggic, nation, share: ((seoul + ggic) / nation) * 100, sidoOnly: true };
  }
  const k = yi(year);
  const seoul = DATA.sido['서울'][k], ggic = DATA.sido['경기'][k] + DATA.sido['인천'][k], nation = DATA.sido['전국'][k];
  return { year, seoul, ggic, nation, share: ((seoul + ggic) / nation) * 100, sidoOnly: false };
}

/** 단계 i 의 단위별 인구 밀도(명/km², 지도 넓이 기준). 1970년(1단계)은 시군구 통계를 지금 경계로 맞춘 표가 없어 시도 전체 값 */
export function densities(i) {
  const st = stageStats(i);
  if (st.sidoOnly) {
    let aS = 0, aO = 0;
    for (const u of DATA.units) if (u.sido === 'S') aS += u.area; else aO += u.area;
    return DATA.units.map((u) => (u.sido === 'S' ? st.seoul / aS : st.ggic / aO));
  }
  const k = yi(st.year);
  return DATA.units.map((u) => u.pop[k] / u.area);
}

/** 그래프: 1970~2020년 5년마다. 경기는 2010년 경계로 맞춘 1975년부터 */
export const CHART_YEARS = [1970, 1975, 1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020];
export function chartSeries() {
  const seoul = CHART_YEARS.map((y) => (y < DATA.years[0] ? DATA.early['서울'][DATA.early.years.indexOf(y)] : DATA.sido['서울'][yi(y)]));
  const gg = CHART_YEARS.map((y) => (y < DATA.years[0] ? null : DATA.sido['경기'][yi(y)]));
  return { years: CHART_YEARS, seoul, gg };
}
/** 경기가 서울을 처음 앞지른 인구총조사 구간 [앞, 뒤] */
export function crossing() {
  const { years, seoul, gg } = chartSeries();
  for (let k = 1; k < years.length; k++) {
    if (gg[k - 1] != null && gg[k - 1] < seoul[k - 1] && gg[k] > seoul[k]) return [years[k - 1], years[k]];
  }
  return null;
}

/** 표(그래프 대안): 1960~2020년 인구총조사 */
export function tableRows() {
  const rows = [];
  DATA.early.years.forEach((y, k) => {
    const s = DATA.early['서울'][k], g = DATA.early['경기'][k], n = DATA.early['전국'][k];
    rows.push({ year: y, seoul: s, gg: g, ic: null, share: ((s + g) / n) * 100, ggWithIc: true });
  });
  DATA.years.forEach((y, k) => {
    const s = DATA.sido['서울'][k], g = DATA.sido['경기'][k], ic = DATA.sido['인천'][k], n = DATA.sido['전국'][k];
    rows.push({ year: y, seoul: s, gg: g, ic, share: ((s + g + ic) / n) * 100, ggWithIc: false });
  });
  return rows;
}

// ---------- 격자(2km 칸) ----------
/** 수도권(서울, 인천, 경기) 칸 번호 목록. 순번 k 가 GRID.unit, GRID.pop 의 순번 */
export const METRO_CELLS = (() => { const a = []; for (let c = 0; c < GRID.cls.length; c++) if ('123'.includes(GRID.cls[c])) a.push(c); return a; })();
const kOfCell = new Int32Array(GRID.cls.length).fill(-1);
METRO_CELLS.forEach((c, k) => { kOfCell[c] = k; });
export const CELL_AREA = GRID.cell * GRID.cell;   // km²
/** 칸 번호 c 의 중심 (x, z) */
export function cellCenter(c) {
  const i = c % GRID.cols, j = Math.floor(c / GRID.cols);
  return [GRID.x0 + (i + 0.5) * GRID.cell, GRID.z0 + (j + 0.5) * GRID.cell];
}
/** (x, z) 가 든 칸 번호(격자 밖이면 -1) */
export function cellAt(x, z) {
  const i = Math.floor((x - GRID.x0) / GRID.cell), j = Math.floor((z - GRID.z0) / GRID.cell);
  if (i < 0 || j < 0 || i >= GRID.cols || j >= GRID.rows) return -1;
  return j * GRID.cols + i;
}
/** (x, z) 가 든 수도권 칸 순번 k(수도권 밖이면 -1) */
export function metroAt(x, z) {
  const c = cellAt(x, z);
  return c < 0 ? -1 : kOfCell[c];
}
/** 단계 i 의 지도 연도(GHSL 연도). 첫 단계는 GHSL 과 2010년 경계 시군구 통계가 1975년부터라 1975년 */
export const mapYear = (i) => GRID.years[i];

/**
 * GHSL 칸 인구에 「그해 건물 면적 비율 ÷ 마지막 해(2020) 건물 면적 비율」을 곱한 값(시군구 안 나눔의 무게).
 * GHSL 1975, 1980년 인구는 뒤에 생긴 신도시 자리(분당, 일산)에도 사람을 미리 넣어 두어서,
 * 그때 아직 건물이 적던 칸의 몫을 줄인다. 마지막 해 건물이 없는 칸은 그대로 둔다.
 */
export function builtWeighted(i) {
  const last = GRID.built.length - 1;
  return GRID.pop[i].map((p, k) => {
    const b1 = GRID.built[last][k];
    return b1 > 0 ? p * Math.min(1, GRID.built[i][k] / b1) : p;
  });
}
/**
 * 단계 i 의 칸 인구(보정). 시군구마다 「KOSIS 시군구 인구 ÷ 그 시군구 칸 인구 합」을 곱해
 * 시군구 합을 통계청 인구총조사에 맞춘다. 시군구 안의 나뉨은 GHSL(builtWeighted)을 따른다.
 * 칸 인구 합이 0 인 시군구(없음, 안전 장치)는 그 시군구 칸에 고르게 나눈다.
 */
export function calibratedPop(i) {
  const y = GRID.years[i], ky = DATA.years.indexOf(y);
  if (ky < 0) throw new Error(`시군구 인구가 없는 연도 ${y}`);
  const raw = builtWeighted(i);
  const sum = new Float64Array(DATA.units.length), cnt = new Int32Array(DATA.units.length);
  GRID.unit.forEach((u, k) => { sum[u] += raw[k]; cnt[u] += 1; });
  return Float64Array.from(GRID.unit, (u, k) => {
    const target = DATA.units[u].pop[ky];
    return sum[u] > 0 ? raw[k] * (target / sum[u]) : target / cnt[u];
  });
}
/** 단계 i 의 칸 인구 밀도(명/km²) */
export const cellDensity = (i) => calibratedPop(i).map((p) => p / CELL_AREA);
/**
 * 인구 밀도 등급: 2 도시 중심(1km²에 1,500명 이상), 1 도시 주변(300명 이상), 0 촌락, 녹지.
 * 문턱값은 국제 연합 통계 위원회가 2020년에 권고한 도시화 정도(Degree of Urbanisation)의 칸 밀도 기준
 * (그 방법은 1km 칸, 이어진 칸 묶음의 인구도 따지지만 여기서는 2km 칸의 밀도만 견준다).
 */
export const DENS_URBAN = 1500, DENS_SUBURB = 300;
export const densClass = (d) => (d >= DENS_URBAN ? 2 : d >= DENS_SUBURB ? 1 : 0);

// ---------- 도형 도우미 ----------
/** (x, z) 가 들어 있는 시군구 번호(격자 칸의 소속), 없으면 -1 */
export function unitAt(x, z) {
  const k = metroAt(x, z);
  return k < 0 ? -1 : GRID.unit[k];
}
/** 꺾은선을 step km 간격으로 촘촘하게 */
export function densify(pts, step = 0.8, loop = false) {
  const src = loop ? pts.concat([pts[0]]) : pts;
  const out = [];
  for (let k = 1; k < src.length; k++) {
    const [ax, az] = src[k - 1], [bx, bz] = src[k];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let s = 0; s < n; s++) out.push([ax + ((bx - ax) * s) / n, az + ((bz - az) * s) / n]);
  }
  out.push(src.at(-1));
  return out;
}

// ---------- 출처 ----------
export const SOURCES = [
  '인구: 통계청(국가데이터처) KOSIS 인구총조사. 1960, 1966, 1970년은 「총조사인구 총괄(시도/성/연령별)」(DT_1IN0001_ENG, 그때 경계, 내국인, 경기에 인천 포함). 1975~2010년은 「2010년 행정구역 기준 인구 추이(1975~2010)」(DT_1TS2001) 총인구. 2015, 2020년은 「인구, 가구 및 주택(등록센서스)」(DT_1IN1502) 총인구.',
  '격자 인구: European Commission, Joint Research Centre(JRC), GHSL R2023A. GHS-POP(Schiavina M., Freire S., Carioli A., MacManus K. 2023, doi:10.2905/2FF68A52-5B5B-4A22-8F40-C41DA8332CFE)과 GHS-BUILT-S(Pesaresi M., Politis P. 2023, doi:10.2905/9F06F36F-4B11-47EC-ABB0-4F8B7B1D72EA)의 1km 값을 2km 칸으로 묶었어요. 이용 조건 CC BY 4.0, (c) European Union, 1995-2026.',
  '칸 인구는 고친 값이에요. 시군구 합은 통계청 인구총조사에 맞춰 고쳤고(2010년 행정 구역, 인천 중구와 동구는 하나로), 시군구 안에서는 GHSL 인구를 그해 건물 면적 비율의 늘어난 정도로 나눠 신도시 자리에 사람이 미리 들어가지 않게 했어요. GHSL 과 시군구 통계가 1975년부터라 첫 단계 지도는 1975년 값이에요(수치와 그래프는 1970년 인구총조사).',
  '색 등급: 1km²에 1,500명 이상 도시 중심, 300명 이상 도시 주변, 그보다 적으면 촌락, 녹지. 국제 연합 통계 위원회 제51차 회의(2020년 3월) 배경 문서 「A recommendation on the method to delineate cities, urban and rural areas for international statistical comparisons」(도시화 정도, Degree of Urbanisation)의 칸 밀도 기준이에요. 원래 방법은 1km 칸과 이어진 칸 묶음의 인구도 따지지만, 여기서는 2km 칸의 밀도만 견줬어요.',
  '칸 소속과 경계: vuski/admdongkor 행정동 경계(2026년 7월, SGIS 바탕, CC BY 4.0)를 2010년 시군구로 묶어 칸마다 가장 넓게 든 곳으로 정했어요. 북한 땅 Natural Earth. 한강은 강 양쪽 구역이 맞닿은 경계선이에요.',
  '연도: 국가기록원(개발 제한 구역 1971, 수도권 전철 1974, 경인 1968과 경부 1970 고속도로, 서울외곽순환 1991 첫 구간, 2호선 1984), 국토교통부(1기, 2기 신도시, 안산선, 과천선, 분당선, 일산선, GTX A 수서~동탄), 한국민족문화대백과사전(분당 1989, 광주대단지), 성남시, 안산시 누리집, 통계청(수도권 인구 50.2%), 언론 보도(3기 신도시, GTX A 운정중앙~서울역, 외곽순환 전 구간 2007).',
  '철도와 도로는 지나는 역과 나들목을 이은 모식이고, 개발 제한 구역 띠도 실제 경계가 아니라 모식이에요.',
];

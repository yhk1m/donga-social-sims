// © 2026 김용현
// 기후에 맞는 집 짓기: 모형 계산(순수 함수, DOM, three.js 없음)
// 교과서 근거: 통합사회 1 53쪽(기후에 따른 의생활), 54쪽 탐구 「주생활의 특징」 ❶~❺, 89쪽 「강수량에 따라 다르게 발전한 건축 양식」.
// 규칙은 교과서 문장(과 54쪽 사진)에서만 뽑았다. 교과서가 말하지 않는 부분은 'free'(어느 쪽이든 괜찮아요)로 둔다.
// 기후를 가르는 수치 경계는 교과서에 없다. 「기후 바꿔 보기」 슬라이더는 0~1 값이고 화면에는 「적어요, 많아요」 같은 말만 쓴다.

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** 고를 수 있는 집의 부분 */
export const PARTS = [
  { id: 'roof', label: '지붕', opts: [['steep', '급하게'], ['gentle', '완만하게'], ['flat', '평평하게']] },
  { id: 'floor', label: '바닥', opts: [['ground', '땅에 붙이기'], ['raised', '높이 띄우기'], ['ondol', '대청마루와 온돌']] },
  { id: 'window', label: '창', opts: [['small', '작게'], ['mid', '보통'], ['many', '크고 많이']] },
  { id: 'wall', label: '벽 재료', opts: [['hide', '동물 가죽'], ['log', '통나무'], ['wood', '나무 판자'], ['hanok', '나무 기둥과 주춧돌'], ['mud', '흙과 모래']] },
];
export const PART_IDS = PARTS.map((p) => p.id);
export const optLabel = (part, opt) => PARTS.find((p) => p.id === part)?.opts.find(([k]) => k === opt)?.[1] ?? '';

/** 기후 카드 다섯 장(차례대로). 문장은 교과서 53, 54, 89쪽에서 */
export const CLIMATES = [
  {
    id: 'tropical', name: '열대 기후', title: '일 년 내내 덥고 비가 많아요',
    lines: ['연중 덥고 습해요.', '땅에서 열이 올라오고 습도가 높으며 해충이 많아요.', '강수량이 많아요.'],
    scenery: 'rainforest', weather: { rain: 1, snow: 0, sand: 0, heat: 0.8 },
    house: '열대 기후의 고상 가옥',
    text: '땅에서 올라오는 열을 피하고, 높은 습도와 해충을 피하기 위해 지면으로부터 집의 바닥을 높게 띄워 집을 짓는다. 강수량이 많아 급경사의 지붕을 만들고 개방적이며, 통풍이 잘된다.',
  },
  {
    id: 'dry', name: '건조 기후', title: '비가 아주 적고 햇볕이 강해요',
    lines: ['사막 지역이에요.', '강한 햇볕과 모래바람이 불어요.'],
    scenery: 'desert', weather: { rain: 0, snow: 0, sand: 1, heat: 1 },
    house: '사막의 흙집',
    text: '사막 지역에서는 주로 흙과 모래로 집을 지으며, 강한 햇볕과 모래바람을 피하기 위해 창을 작게 만든다.',
  },
  {
    id: 'temperate', name: '온대 기후 (우리나라)', title: '여름은 덥고 비가 많고, 겨울은 추워요',
    lines: ['여름과 겨울이 뚜렷이 달라요.', '장마철에는 비가 많이 내려 땅이 물러져요.'],
    scenery: 'field', weather: { rain: 0.6, snow: 0, sand: 0, heat: 0 },
    house: '우리나라의 한옥',
    text: '한옥은 창이나 문이 많아 바람이 잘 통하고, 대청마루를 설치하여 여름에는 시원하다. 겨울에는 아궁이에 불을 피워 방바닥을 데우는 장치인 온돌이 있어 따뜻하게 지낼 수 있다.',
  },
  {
    id: 'cold', name: '냉대 기후', title: '겨울이 길고 추워요',
    lines: ['여름과 겨울의 기온 차가 커요.', '둘레에 침엽수림이 많아요.'],
    scenery: 'taiga', weather: { rain: 0, snow: 0.6, sand: 0, heat: 0 },
    house: '침엽수림의 통나무집',
    text: '침엽수림이 많아 이를 활용하여 통나무집을 짓는다. 통나무집은 습할 때는 습기를 머금고, 건조할 때는 습기를 내뱉어 쾌적한 환경을 만들어 준다.',
  },
  {
    id: 'polar', name: '한대 기후', title: '아주 춥고 농사를 지을 수 없어요',
    lines: ['농업이 불가능해 순록을 길러요.', '사람들이 순록을 따라 옮겨 다니며 살아요.'],
    scenery: 'snow', weather: { rain: 0, snow: 1, sand: 0, heat: 0 },
    house: '네네츠족의 텐트형 가옥 춤',
    text: '순록을 따라 이동 생활을 하는 유목민은 이동하기에 유리한 구조의 가옥을 지어 생활한다. 네네츠족의 텐트형 가옥인 ‘춤’은 동물의 가죽으로 만든 이동식 가옥이다.',
  },
];
export const climateById = (id) => CLIMATES.find((c) => c.id === id);

// ---------- 규칙: [기후][부분][고른 것] = [상태, 까닭] ----------
// 상태: ok 교과서와 맞아요 / bad 맞지 않아요 / free 교과서에 나오지 않아 어느 쪽이든 괜찮아요
const FREE = (what) => ['free', `교과서에는 이 기후의 ${what}에 대한 말이 없어요. 어느 쪽이든 괜찮아요.`];
const HIDE_ELSE = ['bad', '가죽 텐트는 순록을 따라 옮겨 다니는 유목민의 이동식 가옥이에요 (54쪽).'];
const RULES = {
  tropical: {
    roof: {
      steep: ['ok', '강수량이 많아 급경사의 지붕을 만들어요 (54쪽).'],
      gentle: ['bad', '비가 많이 오는데 지붕이 완만하면 빗물이 잘 흘러내리지 않아요.'],
      flat: ['bad', '평평한 지붕에는 많은 빗물이 고여요. 빗물이 잘 흐르려면 경사가 급해야 해요 (89쪽).'],
    },
    floor: {
      raised: ['ok', '땅에서 올라오는 열과 높은 습도, 해충을 피하려고 바닥을 높게 띄워요 (54쪽).'],
      ground: ['bad', '바닥이 땅에 붙어 있으면 땅의 열과 습기, 해충이 집 안으로 들어와요.'],
      ondol: ['bad', '온돌은 겨울에 방바닥을 데우는 장치예요. 일 년 내내 더운 곳에는 맞지 않아요.'],
    },
    window: {
      many: ['ok', '개방적이고 통풍이 잘되게 지어요 (54쪽).'],
      mid: ['bad', '덥고 습한 곳이라 바람이 더 잘 통하게 크게 열어 두어야 해요.'],
      small: ['bad', '창이 작으면 바람이 통하지 않아 집 안이 덥고 습해요.'],
    },
    wall: {
      wood: ['ok', '비가 많이 내리는 곳은 땅이 물러져 가벼운 나무를 써요 (89쪽). 교과서 사진의 집도 나무로 지었어요.'],
      hanok: ['bad', '교과서의 열대 집은 나무로 가볍고 개방적으로 지어 바람이 잘 통하게 해요 (54쪽).'],
      mud: ['bad', '비가 많이 내리면 땅이 물러져 무거운 재료로 만든 벽은 무너져요 (89쪽).'],
      log: ['bad', '통나무집은 침엽수림이 많은 추운 곳의 집이에요 (54쪽).'],
      hide: HIDE_ELSE,
    },
  },
  dry: {
    roof: {
      flat: ['ok', '교과서 사진 속 사막의 흙집은 지붕이 평평해요. 비가 적어 빗물을 흘려보낼 급한 지붕이 필요 없어요.'],
      gentle: ['free', '비가 적어 지붕 경사가 크게 상관없어요. 교과서 사진 속 사막의 흙집은 지붕이 평평해요.'],
      steep: ['free', '비가 적어 급한 지붕이 꼭 필요하지 않아요. 교과서 사진 속 사막의 흙집은 지붕이 평평해요.'],
    },
    floor: { ground: FREE('바닥'), raised: FREE('바닥'), ondol: FREE('바닥') },
    window: {
      small: ['ok', '강한 햇볕과 모래바람을 피하기 위해 창을 작게 만들어요 (54쪽).'],
      mid: ['bad', '창을 더 작게 만들어야 강한 햇볕과 모래바람을 막을 수 있어요.'],
      many: ['bad', '창이 크고 많으면 강한 햇볕과 모래바람이 집 안으로 들어와요.'],
    },
    wall: {
      mud: ['ok', '사막 지역에서는 주로 흙과 모래로 집을 지어요 (54쪽).'],
      wood: ['bad', '교과서의 사막 집은 흙과 모래로 지어요 (54쪽).'],
      hanok: ['bad', '교과서의 사막 집은 흙과 모래로 지어요 (54쪽).'],
      log: ['bad', '통나무집은 침엽수림이 많은 추운 곳의 집이에요 (54쪽).'],
      hide: HIDE_ELSE,
    },
  },
  temperate: {
    roof: {
      steep: ['ok', '빗물이 잘 흐르게 지붕의 경사를 급하게 만들고, 나무 기둥이 비에 젖지 않도록 처마를 길게 뽑았어요 (89쪽).'],
      gentle: ['bad', '장마철 빗물이 잘 흐르려면 지붕의 경사가 급해야 해요 (89쪽).'],
      flat: ['bad', '평평한 지붕에는 장마철 빗물이 고여요. 경사를 급하게 만들어야 해요 (89쪽).'],
    },
    floor: {
      ondol: ['ok', '대청마루를 설치해 여름에는 시원하고, 겨울에는 아궁이에 불을 피워 방바닥을 데우는 온돌로 따뜻하게 지내요 (54쪽).'],
      ground: ['bad', '여름 더위와 겨울 추위를 함께 나려면 대청마루와 온돌이 있어야 해요 (54쪽).'],
      raised: ['bad', '바닥을 높이 띄우면 겨울에 추워요. 한옥은 대청마루와 온돌로 여름과 겨울을 나요 (54쪽).'],
    },
    window: {
      many: ['ok', '창이나 문이 많아 바람이 잘 통해요 (54쪽).'],
      mid: ['bad', '여름에 바람이 잘 통하려면 창이나 문이 더 많아야 해요 (54쪽).'],
      small: ['bad', '창이 작으면 무더운 여름에 바람이 잘 통하지 않아요.'],
    },
    wall: {
      hanok: ['ok', '장마철에 땅이 물러지므로 가벼운 나무를 쓰고, 땅과 만나는 곳에 주춧돌을 놓고 그 위에 나무 기둥을 세웠어요 (89쪽).'],
      wood: ['free', '가벼운 나무라 비가 많은 곳에 맞아요. 교과서의 한옥은 주춧돌 위에 나무 기둥을 세워 지어요 (89쪽).'],
      mud: ['bad', '장마철에 땅이 물러지면 무거운 재료로 만든 벽은 무너져요 (89쪽).'],
      log: ['bad', '통나무집은 침엽수림이 많은 추운 곳의 집이에요 (54쪽).'],
      hide: HIDE_ELSE,
    },
  },
  cold: {
    roof: { steep: FREE('지붕'), gentle: FREE('지붕'), flat: FREE('지붕') },
    floor: { ground: FREE('바닥'), raised: FREE('바닥'), ondol: FREE('바닥') },
    window: { small: FREE('창'), mid: FREE('창'), many: FREE('창') },
    wall: {
      log: ['ok', '침엽수림이 많아 통나무집을 지어요. 통나무는 습할 때 습기를 머금고 건조할 때 습기를 내뱉어요 (54쪽).'],
      wood: ['bad', '교과서의 냉대 기후 집은 둘레에 많은 침엽수로 지은 통나무집이에요 (54쪽).'],
      hanok: ['bad', '교과서의 냉대 기후 집은 둘레에 많은 침엽수로 지은 통나무집이에요 (54쪽).'],
      mud: ['bad', '교과서의 냉대 기후 집은 둘레에 많은 침엽수로 지은 통나무집이에요 (54쪽).'],
      hide: HIDE_ELSE,
    },
  },
  polar: {
    roof: { steep: FREE('지붕'), gentle: FREE('지붕'), flat: FREE('지붕') },
    floor: { ground: FREE('바닥'), raised: FREE('바닥'), ondol: FREE('바닥') },
    window: { small: FREE('창'), mid: FREE('창'), many: FREE('창') },
    wall: {
      hide: ['ok', '순록을 따라 옮겨 다니기 좋게 동물의 가죽으로 이동식 가옥 춤을 지어요 (54쪽).'],
      log: ['bad', '순록을 따라 옮겨 다니며 살아서 쉽게 걷어 옮길 수 있는 집이 필요해요 (54쪽).'],
      wood: ['bad', '순록을 따라 옮겨 다니며 살아서 쉽게 걷어 옮길 수 있는 집이 필요해요 (54쪽).'],
      hanok: ['bad', '순록을 따라 옮겨 다니며 살아서 쉽게 걷어 옮길 수 있는 집이 필요해요 (54쪽).'],
      mud: ['bad', '순록을 따라 옮겨 다니며 살아서 쉽게 걷어 옮길 수 있는 집이 필요해요 (54쪽).'],
    },
  },
};

/** 가죽 텐트를 고르면 지붕, 바닥, 창은 텐트 모양에 들어가 따로 고르지 않는다 */
export const isTent = (choice) => choice?.wall === 'hide';
export const usedParts = (choice) => (isTent(choice) ? ['wall'] : PART_IDS);

/** 이 기후에서 교과서 근거(ok)가 있는 부분 */
export function keyParts(climateId) {
  const r = RULES[climateId];
  return PART_IDS.filter((p) => Object.values(r[p]).some(([s]) => s === 'ok'));
}

/** 교과서와 맞는 조합(정답). 근거가 없는 부분은 null */
export function answerFor(climateId) {
  const r = RULES[climateId];
  const out = {};
  for (const p of PART_IDS) out[p] = Object.entries(r[p]).find(([, [s]]) => s === 'ok')?.[0] ?? null;
  return out;
}

/**
 * 고른 집을 기후 카드에 견준다.
 * choice: { roof, floor, window, wall } (고르지 않은 부분은 null)
 * 돌려줌: { parts: [{ part, opt, s, why }], missing: [부분], ok, need, allOk }
 */
export function judge(climateId, choice) {
  const r = RULES[climateId];
  const tent = isTent(choice);
  const missing = (tent ? ['wall'] : PART_IDS).filter((p) => !choice[p]);
  const parts = PART_IDS.map((part) => {
    const opt = choice[part] ?? null;
    if (tent && part !== 'wall') {
      const needs = Object.values(r[part]).some(([s]) => s === 'ok');
      return needs
        ? { part, opt: null, s: 'bad', why: `가죽 텐트로는 이 기후에 맞는 ${PARTS.find((p) => p.id === part).label}을 만들 수 없어요.` }
        : { part, opt: null, s: 'tent', why: '가죽 텐트는 지붕과 벽이 한 몸이에요.' };
    }
    if (!opt) return { part, opt: null, s: 'none', why: '아직 고르지 않았어요.' };
    const [s, why] = r[part][opt];
    return { part, opt, s, why };
  });
  const keys = keyParts(climateId);
  const ok = parts.filter((p) => keys.includes(p.part) && p.s === 'ok').length;
  return { parts, missing, ok, need: keys.length, allOk: missing.length === 0 && ok === keys.length };
}

// ---------- 3D 집 값 ----------
// 집 값(house params): { type, pitch 0~1(0 평평, 1 급함), eaves 0~1(처마 길이), lift 0~1(바닥 띄운 높이),
//   ondol bool(대청마루와 온돌), win 0~1(창 크기와 수), wallT 0~1(벽 두께) }
// type: 'tent' 가죽 텐트, 'log' 통나무, 'wood' 나무 판자, 'hanok' 나무 기둥과 주춧돌, 'mud' 흙과 모래, 'plain' 아직 고르지 않음
const ROOF_PITCH = { steep: 1, gentle: 0.4, flat: 0 };
const WIN = { small: 0.12, mid: 0.5, many: 1 };
const WALL_T = { log: 0.45, wood: 0.12, hanok: 0.25, mud: 1, plain: 0.2 };

/** 「내가 지어 보기」에서 고른 부분으로 집 값 만들기 */
export function choiceToHouse(choice) {
  const type = choice.wall || 'plain';
  if (type === 'hide') return { type: 'tent', pitch: 1, eaves: 0, lift: 0, ondol: false, win: 0, wallT: 0 };
  const pitch = ROOF_PITCH[choice.roof] ?? 0.4;
  return {
    type,
    pitch,
    eaves: choice.roof === 'steep' ? 1 : choice.roof === 'gentle' ? 0.45 : 0.08,
    lift: choice.floor === 'raised' ? 1 : 0,
    ondol: choice.floor === 'ondol',
    win: WIN[choice.window] ?? 0.5,
    wallT: WALL_T[type] ?? 0.2,
  };
}

/** 「기후 바꿔 보기」: 기온 t(0 추움~1 더움), 강수량 p(0 적음~1 많음)으로 가까운 교과서 기후 */
export function regionOf(t, p) {
  if (t < 0.18) return 'polar';
  if (t < 0.42) return 'cold';
  if (p < 0.3) return 'dry';
  if (t >= 0.72 && p >= 0.55) return 'tropical';
  return 'temperate';
}

/** 교과서 다섯 집으로 바로 가는 슬라이더 자리 */
export const PRESETS = {
  polar: { t: 0.08, p: 0.3 },
  cold: { t: 0.3, p: 0.45 },
  temperate: { t: 0.58, p: 0.7 },
  tropical: { t: 0.92, p: 0.92 },
  dry: { t: 0.88, p: 0.08 },
};

/**
 * 기온, 강수량 → 집 값. 재료와 모양은 가까운 교과서 기후를 따르고,
 * 지붕 경사와 처마는 강수량(89쪽: 비가 많으면 급한 지붕, 긴 처마), 바닥 띄움은 덥고 습할수록(54쪽 ❸),
 * 창은 덥고 습할수록 크게(54쪽 ❸ ❹), 메마를수록 작게(54쪽 ❺) 매끄럽게 바뀐다.
 */
export function climateToHouse(t, p) {
  const region = regionOf(t, p);
  const wet = smooth(0.25, 0.85, p);
  if (region === 'polar') return { region, type: 'tent', pitch: 1, eaves: 0, lift: 0, ondol: false, win: 0, wallT: 0 };
  const humidHot = smooth(0.55, 0.95, t) * smooth(0.35, 0.8, p);
  const dryness = 1 - smooth(0.12, 0.45, p);
  const base = {
    region,
    pitch: wet,
    eaves: smooth(0.4, 0.95, p),
    lift: 0,
    ondol: false,
    win: clamp(0.15 + 0.85 * humidHot - 0.5 * dryness),
    wallT: 0.2,
  };
  if (region === 'dry') return { ...base, type: 'mud', pitch: 0, eaves: 0.05, win: clamp(0.25 - 0.2 * dryness), wallT: 0.7 + 0.3 * dryness };
  if (region === 'cold') return { ...base, type: 'log', pitch: 0.55 + 0.45 * wet, eaves: 0.25 + 0.5 * base.eaves, win: 0.4, wallT: 0.45 };
  if (region === 'tropical') return { ...base, type: 'wood', pitch: 0.6 + 0.4 * wet, lift: clamp(0.4 + 0.6 * humidHot), win: Math.max(0.75, base.win), wallT: 0.12 };
  return { ...base, type: 'hanok', pitch: 0.45 + 0.55 * wet, eaves: 0.45 + 0.55 * base.eaves, ondol: true, win: Math.max(0.8, base.win), wallT: 0.25 };
}

/** 집 값을 읽는 말 (「기후 바꿔 보기」 수치 띠, 화면 읽기 글) */
export function describeHouse(hp) {
  if (hp.type === 'tent') return { roof: '원뿔 텐트', eaves: '없어요', floor: '땅 위', window: '없어요', wall: '동물 가죽' };
  const WALL = { log: '통나무', wood: '나무 판자', hanok: '나무 기둥과 주춧돌', mud: '흙과 모래', plain: '아직 고르지 않음' };
  return {
    roof: hp.pitch < 0.15 ? '평평해요' : hp.pitch < 0.6 ? '완만해요' : '급해요',
    eaves: hp.eaves < 0.3 ? '짧아요' : hp.eaves < 0.7 ? '보통이에요' : '길어요',
    floor: hp.ondol ? '대청마루와 온돌' : hp.lift > 0.25 ? '높이 띄웠어요' : '땅에 붙였어요',
    window: hp.win < 0.3 ? '작아요' : hp.win < 0.7 ? '보통이에요' : '크고 많아요',
    wall: WALL[hp.type] ?? '',
  };
}

/** 슬라이더 값을 말로 (숫자 경계를 내세우지 않는다) */
export const tempWord = (t) => (t < 0.18 ? '아주 추워요' : t < 0.42 ? '추워요' : t < 0.72 ? '따뜻한 편이에요' : '더워요');
export const rainWord = (p) => (p < 0.15 ? '아주 적어요' : p < 0.3 ? '적어요' : p < 0.6 ? '보통이에요' : p < 0.8 ? '많아요' : '아주 많아요');

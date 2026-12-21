// © 2026 김용현
// 산맥이 비를 만든다: 공기 덩이 모형 (순수 함수, 브라우저와 Node 시험에서 같이 쓴다)
//
// 남북 단면(왼쪽 남쪽 벵골만 → 오른쪽 북쪽 티베트고원)을 따라 공기 덩이 하나가 바람을 타고 지나간다.
//   - 공기 덩이는 수증기 양 q(0~1, 모형 값)를 갖는다. q 가 Q_DRY 보다 많은 몫(e = q - Q_DRY)만 비가 될 수 있다.
//   - 땅이 높아지면 공기 덩이가 따라 올라가며 식어서, 오른 높이 dz 만큼 e 의 일부가 비로 떨어진다: e 가 exp(-dz / H_RISE) 로 줄어든다.
//     (오르는 높이에 비례: 조금 오를 때 내리는 비 ≈ e × dz / H_RISE)
//   - 평평한 땅 위에서도 조금씩 비가 내린다(1km 마다 e 의 K_FLAT 만큼). 내려가는 비탈에서는 비가 내리지 않는다.
//   - 바다 위에서는 바다가 수증기를 계속 채워 주므로 q 가 줄지 않는다(바다 위 비는 K_FLAT 만큼 내리기만 한다).
// 수치는 원리를 보여 주려고 정한 값이다(실제 관측값이 아님). 산 높이 h(0~1)는 저지보다 높은 부분을 통째로 h 배 한다.

export const L = 1000;          // 단면 길이(km, 간추린 그림)
export const DX = 5;            // 계산 간격(km)
export const COAST = 200;       // 해안선
export const LOW_Z = 10;        // 저지 높이(m)
export const H_RISE = 1500;     // 이만큼 오르면 비가 될 수 있는 수증기가 e 배(약 37%)로 준다(m)
export const K_FLAT = 1 / 500;  // 평평한 땅에서 1km 마다 비로 떨어지는 몫
export const Q_DRY = 0.25;      // 이보다 적은 수증기는 비가 되지 않는다(모형 값)
export const K_SEA = 0.25;      // 바다 위 비는 평지 비의 이만큼(바다 위 비는 이 자료의 관심 밖이라 작게)
export const SEASONS = {
  summer: { q0: 0.95, from: 'south', label: '여름', wind: '바다에서 육지로 부는 바람' },
  winter: { q0: 0.15, from: 'north', label: '겨울', wind: '육지에서 바다로 부는 바람' },
};

// 지역 구간(km). 막대와 게이지가 이 구간을 쓴다
export const ZONES = {
  sea: [0, COAST],
  lowland: [COAST, 400],      // 방글라데시 저지
  cherra: [400, 450],         // 체라푼지가 있는 산지의 남쪽 비탈(바람을 받는 쪽)
  himalaya: [620, 800],       // 히말라야산맥 남쪽 비탈
  lee: [850, L],              // 산 너머(티베트고원 쪽)
  catchment: [COAST, 800],    // 방글라데시 쪽으로 물이 모이는 곳(해안에서 히말라야 능선까지)
};
export const CHERRA_X = 450;   // 체라푼지 자리(산지 남쪽 끝 위)
export const CREST_X = 800;    // 히말라야 능선
export const CHERRA_Z = 1364;  // 교과서 20쪽 사진 속 안내판의 체라푼지 해발 고도(m)

const smooth = (t) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };
const ramp = (x, x0, x1, z0, z1) => z0 + (z1 - z0) * smooth((x - x0) / (x1 - x0));

/** 산이 그대로일 때 땅 높이(m) */
export function groundFull(x) {
  if (x < COAST) return 0;
  if (x < 400) return LOW_Z;
  if (x < 450) return ramp(x, 400, 450, LOW_Z, CHERRA_Z);          // 체라푼지 산지 남쪽 비탈
  if (x < 510) return ramp(x, 450, 510, CHERRA_Z, 1450);
  if (x < 560) return ramp(x, 510, 560, 1450, 60);                 // 산지 북쪽 내리막
  if (x < 620) return 60;                                          // 골짜기
  if (x < 800) {                                                   // 히말라야 남쪽 비탈(봉우리 몇 개)
    const base = ramp(x, 620, 800, 60, 6600);
    const bumps = x > 690 ? 380 * Math.sin((x - 690) / 22) ** 2 * smooth((x - 690) / 60) : 0;
    return base + bumps;
  }
  if (x < 850) return ramp(x, 800, 850, 6600, 4600);               // 북쪽 내리막
  return 4600 + 120 * Math.sin((x - 850) / 30);                    // 티베트고원
}

/** 산 높이 h(0~1)일 때 땅 높이. 바다는 0, 저지보다 높은 부분을 h 배 */
export function ground(x, h = 1) {
  if (x < COAST) return 0;
  return LOW_Z + h * (groundFull(x) - LOW_Z);
}

/**
 * 한 계절 동안 바람이 계속 불 때, 공기 덩이가 단면을 지나며 내리는 비.
 * 돌려줌: { xs, z, q, rain }  rain[i] = 칸 i(xs[i] ~ xs[i]+DX)에 내린 비(모형 값, 한 철 합)
 * q[i] 는 공기 덩이가 칸 i 에 들어올 때의 수증기 양.
 */
export function profile(season = 'summer', h = 1) {
  const S = SEASONS[season];
  if (!S) throw new Error(`profile(): 계절 '${season}' 없음`);
  const n = Math.round(L / DX);
  const xs = Array.from({ length: n }, (_, i) => i * DX);
  const z = xs.map((x) => ground(x + DX / 2, h));
  const q = new Array(n).fill(0);
  const rain = new Array(n).fill(0);
  const order = S.from === 'south' ? xs.map((_, i) => i) : xs.map((_, i) => n - 1 - i);
  let qq = S.q0;
  let prevZ = null;
  for (const i of order) {
    q[i] = qq;
    const x = xs[i] + DX / 2;
    const zi = z[i];
    const e = Math.max(0, qq - Q_DRY);
    if (x < COAST) {
      // 바다: 수증기가 다시 채워진다
      rain[i] = e * K_FLAT * K_SEA * DX;
      qq = S.q0;
    } else {
      const dz = prevZ == null ? 0 : zi - prevZ;
      let r = 0;
      if (dz > 0) r += e * (1 - Math.exp(-dz / H_RISE));          // 오르막: 오른 높이에 비례
      if (dz >= -1e-9) r += (e - r) * K_FLAT * DX;               // 평지와 오르막: 조금씩
      r = Math.min(r, e);                                        // 내리막(dz < 0): 비 없음
      rain[i] = r;
      qq -= r;
    }
    prevZ = zi;
  }
  return { xs, z, q, rain };
}

/** 구간 [a, b) 의 비 합 */
export function sumZone(p, [a, b]) {
  let s = 0;
  for (let i = 0; i < p.xs.length; i++) {
    const x = p.xs[i] + DX / 2;
    if (x >= a && x < b) s += p.rain[i];
  }
  return s;
}

/** 막대용: binKm 간격으로 묶은 비 */
export function bins(p, binKm = 50) {
  const out = new Array(Math.round(L / binKm)).fill(0);
  for (let i = 0; i < p.xs.length; i++) out[Math.min(out.length - 1, Math.floor((p.xs[i] + DX / 2) / binKm))] += p.rain[i];
  return out;
}

// 기준: 산이 그대로인 여름 한 철 = 100
const REF = (() => {
  const p = profile('summer', 1);
  return { cherra: sumZone(p, ZONES.cherra), catchment: sumZone(p, ZONES.catchment), binMax: Math.max(...bins(p)) };
})();
export const REF_BIN_MAX = REF.binMax;

/**
 * 결과 요약(모형 값). cherra, lee 는 「산이 그대로인 여름 한 철의 체라푼지 = 100」 기준,
 * flood 는 방글라데시 쪽으로 모이는 비를 같은 기준(산이 그대로인 여름 = 1)으로 나눈 값.
 */
export function summary(season = 'summer', h = 1) {
  const p = profile(season, h);
  return {
    cherra: (sumZone(p, ZONES.cherra) / REF.cherra) * 100,
    lee: (sumZone(p, ZONES.lee) / REF.cherra) * 100,
    sea: (sumZone(p, ZONES.sea) / REF.cherra) * 100,
    flood: sumZone(p, ZONES.catchment) / REF.catchment,
    peakX: p.xs[p.rain.indexOf(Math.max(...p.rain))] + DX / 2,
    leeQ: p.q[season === 'summer' ? p.q.length - 1 : 0],
  };
}

/** 바람의 앞머리가 x 에 닿는 때(계절 진행 0~1). 앞머리는 계절의 앞 FRONT 몫 동안 단면을 건넌다 */
export const FRONT = 0.25;
export function arrival(x, season = 'summer') {
  const d = SEASONS[season].from === 'south' ? x : L - x;
  return FRONT * Math.min(1, Math.max(0, d / L));
}

/** 계절 진행 t(0~1)까지 x 에 쌓인 몫(0~1). 앞머리가 닿은 뒤부터 고르게 쌓여 t=1 에 1 */
export function accumFrac(x, t, season = 'summer') {
  const a = arrival(x, season);
  if (t <= a) return 0;
  return Math.min(1, (t - a) / (1 - a));
}

export const FLOOD_HIGH = 0.8;
export const FLOOD_MID = 0.45;
/** 홍수 정도 낱말: 물 높이(0~1 넘을 수 있음) → 'low' | 'mid' | 'high' */
export function floodLevel(v) {
  if (v >= FLOOD_HIGH) return 'high';
  if (v >= FLOOD_MID) return 'mid';
  return 'low';
}

/** 교과서와 견주기 (사회 ① 20쪽, 서울은 기상청 평년값) */
export const RECORDS = {
  cherraRecord: 26470,     // 1860년 8월 ~ 1861년 7월, 교과서 20쪽 본문
  cherraSign: 11931.7,     // 교과서 20쪽 사진 속 안내판: 연평균 강수량(1973~2006)
  seoul: 1417.9,           // 기상청 평년값(1991~2020) 서울 연 강수량
};
export const ratio = (a, b) => a / b;

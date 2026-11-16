// © 2026 김용현
// 공급망 끊기: 순수 계산부(DOM 없음, Node 시험 대상).
// 교과서: 동아출판 중등 사회1 14쪽 사회 탐탐 「내 자동차는 도대체 언제 출고되지?」
// 생각은 하나뿐이다: 자동차는 부품 10개가 모두 있어야 완성된다. 한 나라에서 부품 하나가 안 오면 차를 못 만든다.
// 늦어지는 주 수, 사건과 부품의 연결(교과서 세 개 밖), 대신 보내 주는 나라는 설명을 위해 가정한 값이다.

// 부품과 생산지: 교과서 그대로. lon/lat 은 지도에 점을 찍을 자리(나라 안 대략의 위치, 도시를 뜻하지 않음).
export const PARTS = [
  { id: 'glass', name: '유리', country: '프랑스', iso: '250', lon: 2.4, lat: 48.6 },
  { id: 'aircon', name: '에어컨', country: '일본', iso: '392', lon: 139.2, lat: 36.0 },
  { id: 'airbag', name: '에어백', country: '이탈리아', iso: '380', lon: 12.0, lat: 43.3 },
  { id: 'audio', name: '오디오', country: '독일', iso: '276', lon: 9.8, lat: 51.2 },
  { id: 'wheel', name: '운전대', country: '미국', iso: '840', lon: -84.5, lat: 41.5 },
  { id: 'wire', name: '전선 묶음', country: '중국', iso: '156', lon: 120.6, lat: 31.0 },
  { id: 'bumper', name: '범퍼', country: '중국', iso: '156', lon: 116.4, lat: 38.4 },
  { id: 'tire', name: '타이어', country: '대한민국', iso: '410', lon: 127.4, lat: 36.4 },
  { id: 'mirror', name: '사이드 미러', country: '프랑스', iso: '250', lon: 0.6, lat: 45.6 },
  { id: 'chip', name: '반도체', country: '미국', iso: '840', lon: -97.7, lat: 30.8 },
];
export const FACTORY = { name: '조립 공장', country: '대한민국', iso: '410', lon: 129.2, lat: 35.6 };

// 사건: 부품마다 하나. book = 교과서 말풍선에 나온 사건. weeks = 출고가 늦어지는 주 수(가정한 값)
export const EVENTS = [
  { id: 'texas', part: 'chip', weeks: 6, book: true, title: '텍사스 한파와 정전',
    text: '기록적인 한파와 폭설로 전기가 모자라 정전이 일어났어요. 반도체 공장이 멈췄어요.' },
  { id: 'lockdown', part: 'wire', weeks: 4, book: true, title: '도시 봉쇄',
    text: '감염병이 퍼지는 것을 막으려고 도시를 봉쇄했어요. 전선 묶음을 보낼 수 없었어요.' },
  { id: 'gas', part: 'glass', weeks: 3, book: true, title: '전쟁으로 천연가스 부족',
    text: '러시아와 우크라이나의 전쟁으로 유리를 만드는 데 필요한 천연가스가 모자랐어요.' },
  { id: 'quake', part: 'aircon', weeks: 5, book: false, title: '큰 지진과 지진 해일',
    text: '2011년 동일본 대지진으로 부품 공장과 항구가 큰 피해를 입었어요.' },
  { id: 'flood', part: 'airbag', weeks: 3, book: false, title: '큰 홍수',
    text: '2023년 이탈리아 북부에 큰비가 내려 강이 넘치고 공장이 물에 잠겼어요.' },
  { id: 'rhine', part: 'audio', weeks: 2, book: false, title: '라인강 물 부족',
    text: '2022년 가뭄으로 라인강 물이 줄어 짐을 실은 배가 다니기 어려웠어요.' },
  { id: 'port', part: 'wheel', weeks: 3, book: false, title: '항구 혼잡',
    text: '2021년 미국 서부 항구에 배와 컨테이너가 몰려 짐을 제때 보내지 못했어요.' },
  { id: 'power', part: 'bumper', weeks: 2, book: false, title: '전력 부족',
    text: '2021년 중국 여러 지역에서 전기가 모자라 공장 가동을 줄였어요.' },
  { id: 'fire', part: 'tire', weeks: 2, book: false, title: '공장 화재',
    text: '2023년 대전의 타이어 공장에 큰불이 나 생산이 멈췄어요.' },
  { id: 'strike', part: 'mirror', weeks: 2, book: false, title: '정유소 파업',
    text: '2022년 정유소 파업으로 기름이 모자라 트럭이 짐을 나르기 어려웠어요.' },
].map((e) => {
  const p = PARTS.find((x) => x.id === e.part);
  return { ...e, country: p.country, iso: p.iso };
});

// 다른 나라에서도 받기: 부품마다 대신 보내 줄 나라(가정한 값)
export const BACKUPS = {
  chip: { country: '대만', iso: '158', lon: 121.0, lat: 23.8 },
  wire: { country: '베트남', iso: '704', lon: 105.8, lat: 20.6 },
  glass: { country: '인도', iso: '356', lon: 77.5, lat: 23.0 },
  aircon: { country: '말레이시아', iso: '458', lon: 102.0, lat: 3.8 },
  airbag: { country: '튀르키예', iso: '792', lon: 35.0, lat: 39.0 },
  audio: { country: '필리핀', iso: '608', lon: 121.5, lat: 14.0 },
  wheel: { country: '멕시코', iso: '484', lon: -102.0, lat: 23.5 },
  bumper: { country: '인도네시아', iso: '360', lon: 107.5, lat: -6.8 },
  tire: { country: '태국', iso: '764', lon: 101.0, lat: 15.5 },
  mirror: { country: '모로코', iso: '504', lon: -6.5, lat: 32.5 },
};

export const partById = (id) => PARTS.find((p) => p.id === id);
export const eventById = (id) => EVENTS.find((e) => e.id === id);

/**
 * 지금 상황의 결과.
 * arrived: 공장에 도착한 부품 id 목록, cut: 일어난 사건 id 목록, backup: 다른 나라에서도 받는지
 * 사건이 난 부품은 원래 나라에서 오지 않는다(이미 와 있던 것도 다 써 버렸다고 본다).
 * 돌려주는 값 kind: 'idle'(아직 하나도 안 옴) | 'coming'(오는 중) | 'ok'(완성) | 'cut'(못 만듦) | 'backup'(대신 받아 완성)
 */
export function outcome({ arrived = [], cut = [], backup = false } = {}) {
  const evs = cut.map((id) => {
    const e = eventById(id);
    if (!e) throw new Error(`사건 없음: ${id}`);
    return e;
  });
  const cutParts = new Set(evs.map((e) => e.part));
  const got = new Set(arrived);
  const present = PARTS.filter((p) => (cutParts.has(p.id) ? backup : got.has(p.id)));
  const missing = PARTS.filter((p) => !present.includes(p));
  const have = present.length;
  let kind;
  if (cutParts.size && !backup) kind = 'cut';
  else if (have === PARTS.length) kind = cutParts.size ? 'backup' : 'ok';
  else kind = got.size ? 'coming' : 'idle';
  return {
    kind,
    have,
    built: have === PARTS.length,
    missing,
    cutParts: [...cutParts].map(partById),
    events: evs,
    delayWeeks: kind === 'cut' ? Math.max(...evs.map((e) => e.weeks)) : 0,
  };
}

/** 받침 있는 글자로 끝나는지(조사 고르기) */
export function hasBatchim(word) {
  const c = word.charCodeAt(word.length - 1);
  if (c < 0xac00 || c > 0xd7a3) return false;
  return (c - 0xac00) % 28 !== 0;
}
export const iGa = (w) => `${w}${hasBatchim(w) ? '이' : '가'}`;
export const eulReul = (w) => `${w}${hasBatchim(w) ? '을' : '를'}`;

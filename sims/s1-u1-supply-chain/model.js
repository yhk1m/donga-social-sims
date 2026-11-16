// © 2026 김용현
// 공급망 끊기: 순수 계산부(DOM 없음, Node 시험 대상).
// 교과서: 동아출판 중등 사회1 14쪽 사회 탐탐 「내 자동차는 도대체 언제 출고되지?」
// 생각은 하나뿐이다: 자동차는 부품 10개가 모두 있어야 완성된다. 한 나라에서 부품 하나가 안 오면 차를 못 만든다.
// 늦어지는 주 수는 설명을 위한 「모형 수치」다.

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

// 사건: 교과서 말풍선 세 개. weeks = 출고가 늦어지는 주 수(모형 수치)
export const EVENTS = [
  { id: 'texas', part: 'chip', country: '미국', iso: '840', weeks: 6, title: '텍사스 한파와 정전',
    text: '기록적인 한파와 폭설로 전기가 모자라 정전이 일어났어요. 반도체 공장이 멈췄어요.' },
  { id: 'lockdown', part: 'wire', country: '중국', iso: '156', weeks: 4, title: '도시 봉쇄',
    text: '감염병이 퍼지는 것을 막으려고 도시를 봉쇄했어요. 전선 묶음을 보낼 수 없었어요.' },
  { id: 'gas', part: 'glass', country: '프랑스', iso: '250', weeks: 3, title: '전쟁으로 천연가스 부족',
    text: '러시아와 우크라이나의 전쟁으로 유리를 만드는 데 필요한 천연가스가 모자랐어요.' },
];

// 다른 나라에서도 받기: 사건이 난 부품을 대신 보내 줄 나라(가정)
export const BACKUPS = {
  chip: { country: '대만', iso: '158', lon: 121.0, lat: 23.8 },
  wire: { country: '베트남', iso: '704', lon: 105.8, lat: 20.6 },
  glass: { country: '인도', iso: '356', lon: 77.5, lat: 23.0 },
};

export const partById = (id) => PARTS.find((p) => p.id === id);
export const eventById = (id) => EVENTS.find((e) => e.id === id);

/**
 * 지금 상황의 결과.
 * eventId: 일어난 사건(없으면 null), backup: 다른 나라에서도 받는지
 * 돌려주는 값: { kind: 'ok'|'cut'|'backup', event, part, from, have, built, delayWeeks }
 *   have = 공장에 와 있는 부품 수(10개 중), from = 대신 보내 준 나라(backup 일 때)
 */
export function outcome(eventId = null, backup = false) {
  const ev = eventId ? eventById(eventId) : null;
  if (eventId && !ev) throw new Error(`사건 없음: ${eventId}`);
  if (!ev) return { kind: 'ok', event: null, part: null, from: null, have: PARTS.length, built: true, delayWeeks: 0 };
  const part = partById(ev.part);
  if (backup) return { kind: 'backup', event: ev, part, from: BACKUPS[ev.part], have: PARTS.length, built: true, delayWeeks: 0 };
  return { kind: 'cut', event: ev, part, from: null, have: PARTS.length - 1, built: false, delayWeeks: ev.weeks };
}

/** 받침 있는 글자로 끝나는지(조사 고르기) */
export function hasBatchim(word) {
  const c = word.charCodeAt(word.length - 1);
  if (c < 0xac00 || c > 0xd7a3) return false;
  return (c - 0xac00) % 28 !== 0;
}
export const iGa = (w) => `${w}${hasBatchim(w) ? '이' : '가'}`;
export const eulReul = (w) => `${w}${hasBatchim(w) ? '을' : '를'}`;

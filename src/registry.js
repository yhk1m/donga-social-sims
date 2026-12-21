// © 2026 김용현
// 자료 목록. 새 자료를 만들면 여기에 한 줄 추가한다.
// page 는 교과서 인쇄 쪽수(PDF 쪽수 아님).
export const BOOKS = [
  { id: 's1', title: '중학 사회 ①', level: '중학교', subject: '사회 ①' },
  { id: 's2', title: '중학 사회 ②', level: '중학교', subject: '사회 ②' },
  { id: 't1', title: '고등 통합사회 1', level: '고등학교', subject: '통합사회 1' },
  { id: 't2', title: '고등 통합사회 2', level: '고등학교', subject: '통합사회 2' },
  { id: 'atlas', title: '중학 사회과 부도', level: '중학교', subject: '사회과 부도' },
];

export const SIMS = [
  { id: 's1-u1-sunlight', book: 's1', unit: 'Ⅰ. 지역의 다양성', page: 9, title: '위도별 태양 에너지: 레이저 비유', kind: '3D' },
  { id: 't1-u5-channelization', book: 't1', unit: 'Ⅴ. 생활공간과 사회', page: 124, title: '하천 직강화와 범람', kind: '3D' },
  { id: 't1-u5-metro', book: 't1', unit: 'Ⅴ. 생활공간과 사회', page: 124, title: '대도시권 형성 과정', kind: '3D' },
  { id: 't1-u5-traffic', book: 't1', unit: 'Ⅴ. 생활공간과 사회', page: null, title: '시간대별 도로 통행 속도', kind: '지도' },
  { id: 't1-u5-extinction', book: 't1', unit: 'Ⅴ. 생활공간과 사회', page: null, title: '지방 소멸 위험 카토그램', kind: '지도' },
  { id: 't1-u5-ballast', book: 't1', unit: 'Ⅴ. 생활공간과 사회', page: 138, title: '선박 평형수와 외래 생물종', kind: '3D' },
  { id: 's1-u5-tnc', book: 's1', unit: 'Ⅴ. 아메리카', page: 94, title: '초국적 기업의 발달 과정', kind: '지도' },
  { id: 's1-u6-garbage-patch', book: 's1', unit: 'Ⅵ. 오세아니아와 극지방', page: 108, title: '태평양 거대 쓰레기 지대의 형성', kind: '지도' },
  { id: 's1-u6-northeast-route', book: 's1', unit: 'Ⅵ. 오세아니아와 극지방', page: 113, title: '북동 항로와 기존 항로 비교', kind: '지도' },
  { id: 's1-u6-arctic-claims', book: 's1', unit: 'Ⅵ. 오세아니아와 극지방', page: 115, title: '북극 영유권 주장', kind: '지도' },
  { id: 's1-u1-time-map', book: 's1', unit: 'Ⅰ. 세계화 시대, 지리의 힘', page: 13, title: '줄어드는 지도: 교통수단과 시간 거리', kind: '지도' },
  { id: 's1-u1-supply-chain', book: 's1', unit: 'Ⅰ. 세계화 시대, 지리의 힘', page: 14, title: '공급망 끊기: 부품 하나가 멈추면', kind: '지도' },
  { id: 's1-u2-pyramid', book: 's1', unit: 'Ⅱ. 아시아', page: 36, title: '인구 피라미드 비교', kind: '그래프' },
  { id: 't1-u1-sun-window', book: 't1', unit: 'Ⅰ. 통합적 관점', page: 13, title: '우리 집 창은 어느 쪽? 남반구의 햇빛', kind: '3D' },
  { id: 't1-u5-smog', book: 't1', unit: 'Ⅴ. 생활공간과 사회', page: 128, title: '스모그 뚜껑: 기온 역전과 런던 스모그', kind: '2D' },
  { id: 's1-u5-altitude', book: 's1', unit: 'Ⅴ. 아메리카', page: 87, title: '고도 엘리베이터: 적도의 저지와 고산 도시', kind: '2D' },
  { id: 's1-u2-mountain-rain', book: 's1', unit: 'Ⅱ. 아시아', page: 26, title: '산맥이 비를 만든다: 계절풍과 체라푼지', kind: '2D' },
  { id: 's1-u4-shifting', book: 's1', unit: 'Ⅳ. 아프리카', page: 68, title: '숲을 태우고 옮겨 가는 농사: 이동식 화전 농업', kind: '2D' },
  { id: 's1-u2-shoe-factory', book: 's1', unit: 'Ⅱ. 아시아', page: 40, title: '신발 공장은 어디로: 임금 따라 옮겨 가는 공장', kind: '지도' },
  { id: 't1-u3-climate-house', book: 't1', unit: 'Ⅲ. 자연환경과 인간', page: 54, title: '기후에 맞는 집 짓기', kind: '3D' },
  { id: 't1-u3-wildfire', book: 't1', unit: 'Ⅲ. 자연환경과 인간', page: 63, title: '산불은 어떻게 번질까: 확산과 대응', kind: '2D' },
  { id: 't1-u5-nanjido', book: 't1', unit: 'Ⅴ. 생활공간과 사회', page: 130, title: '난지도에서 월드컵 공원까지', kind: '3D' },
  { id: 'atlas-u1-world', book: 'atlas', unit: 'Ⅰ. 세계화 시대, 지리의 힘', page: 8, title: '사회과부도 세계화 시대, 지리의 힘', kind: '지도' },
  { id: 'atlas-u2-asia', book: 'atlas', unit: 'Ⅱ. 아시아', page: 16, title: '사회과부도 아시아', kind: '지도' },
  { id: 'atlas-u3-europe', book: 'atlas', unit: 'Ⅲ. 유럽', page: 26, title: '사회과부도 유럽', kind: '지도' },
  { id: 'atlas-u4-africa', book: 'atlas', unit: 'Ⅳ. 아프리카', page: 34, title: '사회과부도 아프리카', kind: '지도' },
  { id: 'atlas-u5-americas', book: 'atlas', unit: 'Ⅴ. 아메리카', page: 40, title: '사회과부도 아메리카', kind: '지도' },
  { id: 'atlas-u6-oceania-polar', book: 'atlas', unit: 'Ⅵ. 오세아니아와 극지방', page: 48, title: '사회과부도 오세아니아와 극지방', kind: '지도' },
  { id: 'atlas-hub', book: 'atlas', unit: '모음', page: null, title: '사회과부도 모음', kind: '모음' },
];

// © 2026 김용현
// src/atlas/hubData.js — 「사회과부도 모음」 카드 자료(순수 함수, DOM 없음). 조각(sims/atlas-hub)·Pages 보기 페이지(scripts/atlas/hub_page.mjs)·테스트가 같이 쓴다.
//   hubUnits({ sims, versions, topicsOf })  registry SIMS + docs/versions.json + 단원별 topics 제목 → 교과서 단원 순서 카드 목록
//   단원 = registry 에서 book 'atlas' 이고 unit 이 「Ⅱ. 아시아」처럼 로마 숫자로 시작하는 자료. 공개(versions.json 에 버전 있음)면 카드,
//   아직이면 ATLAS_PLAN(설계 문서 notes/specs/2026-10-20-atlas-phase2-design.md 의 단원 표)에서 「준비 중」 카드.
//   새 단원은 registry 한 줄 + 공개(release)만으로 나타난다 — 이 파일을 고칠 필요 없음.

/** 공개 Pages 주소(끝 / 포함) */
export const PAGES_BASE = 'https://yhk1m.github.io/donga-social-sims/';
/** 썸네일 자리(docs/assets/atlas/hub/<id>.webp, scripts/atlas/hub_thumbs.mjs 가 만든다) */
export const HUB_THUMB_DIR = 'assets/atlas/hub/';

/** 앞으로 만들 단원(설계 문서 §5) — 공개 전 「준비 중」 카드용. 공개되면 registry 값이 이긴다. */
export const ATLAS_PLAN = [
  { id: 'atlas-u1-world', unit: 'Ⅰ. 세계화 시대, 지리의 힘', pages: [8, 15] },
  { id: 'atlas-u2-asia', unit: 'Ⅱ. 아시아', pages: [16, 25] },
  { id: 'atlas-u3-europe', unit: 'Ⅲ. 유럽', pages: [26, 33] },
  { id: 'atlas-u4-africa', unit: 'Ⅳ. 아프리카', pages: [34, 39] },
  { id: 'atlas-u5-americas', unit: 'Ⅴ. 아메리카', pages: [40, 47] },
  { id: 'atlas-u6-oceania-polar', unit: 'Ⅵ. 오세아니아와 극지방', pages: [48, 55] },
];

const ROMAN = 'ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ';

/** 「Ⅱ. 아시아」 → { order: 2, numeral: 'Ⅱ', name: '아시아' } | null(로마 숫자 단원이 아님) */
export function parseUnit(unit) {
  const m = /^\s*([Ⅰ-Ⅻ])\s*\.?\s*(.*)$/.exec(unit || '');
  if (!m) return null;
  return { order: ROMAN.indexOf(m[1]) + 1, numeral: m[1], name: m[2].trim() };
}

/** topics [{title, pages}] → [첫 쪽, 끝 쪽] | null */
export function pageRange(topics) {
  const ps = (topics || []).flatMap((t) => t.pages || []).filter(Number.isFinite);
  return ps.length ? [Math.min(...ps), Math.max(...ps)] : null;
}

/** [16, 25] → '16~25쪽' */
export const pagesText = (r) => (r ? (r[0] === r[1] ? `${r[0]}쪽` : `${r[0]}~${r[1]}쪽`) : '');

/**
 * 카드 목록(교과서 단원 순서 Ⅰ, Ⅱ, …).
 * @param {object} o
 * @param {Array} o.sims       registry SIMS
 * @param {object} o.versions  docs/versions.json ({id: [{v, date, note}]})
 * @param {(id:string)=>Array|null} o.topicsOf  단원 topics [{title, pages}] (없으면 null)
 * @param {Array} [o.plan]     준비 중 단원 표(기본 ATLAS_PLAN, 빈 배열이면 준비 중 카드 없음)
 * @returns {Array<{id, order, numeral, name, label, pages, topics, latest, status, url, thumb}>}
 *   status 'published' = 공개(url·thumb·latest 있음), 'planned' = 준비 중(url·thumb·latest 는 null)
 */
export function hubUnits({ sims, versions = {}, topicsOf = () => null, plan = ATLAS_PLAN }) {
  const byOrder = new Map();
  for (const s of sims) {
    if (s.book !== 'atlas') continue;
    const u = parseUnit(s.unit);
    if (!u) continue;
    const vers = versions[s.id] || [];
    if (!vers.length) continue; // 공개 전 → 아래 준비 중 단계에서
    const topics = topicsOf(s.id) || [];
    const latest = vers.at(-1);
    byOrder.set(u.order, {
      id: s.id, ...u, label: `${u.numeral}. ${u.name}`,
      pages: pageRange(topics) || plan.find((p) => p.id === s.id)?.pages || (s.page ? [s.page, s.page] : null),
      topics: topics.map((t) => t.title),
      latest: { v: latest.v, date: latest.date },
      status: 'published',
      url: `${PAGES_BASE}${s.id}/`,
      thumb: `${PAGES_BASE}${HUB_THUMB_DIR}${s.id}.webp`,
    });
  }
  for (const p of plan) {
    const u = parseUnit(p.unit);
    if (!u || byOrder.has(u.order)) continue;
    byOrder.set(u.order, {
      id: p.id, ...u, label: `${u.numeral}. ${u.name}`, pages: p.pages || null, topics: [],
      latest: null, status: 'planned', url: null, thumb: null,
    });
  }
  return [...byOrder.values()].sort((a, b) => a.order - b.order);
}

/** topics.json 전체 → 카드에 쓰는 몫만 [{title, pages}] (Vite 플러그인 ?titles·Node 스크립트가 같이 씀) */
export const topicTitles = (topics) => topics.map((t) => ({ title: t.title, pages: t.pages || [] }));

/**
 * 카드 하나의 모양(태그 나무) — 조각은 h()·icon() 으로, Pages 보기 페이지는 HTML 글로 그린다(같은 모양 한 곳에서).
 * 마디 = [tag, attrs, ...children] | 글 | ['@icon', 이름] | ['@img', attrs](불러오기 실패 → 자리 표시로 바꿈은 그리는 쪽에서).
 * @param u        hubUnits() 카드
 * @param o.href   공개 단원 링크(기본 u.url)
 * @param o.thumb  썸네일 주소(기본 u.thumb)
 * @param o.newTab true 면 새 창(target=_blank rel=noopener)
 * @param o.openText  열기 글(기본 '열기')
 * @param o.sep    쪽수, 주제 수, 갱신 날짜 사이 글(기본 ' · ' — Pages 보기 페이지. 조각은 v2 규칙대로 ', ')
 */
export function cardTree(u, { href = u.url, thumb = u.thumb, newTab = false, openText = '열기', sep = ' · ' } = {}) {
  const planned = u.status !== 'published';
  const meta = [pagesText(u.pages), u.topics.length ? `주제 ${u.topics.length}개` : null, planned ? null : `${u.latest.date} 갱신`].filter(Boolean).join(sep);
  const thumbNode = ['div', { class: 'ah-thumb' },
    planned
      ? ['div', { class: 'ah-ph' }, ['@icon', 'globe'], '준비 중']
      : ['@img', { class: 'ah-img', src: thumb, alt: `${u.label} 기본 화면`, loading: 'lazy', width: 640, height: 400 }],
    planned ? null : ['span', { class: 'ah-ver', title: `최신 버전 (${u.latest.date})` }, `v${u.latest.v}`],
  ];
  const body = ['div', { class: 'ah-body' },
    ['h2', { class: 'ah-name' }, ['span', { class: 'ah-numeral' }, `${u.numeral}.`], u.name],
    ['div', { class: 'ah-meta' }, meta],
    u.topics.length ? ['ul', { class: 'ah-topics', 'aria-label': '주제' }, ...u.topics.map((t) => ['li', { class: 'ah-topic' }, t])] : null,
    planned ? null : ['span', { class: 'ah-open' }, openText, ['@icon', newTab ? 'external' : 'next']],
  ];
  if (planned) return ['div', { class: 'ah-card is-planned', 'aria-disabled': 'true', dataset: { unit: u.id } }, thumbNode, body];
  return ['a', { class: 'ah-card is-link', href, ...(newTab ? { target: '_blank', rel: 'noopener' } : {}), dataset: { unit: u.id } }, thumbNode, body];
}

/**
 * 통합 세계 지도(모음 맨 위)의 모양 — cardTree 와 같은 마디 나무. 설계 notes/specs/2026-11-02-atlas-world-index-design.md
 * 새 마디 ['@sa', attrs, ...] = SVG 안 링크(조각은 dom.js s('a'), 페이지는 <a> — HTML 파서가 SVG 안에서 SVG a 로 만든다).
 * 단원 영역: 바다 = Ⅰ(구 둘레) → 북극해 원(Ⅵ, 탭 밖) → 육지 Ⅱ~Ⅵ 순서로 겹쳐 그림. 공개 단원은 링크(카드와 같은 href·target), 준비 중은 흐린 g.
 * @param units  hubUnits() 카드 목록
 * @param world  src/atlas/hubWorld.json
 * @param o.hrefOf  카드 → 링크(기본 u.url)   @param o.newTab  새 창
 */
// 지도 이름표는 작게(약 13px) 그려져 Ⅱ, Ⅲ 한 글자 모양은 막대가 붙어 보인다 → 로마자 글자로 쓰고 글자 사이를 띄운다(v2.css .ah-wnum)
const ROMAN_ASCII = { 'Ⅰ': 'I', 'Ⅱ': 'II', 'Ⅲ': 'III', 'Ⅳ': 'IV', 'Ⅴ': 'V', 'Ⅵ': 'VI', 'Ⅶ': 'VII', 'Ⅷ': 'VIII', 'Ⅸ': 'IX', 'Ⅹ': 'X', 'Ⅺ': 'XI', 'Ⅻ': 'XII' };
const asciiNumeral = (n) => String(n).replace(/[Ⅰ-Ⅻ]/g, (c) => ROMAN_ASCII[c]);

export function worldTree(units, world, { hrefOf = (u) => u.url, newTab = false } = {}) {
  const byKey = Object.fromEntries(units.map((u) => [`u${u.order}`, u]));
  // 이름표는 모든 영역과 국경선 뒤(맨 위)에 따로 모아 그린다: 영역 안에 두면 뒤에 그리는 영역의 국경선(흰 선)이 앞 영역 이름 글자를 가로지른다
  const labels = [];
  const area = (key, shapes, labelAt, extra = {}) => {
    const u = byKey[key];
    if (!u) return null;
    // 흰 테(뒤 층)와 글자(앞 층)를 따로: 한 text 에 paint-order 를 쓰면 글자마다 다음 글자의 테가 앞 글자를 덮는다
    const text = (cls) => ['text', { class: cls, x: labelAt[0], y: labelAt[1], 'text-anchor': 'middle' },
      ['tspan', { class: 'ah-wnum' }, `${asciiNumeral(u.numeral)}. `], u.name];
    if (labelAt) labels.push(['g', { class: `ah-wlabels${u.status !== 'published' ? ' is-planned' : ''}`, 'aria-hidden': 'true' }, text('ah-wlabel ah-whalo'), text('ah-wlabel')]);
    const kids = shapes.map((d) => ['path', { class: 'ah-wshape', d }]);
    const cls = `ah-warea ah-w-${key}${extra.cls ? ` ${extra.cls}` : ''}`;
    if (u.status !== 'published') return ['g', { class: `${cls} is-planned`, dataset: { unit: u.id } }, ['title', {}, `${u.label} (준비 중)`], ...kids];
    return ['@sa', { class: cls, href: hrefOf(u), ...(newTab ? { target: '_blank', rel: 'noopener' } : {}), 'aria-label': `${u.label} ${pagesText(u.pages)} 열기`, dataset: { unit: u.id }, ...extra.attrs }, ...kids];
  };
  const W = world.units;
  return ['svg', { class: 'ah-world', viewBox: `0 0 ${world.w} ${world.h}`, role: 'group', 'aria-label': '세계 지도: 대륙이나 바다를 누르면 그 단원이 열려요' },
    area('u1', [world.sphere], world.labelU1),
    // 북극해(Ⅵ)는 육지 밑에 깔아야 해서 앞에 그리고, 탭 순서는 아래 Ⅵ 육지 하나만(Ⅰ→Ⅱ→…→Ⅵ)
    area('u6', [world.arctic], null, { cls: 'is-arctic', attrs: { tabindex: '-1', 'aria-hidden': 'true' } }),
    ...['u2', 'u3', 'u4', 'u5', 'u6'].map((k) => area(k, [W[k].d], W[k].label)),
    ['path', { class: 'ah-wborders', d: world.borders, 'aria-hidden': 'true' }],
    ['path', { class: 'ah-wedge', d: world.sphere, 'aria-hidden': 'true' }],
    ['g', { class: 'ah-wlabels-top', 'aria-hidden': 'true' }, ...labels],
  ];
}

/**
 * 보기 페이지 주소 #<id> → 열 단원 id | null(모음 격자). ids = 공개 단원 id 배열.
 * 깨진 %-부호(#%E0%A4%A)·constructor·__proto__ 같은 객체 키는 모두 null. hub_page.mjs 가 이 함수 원문을 페이지 스크립트에 그대로 넣는다
 * (그래서 ES5 문법·바깥 이름 없이 씀).
 */
export function resolveHubHash(hash, ids) {
  var raw = String(hash || '').replace(/^#/, '');
  var id;
  try { id = decodeURIComponent(raw); } catch (e) { return null; }
  return ids.indexOf(id) >= 0 ? id : null;
}

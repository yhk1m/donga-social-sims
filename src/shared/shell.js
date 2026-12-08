// © 2026 김용현
// 자료 공통 셸: 동아 디자인 v2 수업 화면 틀 (donga-design 스킬 assets/lesson-shell.html 을 h() 로 옮긴 것).
// 규칙(EMBED_RULES.md)에 맞게 래퍼 div 안에서만 DOM 을 만든다.
//
// 각 자료(sims/<id>/main.js)는 이렇게 생긴 함수 하나를 default export 한다:
//   import { createShell } from '../../src/shared/shell.js';
//   export default function mount(root) {
//     const { stage, panel } = createShell(root, '<id>');
//     ... stage 에 캔버스/SVG, panel 에 조작 부품(h() 로 생성)
//   }
// root 는 래퍼 div(개발 미리보기에선 .ds-sim, 배포 조각에선 .ds-<id>). querySelector 는 root/stage/panel 에서만 쓴다(document.querySelector 금지).
//
// 틀 구조:  root.dc-lesson
//             header.dc-topbar   제목(가장 큼), 학교급 묶음, 설정 버튼, 설정판(전자칠판/태블릿, 밝게/어둡게, 패널 왼쪽/오른쪽, 상단바)
//             main.dc-stage.ds-body
//               div.ds-stage     자료 카드 (지도, 3D, 그래프)
//               aside.ds-panel   조작 패널 카드
//             div.dc-intro       로고 열림 화면 (한 번)
// 신호(root 에서): 'dc:layout' 설정이 바뀜, 'dc:intro-done' 열림 화면이 끝남.
// 칠판 모드 배율: root 의 --bk(1080 높이에서 약 2.15, 자료 카드 안 글자에 곱한다), --bkp(조작 패널 zoom). boardK(root) 로 읽는다.
import './donga2.css';
import './theme.css';
import { SIMS, BOOKS } from '../registry.js';
import { h, s } from './dom.js';
import { dongaLogo } from './dongaLogo.js';

const BASE_K = 2.15;
// 시험(가짜 DOM)에서도 돌도록 브라우저 기능은 있을 때만 쓴다
const mq = (q) => (typeof matchMedia === 'function' ? matchMedia(q).matches : false);
const emit = (root, type) => { if (typeof root.dispatchEvent === 'function' && typeof CustomEvent === 'function') root.dispatchEvent(new CustomEvent(type)); };
const setVar = (root, k, v) => { if (root.style && typeof root.style.setProperty === 'function') root.style.setProperty(k, v); };
const GEAR = 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z';

/** 지금 칠판 모드 배율 (꺼져 있으면 1) */
export function boardK(root) {
  return root.getAttribute('data-board') === 'on' ? Number(root.style?.getPropertyValue?.('--bk')) || 1 : 1;
}

/** 학교급 묶음 한 줄: [중학교] 사회 ① | Ⅱ. 아시아 | 36쪽. 단원을 모르면 그 칸을 뺀다 */
function levelsFor(meta) {
  const book = BOOKS.find((b) => b.id === meta?.book);
  if (!book) return [];
  const parts = [book.subject];
  if (meta.unit && meta.unit !== '모음') parts.push(meta.unit);
  if (meta.page) parts.push(`${meta.page}쪽`);
  return [{ level: book.level, parts }];
}

/**
 * 틀(상단바, 설정판, 열림 화면)을 root 에 씌운다. body 는 상단바 아래에 들어갈 요소.
 * createShell 이 쓰고, 셸 없이 만드는 화면(사회과부도 모음)도 직접 쓴다.
 */
export function mountFrame(root, { title, levels = [], body, hasPanel = false }) {
  root.classList.add('dc-lesson');
  root.setAttribute('data-board', 'off');
  root.setAttribute('data-dc-panel', 'right');
  root.setAttribute('data-dc-topbar', 'show');
  // 처음 밝기는 기기 설정. 고른 값은 저장하지 않는다(두클래스 저장 규칙)
  if (root.getAttribute('data-theme') == null) root.setAttribute('data-theme', mq('(prefers-color-scheme: dark)') ? 'dark' : 'light');

  const segBtns = [];   // [설정 이름, 값, 단추]
  const seg = (key, label, items) => h('div', {},
    h('p', { class: 'dc-sheet-label' }, label),
    h('div', { class: 'dc-seg', role: 'group', 'aria-label': label },
      items.map(([v, t]) => {
        const b = h('button', { type: 'button', class: 'dc-seg-btn', on: { click: (e) => { e.stopPropagation(); root.setAttribute(key, v); changed(); } } }, t);
        segBtns.push([key, v, b]);
        return b;
      })));
  const sheet = h('div', { class: 'dc-sheet', id: `dc-sheet-${Math.random().toString(36).slice(2, 8)}`, role: 'dialog', 'aria-label': '화면 설정', hidden: '' },
    seg('data-board', '화면 크기', [['on', '전자칠판'], ['off', '태블릿']]),
    seg('data-theme', '밝기', [['light', '밝게'], ['dark', '어둡게']]),
    hasPanel ? seg('data-dc-panel', '패널 위치', [['left', '왼쪽'], ['right', '오른쪽']]) : null,
    seg('data-dc-topbar', '상단바', [['show', '보이기'], ['hide', '숨기기']]));
  const gear = h('button', { type: 'button', class: 'dc-gear', 'aria-label': '화면 설정', 'aria-expanded': 'false', 'aria-controls': sheet.id },
    s('svg', { class: 'dc-gear-icon', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' },
      s('circle', { cx: '12', cy: '12', r: '3' }), s('path', { d: GEAR })));
  const showBtn = h('button', { type: 'button', class: 'dc-btn dc-btn--line dc-btn--s dc-topbar-show' }, '제목 보기');
  const levelsEl = () => h('div', { class: 'dc-levels' },
    levels.map((l) => h('p', { class: 'dc-level' }, h('b', { class: 'dc-level-kind' }, l.level), l.parts.map((p) => h('span', { class: 'dc-level-part' }, p)))));
  const topbar = h('header', { class: 'dc-topbar' },
    h('h1', { class: 'dc-topbar-title' }, title), levelsEl(), showBtn, gear, sheet);

  const logo = dongaLogo(false);
  const intro = h('div', { class: 'dc-intro', 'aria-hidden': 'true' },
    h('div', { class: 'dc-intro-in' }, logo, h('p', { class: 'dc-intro-title' }, title), levelsEl()));

  // replaceChildren 금지: 래퍼 안의 <style>·<script> 가 지워진다
  root.append(topbar, body, intro);

  // 칠판 모드 배율: 화면 높이 1080 에서 자료 글자 약 2.15배, 패널은 그 절반쯤(약 1.5배)
  function fitK() {
    if (root.getAttribute('data-board') !== 'on') { setVar(root, '--bk', '1'); setVar(root, '--bkp', '1'); return; }
    const k = Math.max(1.4, Math.min(3, (root.clientHeight || globalThis.innerHeight || 1080) / 1080 * BASE_K));
    setVar(root, '--bk', k.toFixed(3));
    setVar(root, '--bkp', (1 + (k - 1) * 0.45).toFixed(3));
  }
  function sync() {
    for (const [key, v, b] of segBtns) b.setAttribute('aria-pressed', String(root.getAttribute(key) === v));
  }
  function changed() { fitK(); sync(); emit(root, 'dc:layout'); }
  function closeSheet(back) {
    if (sheet.hidden) return;
    sheet.hidden = true; gear.setAttribute('aria-expanded', 'false');
    if (back) gear.focus();
  }
  // 처음 값: 큰 화면(1600 x 900 이상)이면 전자칠판
  if (mq('(min-width: 1600px) and (min-height: 900px)')) root.setAttribute('data-board', 'on');
  fitK(); sync();

  gear.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = sheet.hidden;
    sheet.hidden = !open; gear.setAttribute('aria-expanded', String(open));
    if (open) segBtns.find(([, , b]) => b.getAttribute('aria-pressed') === 'true')?.[2].focus();
  });
  sheet.addEventListener('click', (e) => e.stopPropagation());
  root.addEventListener('click', (e) => { if (!sheet.contains(e.target) && !gear.contains(e.target)) closeSheet(false); });
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sheet.hidden) { e.stopPropagation(); closeSheet(true); } });
  showBtn.addEventListener('click', () => { root.setAttribute('data-dc-topbar', 'show'); changed(); });

  // 창 크기가 바뀌면 칠판 배율을 다시 잡는다 (window 대신 래퍼를 지켜본다)
  let lastH = 0;
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => {
    const hgt = root.clientHeight;
    if (hgt === lastH) return;
    lastH = hgt;
    if (root.getAttribute('data-board') !== 'on') return;
    fitK();
    emit(root, 'dc:layout');
  }).observe(root);

  // 로고 열림: 무거운 자료(3D, 그림)까지 다 불러온 뒤 시작, 늦어도 8초 뒤에는 연다
  let started = false;
  function play() {
    if (started) return;
    started = true;
    logo.classList.add('is-open'); intro.classList.add('is-playing');
    setTimeout(() => {
      intro.classList.add('is-done');
      emit(root, 'dc:intro-done');
    }, mq('(prefers-reduced-motion: reduce)') ? 900 : 2800);
  }
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function' || document.readyState === 'complete') setTimeout(play, 0); else window.addEventListener('load', play, { once: true });
  setTimeout(play, 8000)?.unref?.();   // unref: 시험(Node)에서 프로세스를 붙잡지 않게

  return { topbar, intro };
}

/**
 * 자료 셸. opts.dark: 자료 카드가 어두운 화면을 지원하면 true.
 * 아니면 자료 카드는 어두운 화면에서도 밝게 둔다(lesson.md 6번). 조작 패널은 늘 테마를 따른다.
 */
export function createShell(root, id, opts = {}) {
  const meta = SIMS.find((x) => x.id === id);
  const stage = h('div', { class: 'ds-stage' });
  if (!opts.dark) stage.setAttribute('data-theme', 'light');
  const panel = h('aside', { class: 'ds-panel dc-panel', 'aria-label': '조작' });
  const body = h('main', { class: 'dc-stage ds-body' }, stage, panel);
  mountFrame(root, { title: meta?.title ?? id, levels: levelsFor(meta), body, hasPanel: true });
  return { stage, panel, meta };
}

/** 사이드바에 블록 추가 (납작해지지 않도록 ds-block 클래스를 붙인다) */
export function addBlock(panel, el) {
  el.classList.add('ds-block');
  panel.append(el);
  return el;
}

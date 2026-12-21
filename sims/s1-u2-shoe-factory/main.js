// © 2026 김용현
// 신발 공장은 어디로: 임금 따라 옮겨 가는 공장
// 학생이 신발 회사 사장이 되어 1960년대부터 10년마다 공장 둘 나라를 고른다. 끝나면 교과서(사회 ① 40쪽)의 실제 이동과 견준다.
// 규칙(EMBED_RULES.md): DOM 은 h()/s() 로만, 탐색은 root 안에서만. 모형 계산은 model.js.
import { geoMercator, geoPath } from 'd3-geo';
import { createShell, addBlock } from '../../src/shared/shell.js';
import { h, s, icon } from '../../src/shared/dom.js';
import { addViewBlock } from '../../src/shared/dongaUi.js';
import './style.css';
import asia from './asia-50m.json';
import {
  DECADES, COUNTRY_IDS, START, PRICE, MATERIAL, PAIRS, MOVE_COST,
  conditionsAt, runDecade, runPath, jobsAfter, TEXTBOOK, TEXTBOOK_PATH, matchTextbook,
} from './model.js';
import {
  COUNTRIES, VIEW, DATA_BOX, PLACES, TEXTBOOK_TABLE, TEXTBOOK_ARROWS, QUOTE_RULE, QUOTE_BUSAN, AFTER_LEAVE, THINK,
} from './data.js';

const N = DECADES.length;
const WAGE_MAX = 280;            // 임금 막대 눈금(고정): 모든 차례의 가장 큰 값이 들어가게
const JOBS_MAX = 2;
const fmt1 = (v) => v.toFixed(1);
const nameOf = (c) => COUNTRIES[c].name;

/** 만 달러 → "5억 3,800만 달러" */
function money(man) {
  const neg = man < 0;
  const a = Math.abs(Math.round(man));
  const eok = Math.floor(a / 10000), rest = a % 10000;
  const txt = eok ? `${eok}억${rest ? ` ${rest.toLocaleString('ko-KR')}만` : ''} 달러` : `${rest.toLocaleString('ko-KR')}만 달러`;
  return neg ? `${txt} 손해` : txt;
}
function condLabel(v) {
  if (v < 0.1) return '아주 낮음';
  if (v < 0.3) return '낮음';
  if (v < 0.7) return '보통';
  if (v < 0.95) return '높음';
  return '아주 높음';
}
const condStep = (v) => (v < 0.1 ? 1 : v < 0.3 ? 2 : v < 0.7 ? 3 : v < 0.95 ? 4 : 5);

const factoryIcon = (cls = 'sf-fi') => s('svg', { class: cls, viewBox: '0 0 24 24', 'aria-hidden': 'true' },
  s('path', { d: 'M3 21V11l5 3v-3l5 3v-3l5 3V5h3v16z' }));

export default function mount(root) {
  const { stage, panel } = createShell(root, 's1-u2-shoe-factory', { dark: true });
  stage.classList.add('sf-stage');

  // ---------- 상태 ----------
  let path = [];          // 지금까지 고른 나라(차례마다 하나)
  let pick = null;        // 이번 차례에 고른 나라
  let compared = false;   // 교과서와 견주기를 눌렀는지
  let last = null;        // 바로 앞 차례 결과
  const d = () => path.length; // 지금 차례(0부터)
  const done = () => path.length >= N;
  const factoryAt = () => (path.length ? path[path.length - 1] : START);

  // ---------- 무대: 머리줄 ----------
  const hudDecade = h('b', { class: 'sf-hud-decade' });
  const hudStep = h('span', { class: 'sf-hud-step' });
  const legTextbook = h('span', { class: 'sf-leg sf-leg-tb', hidden: '' },
    s('svg', { class: 'sf-leg-line', viewBox: '0 0 36 10', 'aria-hidden': 'true' }, s('line', { x1: 2, y1: 5, x2: 34, y2: 5 })), '교과서의 이동');
  const legMe = h('span', { class: 'sf-leg sf-leg-me' },
    s('svg', { class: 'sf-leg-line', viewBox: '0 0 36 10', 'aria-hidden': 'true' }, s('line', { x1: 2, y1: 5, x2: 34, y2: 5 })), '내가 옮긴 길');
  const legend = h('div', { class: 'sf-legend' },
    h('span', { class: 'sf-leg' }, h('span', { class: 'sf-leg-fac' }, factoryIcon()), '내 공장'),
    legMe, legTextbook);
  /** 범례: 지도에 보이는 길의 항목만 */
  function syncLegend() {
    legMe.hidden = compared && show === 'tb';
    legTextbook.hidden = !compared || show === 'me';
  }
  const numKey = h('p', { class: 'sf-numkey', hidden: '' });   // 시기 글자를 번호로 줄였을 때 번호와 시기 잇기
  const hud = h('div', { class: 'sf-hud' }, h('div', { class: 'sf-hud-l' }, hudDecade, hudStep));
  // 범례와 번호 풀이는 지도 왼쪽 아래에 얹는다(지도에 높이를 더 주려고)
  const legBox = h('div', { class: 'sf-legbox' }, legend, numKey);

  // ---------- 무대: 지도 ----------
  const clipId = `sf-clip-${Math.random().toString(36).slice(2, 8)}`;
  const markerMe = `sf-mk-me-${clipId}`, markerTb = `sf-mk-tb-${clipId}`;
  const clipRect = s('rect', {});
  const seaRect = s('rect', { class: 'sf-sea' });
  const gLand = s('g', { class: 'sf-land', 'clip-path': `url(#${clipId})` });
  const gLeads = s('g', { class: 'sf-leads' });
  const gPlaces = s('g', { class: 'sf-places' });
  const gTb = s('g', { class: 'sf-tb' });
  const gMe = s('g', { class: 'sf-me' });
  const gPts = s('g', { class: 'sf-pts' });
  const frameRect = s('rect', { class: 'sf-frame' });
  const arrowHead = (id, cls) => s('marker', { id, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 5, markerHeight: 5, orient: 'auto-start-reverse', markerUnits: 'strokeWidth' },
    s('path', { class: cls, d: 'M0 0L10 5L0 10z' }));
  const svg = s('svg', { class: 'sf-svg', role: 'img', 'aria-label': '동아시아와 동남아시아 지도: 일본, 타이완, 한국, 중국, 베트남과 내 공장 위치' },
    s('defs', {}, s('clipPath', { id: clipId }, clipRect), arrowHead(markerMe, 'sf-ah-me'), arrowHead(markerTb, 'sf-ah-tb')),
    seaRect, gLand, frameRect, gPlaces, gLeads, gTb, gMe, gPts);
  const landPaths = asia.map((f) => {
    const p = s('path', { class: `sf-cty${f.id ? ' sf-cty-named' : ''}` });
    gLand.append(p);
    return { f, p };
  });
  const placeEls = PLACES.map((pl) => {
    const t = s('text', { class: `sf-place sf-place-${pl.kind}` }, pl.name);
    const dot = pl.kind === 'isle' ? s('circle', { class: 'sf-isle' }) : null;
    if (dot) gPlaces.append(dot);
    gPlaces.append(t);
    return { pl, t, dot };
  });
  const busanDot = s('circle', { class: 'sf-city' });
  const busanText = s('text', { class: 'sf-city-name' }, COUNTRIES.korea.city);
  gPts.append(busanDot, busanText);

  // 나라 이름표(무대 위 HTML). 누르면 그 나라를 고른다. 키보드는 조작 패널의 선택 단추가 맡는다
  const overlay = h('div', { class: 'sf-ov', 'aria-hidden': 'true' });
  const chips = {};
  for (const c of COUNTRY_IDS) {
    const wageFill = h('span', { class: 'sf-bar-fill' });
    const wageNum = h('b', { class: 'sf-bar-num' });
    const jobsFill = h('span', { class: 'sf-bar-fill' });
    const jobsNum = h('b', { class: 'sf-bar-num' });
    const jobsRow = h('span', { class: 'sf-row sf-row-jobs' }, h('span', { class: 'sf-row-k' }, '일자리'), h('span', { class: 'sf-bar sf-bar-jobs' }, jobsFill), jobsNum);
    const fac = h('span', { class: 'sf-chip-fac' }, factoryIcon());
    const el = h('div', { class: `sf-chip${COUNTRIES[c].off ? ' sf-chip-off' : ''}`, on: { click: () => choose(c) } },
      h('span', { class: 'sf-chip-head' }, fac, h('b', { class: 'sf-chip-name' }, nameOf(c)), COUNTRIES[c].off ? h('span', { class: 'sf-chip-note' }, '지도 밖 서쪽') : null),
      h('span', { class: 'sf-row' }, h('span', { class: 'sf-row-k' }, '임금'), h('span', { class: 'sf-bar sf-bar-wage' }, wageFill), wageNum),
      jobsRow);
    overlay.append(el);
    const lead = s('line', { class: 'sf-lead' });
    const pt = s('circle', { class: 'sf-pt' });
    gLeads.append(lead);
    gPts.append(pt);
    chips[c] = { el, wageFill, wageNum, jobsFill, jobsNum, jobsRow, fac, lead, pt, x: 0, y: 0 };
  }
  const mapBox = h('div', { class: 'sf-map' }, svg, overlay);
  // 견주기 화면: 지도에 보일 길 고르기
  let show = 'both';
  const viewBtns = {};
  const viewSeg = h('div', { class: 'ds-seg sf-viewseg', role: 'group', 'aria-label': '지도에 보일 길', hidden: '' },
    [['me', '내 길만'], ['tb', '교과서만'], ['both', '둘 다']].map(([v, t]) => {
      const b = h('button', { type: 'button', class: 'ds-seg-btn', 'aria-pressed': String(v === show), on: { click: () => setShow(v) } }, t);
      viewBtns[v] = b;
      return b;
    }));
  // 범례와 길 고르기는 지도 오른쪽 아래(빈 바다)에 함께 둔다
  const corner = h('div', { class: 'sf-corner' }, viewSeg, legBox);
  mapBox.append(corner);
  function setShow(v) {
    show = v;
    for (const [k, b] of Object.entries(viewBtns)) b.setAttribute('aria-pressed', String(k === show));
    syncLegend();
    layout();
  }

  // ---------- 무대: 결과 띠 ----------
  const resultBox = h('div', { class: 'sf-result', 'aria-live': 'polite' });
  stage.append(hud, mapBox, resultBox);

  // ---------- 조작 패널 ----------
  const question = h('h2', { class: 'dc-question sf-q' });
  const qSub = h('p', { class: 'sf-q-sub' });
  addBlock(panel, h('div', { class: 'sf-qbox' }, question, qSub));

  const optBtns = {};
  const optList = h('div', { class: 'sf-opts', role: 'group', 'aria-label': '공장 둘 나라' },
    COUNTRY_IDS.map((c) => {
      const wage = h('b', { class: 'sf-opt-wage' });
      const meta = h('span', { class: 'sf-opt-meta' });
      const here = h('span', { class: 'sf-opt-here' }, factoryIcon(), '지금 공장');
      const b = h('button', { class: 'dc-option sf-opt', type: 'button', 'aria-pressed': 'false', on: { click: () => choose(c) } },
        h('span', { class: 'sf-opt-main' }, h('span', { class: 'sf-opt-name' }, nameOf(c), here), meta),
        h('span', { class: 'sf-opt-right' }, h('span', { class: 'sf-opt-wk' }, '임금 지수'), wage));
      optBtns[c] = { b, wage, meta, here };
      return b;
    }));
  addBlock(panel, optList);

  const runBtn = h('button', { class: 'ds-btn ds-primary sf-run', type: 'button', on: { click: onPrimary } });
  const runHint = h('p', { class: 'sf-run-hint' });
  addBlock(panel, h('div', { class: 'sf-runbox' }, runBtn, runHint));

  const totalV = h('dd', { class: 'ds-stat-v' });
  const movesV = h('dd', { class: 'ds-stat-v' });
  addBlock(panel, h('dl', { class: 'ds-stat sf-total' },
    h('dt', { class: 'ds-stat-k' }, '지금까지 번 돈'), totalV,
    h('dt', { class: 'ds-stat-k' }, '공장을 옮긴 횟수'), movesV));

  // 끝난 뒤: 견주기 표와 생각거리
  const cmpBox = h('div', { class: 'sf-cmp', hidden: '' });
  addBlock(panel, cmpBox);

  addBlock(panel, h('div', { class: 'ds-note sf-help' },
    h('p', { class: 'sf-help-p' }, h('b', {}, '임금 지수 '), '1960년대 유럽 임금을 100으로 놓고 견준 값이에요.'),
    h('p', { class: 'sf-help-p' }, h('b', {}, '생산 여건 '), '공장을 돌릴 전기, 도로, 항구, 기계가 얼마나 갖춰졌는지예요.'),
    h('p', { class: 'sf-help-p' }, h('b', {}, '숙련도 '), '공장을 오래 둔 나라일수록 일손이 익숙해 같은 시간에 신발을 더 많이 만들어요. 다른 나라로 옮기면 처음부터 다시 익혀요.'),
    h('p', { class: 'sf-help-p' }, `신발 한 켤레는 ${PRICE}달러에 팔고, 재료비는 어디서나 ${MATERIAL}달러예요. 10년마다 ${PAIRS.toLocaleString('ko-KR')}만 켤레를 만들고, 공장을 옮기면 ${money(MOVE_COST)}가 들어요.`)));

  const restart = h('button', { class: 'ds-btn sf-restart', type: 'button', on: { click: reset } }, icon('reset'), '처음부터 다시 하기');
  addBlock(panel, restart);

  addBlock(panel, h('details', { class: 'sf-src' },
    h('summary', { class: 'sf-src-sum' }, '자료 출처'),
    h('p', { class: 'sf-src-p' }, '신발 공장이 옮겨 간 차례와 부산 이야기: 중학교 사회 ① 40쪽 「아시아의 산업 변화에 따른 신발 공장의 입지 변화」.'),
    h('p', { class: 'sf-src-p' }, '단순화한 모형이에요. 수치는 원리를 보여 주려고 정한 값이에요. 임금 지수, 생산 여건, 판 값, 재료비, 옮기는 비용, 일자리는 실제 통계가 아니에요.'),
    h('p', { class: 'sf-src-p' }, '지도: Natural Earth(world-atlas). 독도는 점으로 따로 표시했어요.'),
    h('p', { class: 'sf-src-p sf-src-t' }, '교사용: 중국과 베트남의 1960~1980년대 생산 여건을 낮게 둔 것은 그때 외국 공장이 들어가기 어려웠던 사정을 단순화한 것이에요(중국의 대외 개방 정책은 1978년, 지도서 87쪽). 한국 1980년대 여건이 크게 오른 것은 교과서 표의 「대량 생산 도입」을 나타내요.')));

  addViewBlock(panel, root, { onBoard: () => layout() });

  // ---------- 고르기와 진행 ----------
  function choose(c) {
    if (done()) return;
    pick = c;
    render();
  }
  function onPrimary() {
    if (!done()) {
      if (!pick) return;
      const before = jobsAfter(path);
      const r = runDecade(d(), pick, path);
      path = [...path, pick];
      last = { r, before, after: jobsAfter(path) };
      pick = null;
    } else if (!compared) {
      compared = true;
    }
    render();
    layout();
  }
  function reset() {
    path = []; pick = null; compared = false; last = null;
    setShow('both');
    render();
  }

  // ---------- 그리기: 패널과 이름표 ----------
  function render() {
    const fin = done();
    const di = Math.min(d(), N - 1);
    const jobs = path.length ? jobsAfter(path) : jobsAfter([], -1);
    const here = factoryAt();
    const res = runPath(path);

    hudDecade.textContent = fin ? '1960년대부터 60년' : `${DECADES[d()]}년대`;
    hudStep.textContent = fin ? '모든 차례를 마쳤어요' : `${d() + 1}번째 10년, 모두 ${N}번`;

    if (!fin) {
      question.textContent = `${DECADES[d()]}년대에는 공장을 어디에 둘까요?`;
      qSub.textContent = d() === 0 ? '1950년대까지 공장은 유럽에 있었어요. 신발 회사 사장이 되어 나라를 골라 보세요.' : '임금 지수, 생산 여건, 숙련도를 보고 골라 보세요.';
    } else {
      question.textContent = `60년 동안 번 돈은 ${money(res.total)}예요`;
      qSub.textContent = compared ? '지도에서 내가 옮긴 길(실선)과 교과서의 이동(점선)을 견주어 보세요.' : '내가 옮긴 길을 교과서에 나온 실제 이동과 견주어 보세요.';
    }

    optList.hidden = fin;
    for (const c of COUNTRY_IDS) {
      const o = optBtns[c];
      const k = conditionsAt(di, c, path);
      o.wage.textContent = String(Math.round(k.wage));
      o.meta.textContent = `생산 여건 ${condLabel(k.cond)}, 숙련도 ${k.skill.toFixed(2)}배`;
      o.here.hidden = here !== c;
      o.b.setAttribute('aria-pressed', String(pick === c));
      o.b.setAttribute('aria-label', `${nameOf(c)}, 임금 지수 ${Math.round(k.wage)}, 생산 여건 ${condLabel(k.cond)}, 숙련도 ${k.skill.toFixed(2)}배${here === c ? ', 지금 공장이 있는 곳' : ''}`);
      // 지도 이름표
      const ch = chips[c];
      ch.wageFill.style.width = `${Math.min(100, (k.wage / WAGE_MAX) * 100)}%`;
      ch.wageNum.textContent = String(Math.round(k.wage));
      ch.jobsFill.style.width = `${(jobs[c] / JOBS_MAX) * 100}%`;
      ch.jobsNum.textContent = jobs[c] ? `${fmt1(jobs[c]).replace(/\.0$/, '')}만` : '0';
      ch.jobsRow.hidden = !jobs[c];
      ch.fac.hidden = here !== c;
      ch.el.classList.toggle('sf-chip-sel', !fin && pick === c);
      ch.el.classList.toggle('sf-chip-here', here === c);
      ch.el.classList.toggle('sf-chip-locked', fin);
      for (const p of landPaths) if (p.f.id === c) p.p.classList.toggle('sf-cty-sel', !fin && pick === c);
    }

    if (!fin) {
      runBtn.replaceChildren(icon('play'), '10년 운영하기');
      runBtn.disabled = !pick;
      runHint.textContent = pick ? `${DECADES[d()]}년대 10년 동안 ${nameOf(pick)}에서 신발을 만들어요${pick !== here ? `. 공장을 옮기는 데 ${money(MOVE_COST)}가 들어요` : ''}.` : '나라를 고르면 10년 운영할 수 있어요.';
      runBtn.hidden = false;
    } else if (!compared) {
      runBtn.replaceChildren(icon('eye'), '교과서와 견주기');
      runBtn.disabled = false;
      runBtn.hidden = false;
      runHint.textContent = '교과서 40쪽에 나온 실제 이동을 지도에 겹쳐 보여 줘요.';
    } else {
      runBtn.hidden = true;
      runHint.textContent = '';
    }
    restart.classList.toggle('sf-restart-end', fin);

    totalV.textContent = path.length ? money(res.total) : '아직 없어요';
    movesV.textContent = `${res.rows.filter((r) => r.moved).length}번`;

    renderResult(fin);
    renderCompare(fin, res);
  }

  function renderResult(fin) {
    if (!last) {
      resultBox.replaceChildren(
        h('p', { class: 'sf-res-main' }, '나라를 고르고 「10년 운영하기」를 누르면 신발 한 켤레 원가와 번 돈이 여기에 나와요.'),
        h('p', { class: 'sf-res-sub' }, '지도에서 이름표를 눌러도 나라를 고를 수 있어요.'));
      return;
    }
    const { r, before, after } = last;
    const lines = [];
    lines.push(h('p', { class: 'sf-res-main' },
      h('b', {}, `${r.decade}년대 ${nameOf(r.country)} 공장`), ` 한 켤레 원가 ${fmt1(r.cost.total)}달러`,
      h('span', { class: 'sf-res-break' }, ` (재료비 ${fmt1(r.cost.material)} + 노동비 ${fmt1(r.cost.labor)})`),
      `, 10년 동안 번 돈 ${money(r.profit)}`,
      r.moved ? h('span', { class: 'sf-res-break' }, ` (옮긴 비용 ${money(MOVE_COST)} 뺌)`) : null));
    // 공장이 떠난 나라
    if (r.moved) {
      const p = r.prev;
      const who = p === 'korea' ? '한국(부산)' : nameOf(p);
      lines.push(h('p', { class: 'sf-res-sub' },
        `공장이 떠난 ${who}의 신발 공장 일자리가 ${fmt1(before[p]).replace(/\.0$/, '')}만 개에서 ${fmt1(after[p]).replace(/\.0$/, '')}만 개로 줄었어요. 협력 공장도 하나둘 떠나요.`,
        AFTER_LEAVE[p] ? ` ${AFTER_LEAVE[p]}` : ''));
    } else {
      lines.push(h('p', { class: 'sf-res-sub' }, `같은 곳에 머물러 숙련도가 올랐어요. 공장이 모이고 산업이 자라면서 ${nameOf(r.country)}의 임금도 올라요.`));
    }
    // 다음 차례 임금 미리 보기
    if (!fin) {
      const now = conditionsAt(d() - 1, r.country, path.slice(0, -1)).wage;
      const next = conditionsAt(d(), r.country, path).wage;
      lines.push(h('p', { class: 'sf-res-sub' }, `${DECADES[d()]}년대 ${nameOf(r.country)}의 임금 지수는 ${Math.round(now)}에서 ${Math.round(next)}까지 올라요.`));
    }
    resultBox.replaceChildren(...lines);
  }

  function renderCompare(fin, res) {
    cmpBox.hidden = !fin;
    syncLegend();
    viewSeg.hidden = !compared;
    resultBox.hidden = compared;   // 견주기 화면에서는 지도에 자리를 내준다(차례별 결과는 패널 표에 있음)
    if (!fin) { cmpBox.replaceChildren(); return; }
    const myRows = res.rows;
    if (!compared) {
      cmpBox.replaceChildren(
        h('h3', { class: 'sf-cmp-h' }, '내가 옮긴 길'),
        h('ol', { class: 'sf-mypath' }, myRows.map((r) => h('li', { class: 'sf-mypath-i' },
          h('span', { class: 'sf-mypath-d' }, `${r.decade}년대`), h('b', {}, nameOf(r.country)), h('span', { class: 'sf-mypath-m' }, money(r.profit))))));
      return;
    }
    const tb = runPath(TEXTBOOK_PATH).total;
    const stayBest = Math.max(...COUNTRY_IDS.map((c) => runPath(Array(N).fill(c)).total));
    const match = matchTextbook(path);
    const table = h('table', { class: 'dc-table sf-tbl' },
      h('caption', { class: 'dc-sr-only' }, '시기별 내 선택과 교과서의 신발 주요 생산 국가'),
      h('thead', {}, h('tr', {}, ['시기', '내 공장', '교과서'].map((t) => h('th', { scope: 'col', class: 'sf-cell sf-cell-h' }, t)))),
      h('tbody', {}, myRows.map((r, i) => {
        const ok = TEXTBOOK[i].includes(r.country);
        const tbWho = TEXTBOOK[i].map(nameOf).join(', ');
        return h('tr', {},
          h('th', { scope: 'row', class: 'sf-cell sf-cell-r' }, `${r.decade}년대`),
          h('td', { class: 'sf-cell' }, nameOf(r.country), h('span', { class: `sf-mark ${ok ? 'sf-mark-same' : 'sf-mark-diff'}` }, ok ? '같음' : '다름')),
          h('td', { class: 'sf-cell' }, tbWho));
      })));
    cmpBox.replaceChildren(
      h('h3', { class: 'sf-cmp-h' }, '교과서와 견주기'),
      h('p', { class: 'sf-cmp-p' }, `6번 가운데 ${match}번이 교과서의 주요 생산 국가와 같아요.`),
      table,
      h('h3', { class: 'sf-cmp-h' }, '교과서 표: 신발 주요 생산 국가의 변화'),
      h('ul', { class: 'sf-tbtable' }, TEXTBOOK_TABLE.map((t) => h('li', { class: 'sf-tbtable-i' },
        h('b', { class: 'sf-tbtable-w' }, t.when), h('span', {}, `${t.why} → ${t.who}`)))),
      h('p', { class: 'sf-cmp-p sf-cmp-model' }, `이 모형에서 가장 많이 버는 길도 교과서 차례와 같아요(${TEXTBOOK_PATH.map(nameOf).join(', ')}, ${money(tb)}). 한 나라에만 머물면 가장 많아도 ${money(stayBest)}예요.`),
      h('blockquote', { class: 'sf-quote' }, h('p', { class: 'sf-quote-p' }, QUOTE_RULE), h('cite', { class: 'sf-quote-src' }, '교과서 40쪽')),
      h('div', { class: 'sf-think' },
        h('b', { class: 'dc-badge-key sf-think-badge' }, '생각거리'),
        h('p', { class: 'sf-think-q' }, THINK),
        h('blockquote', { class: 'sf-quote' }, h('p', { class: 'sf-quote-p' }, QUOTE_BUSAN), h('cite', { class: 'sf-quote-src' }, '교과서 40쪽'))));
  }

  // ---------- 그리기: 지도 ----------
  let proj = null;
  const IDX = Object.fromEntries(COUNTRY_IDS.map((c, i) => [c, i]));
  const boxOf = (el) => { try { const b = el.getBBox(); return b.width ? { x: b.x - 2, y: b.y - 2, w: b.width + 4, h: b.height + 4 } : null; } catch { return null; } };
  const overlapArea = (p, q) => Math.max(0, Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x)) * Math.max(0, Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y));
  const relBox = (el) => { const m = mapBox.getBoundingClientRect(), b = el.getBoundingClientRect(); return { x: b.left - m.left, y: b.top - m.top, w: b.width, h: b.height }; };

  function layout() {
    const W = mapBox.clientWidth, H = mapBox.clientHeight;
    if (!W || !H) return;
    const K = Number(getComputedStyle(root).getPropertyValue('--bk')) || 1;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    // 보여 줄 범위가 다 들어가게 맞추고, 남는 자리는 둘레 땅과 바다로 채운다(지도 비율은 그대로)
    const view = { type: 'MultiPoint', coordinates: [[VIEW.lon0, VIEW.lat0], [VIEW.lon1, VIEW.lat1], [VIEW.lon0, VIEW.lat1], [VIEW.lon1, VIEW.lat0]] };
    proj = geoMercator().fitExtent([[4, 4], [W - 4, H - 4]], view);
    const gp = geoPath(proj);
    const [dx0, dy0] = proj([DATA_BOX.lon0, DATA_BOX.lat1]);
    const [dx1, dy1] = proj([DATA_BOX.lon1, DATA_BOX.lat0]);
    const x0 = Math.max(0, dx0), y0 = Math.max(0, dy0), x1 = Math.min(W, dx1), y1 = Math.min(H, dy1);
    for (const r of [clipRect, seaRect, frameRect]) { r.setAttribute('x', x0); r.setAttribute('y', y0); r.setAttribute('width', x1 - x0); r.setAttribute('height', y1 - y0); }
    for (const { f, p } of landPaths) p.setAttribute('d', f.polys.map((poly) => gp({ type: 'Polygon', coordinates: poly }) || '').join(''));
    svg.style.setProperty('--k', (0.3 + 0.7 * K).toFixed(3));   // 지도 글자는 이름표처럼 조금 덜 키운다
    for (const { pl, t, dot } of placeEls) {
      const [x, y] = proj(pl.at);
      if (dot) { dot.setAttribute('cx', x); dot.setAttribute('cy', y); dot.setAttribute('r', 2.2 * K); t.setAttribute('x', x + 5 * K); t.setAttribute('y', y - 4 * K); }
      else { t.setAttribute('x', x); t.setAttribute('y', y); }
    }
    const [bx, by] = proj(COUNTRIES.korea.at);
    busanDot.setAttribute('cx', bx); busanDot.setAttribute('cy', by); busanDot.setAttribute('r', 4 * K);
    busanText.setAttribute('x', bx - 5 * K); busanText.setAttribute('y', by + 19 * K);   // 아래 왼쪽: 동쪽으로 나가는 화살표와 겹치지 않게

    // 공장 점
    const anchor = {};
    for (const c of COUNTRY_IDS) {
      const ch = chips[c];
      if (COUNTRIES[c].off) { ch.pt.setAttribute('r', 0); continue; }
      const [ax, ay] = proj(COUNTRIES[c].at);
      anchor[c] = [ax, ay];
      ch.pt.setAttribute('cx', ax); ch.pt.setAttribute('cy', ay); ch.pt.setAttribute('r', 5 * K);
    }
    // 유럽(지도 밖 서쪽): 지도 왼쪽 가장자리, 위도 약 40도 높이
    anchor.europe = [x0, proj([VIEW.lon0, 40])[1]];

    // 이름표 자리: 지도 위 정해 둔 바다나 땅에 두고, 서로나 길 고르기 단추와 겹치면 아래로 민다
    // 독도는 이름표가 가리지 않게 미리 자리를 잡아 둔다(바다 이름은 가려지면 숨긴다)
    for (const p of placeEls) p.t.style.display = '';
    const fixed = [relBox(corner), ...placeEls.filter((p) => p.dot).map((p) => boxOf(p.t)).filter(Boolean)];
    const pos = {}, size = {};
    for (const c of COUNTRY_IDS) {
      const cw = chips[c].el.offsetWidth, chh = chips[c].el.offsetHeight;
      size[c] = [cw, chh];
      if (COUNTRIES[c].off) { pos[c] = [8, 8]; continue; }
      const [cx, cy] = proj(COUNTRIES[c].chip);
      pos[c] = [Math.min(W - cw - 6, Math.max(6, cx - cw / 2)), Math.min(H - chh - 6, Math.max(6, cy - chh / 2))];
    }
    const order = ['europe', ...COUNTRY_IDS.filter((c) => !COUNTRIES[c].off).sort((a, b) => pos[a][1] - pos[b][1])];
    const boxes = fixed.map((f) => ({ L: f.x, T: f.y, w: f.w, h: f.h }));
    for (const p of placeEls) if (p.dot) { const x = Number(p.dot.getAttribute('cx')), y = Number(p.dot.getAttribute('cy')); boxes.push({ L: x - 5, T: y - 5, w: 10, h: 10 }); }
    for (const c of order) {
      let [L, T] = pos[c];
      const [w, hh] = size[c];
      // 정해 둔 자리에서 가장 덜 움직이는 빈 자리를 찾는다(위아래, 옆으로)
      const free = (l, t) => l >= 4 && t >= 4 && l + w <= W - 4 && t + hh <= H - 4
        && !boxes.some((q) => l < q.L + q.w + 4 && l + w + 4 > q.L && t < q.T + q.h + 4 && t + hh + 4 > q.T);
      if (!free(L, T)) {
        let best = null;
        for (let dy = -H; dy <= H; dy += 6) for (const fx of [0, -0.5, 0.5, -1, 1, -1.5, 1.5]) {
          const l = L + fx * w, t = T + dy, cost = Math.abs(dy) + Math.abs(fx * w) * 1.2;
          if ((!best || cost < best.cost) && free(l, t)) best = { l, t, cost };
        }
        if (best) { L = best.l; T = best.t; }
      }
      boxes.push({ L, T, w, h: hh });
      pos[c] = [L, T];
    }
    const chipBoxes = [];
    for (const c of COUNTRY_IDS) {
      const ch = chips[c];
      const [L, T] = pos[c];
      const [w, hh] = size[c];
      chipBoxes.push({ x: L, y: T, w, h: hh });
      ch.el.style.transform = `translate(${L.toFixed(1)}px, ${T.toFixed(1)}px)`;
      const [ax, ay] = anchor[c];
      // 지시선: 점에서 이름표의 가까운 가장자리까지(유럽 이름표는 지도 위라 지시선 없음)
      const ex = Math.min(L + w, Math.max(L, ax)), ey = Math.min(T + hh, Math.max(T, ay));
      const off = COUNTRIES[c].off;
      ch.lead.setAttribute('x1', off ? ex : ax); ch.lead.setAttribute('y1', off ? ey : ay);
      ch.lead.setAttribute('x2', ex); ch.lead.setAttribute('y2', ey);
    }

    for (const p of placeEls) {
      if (p.dot) continue;
      const b = boxOf(p.t);
      if (b && chipBoxes.some((q) => overlapArea(b, q) > 0)) p.t.style.display = 'none';
    }
    const keyWas = numKey.hidden, keyText = numKey.textContent;   // 바뀌었는지 보려고
    drawPaths(anchor, K, [...chipBoxes, ...fixed], { x0, y0, x1, y1 });
    // 번호 풀이가 생기거나 바뀌면 범례 상자 크기가 달라지므로 한 번 더 배치한다
    if ((keyWas !== numKey.hidden || keyText !== numKey.textContent) && !layout.again) { layout.again = true; layout(); layout.again = false; }
  }

  /** 두 점 사이 휜 선. bend 는 방향(a → b) 기준 왼쪽(+)과 오른쪽(-). off 만큼 선 전체를 옆으로 나란히 옮긴다(px) */
  function arc(a0, b0, bend, off = 0) {
    const ddx = b0[0] - a0[0], ddy = b0[1] - a0[1], LL = Math.hypot(ddx, ddy) || 1;
    const ox = (-ddy / LL) * off, oy = (ddx / LL) * off;
    const a = [a0[0] + ox, a0[1] + oy], b = [b0[0] + ox, b0[1] + oy];
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const cx = mx - dy * bend, cy = my + dx * bend;
    const at = (t) => { const u = 1 - t; return [u * u * a[0] + 2 * u * t * cx + t * t * b[0], u * u * a[1] + 2 * u * t * cy + t * t * b[1]]; };
    return { d: `M${a[0].toFixed(1)},${a[1].toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)}`, at };
  }
  function shorten(a, b, r) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    return [b[0] - (dx / L) * r, b[1] - (dy / L) * r];
  }

  /**
   * 화살표 하나. 같은 두 나라를 잇는 선은 늘 같은 쪽(나라 순서로 정함)으로 휘게 해서
   * 내 길(side +1)과 교과서 길(side -1)이 반대쪽으로 갈라지게 하고, 같은 두 나라를 또 오가면 더 크게 휜다.
   */
  function bendFor(from, to, side, seen) {
    const key = [from, to].sort().join('-');
    const n = seen.get(key) || 0;
    seen.set(key, n + 1);
    const dir = IDX[from] < IDX[to] ? 1 : -1;
    return side * dir * (0.2 + 0.12 * n);
  }

  /** 글자(또는 번호) 놓기: 도착점 쪽부터 선을 따라, 선 양옆으로 옮기며 가장 덜 겹치는 자리 */
  function place(el, at, taken, bounds, offs = [0, 1, -1, 1.8, -1.8, 2.6, -2.6]) {
    let best = null;
    // getBBox 는 요소 자신의 transform 을 빼고 재므로, 제자리 상자를 한 번 재고 옮길 자리만큼 더한다
    el.removeAttribute('transform');
    const lb = boxOf(el);
    if (!lb) return 0;
    for (const k of [0.78, 0.68, 0.86, 0.58, 0.92, 0.48, 0.38, 0.28, 0.2]) {
      const [x, y] = at(k);
      const [x2, y2] = at(Math.min(1, k + 0.02));
      let nx = -(y2 - y), ny = x2 - x;
      const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
      const b0 = { ...lb, x: lb.x + x, y: lb.y + y };
      for (const off of offs) {
        const dx = nx * off * b0.h * 0.85, dy = ny * off * b0.h * 0.85;
        const bx = { ...b0, x: b0.x + dx, y: b0.y + dy };
        let score = taken.reduce((sum, q) => sum + overlapArea(bx, q), 0);
        if (bx.x < bounds.x0 || bx.y < bounds.y0 || bx.x + bx.w > bounds.x1 || bx.y + bx.h > bounds.y1) score += bx.w * bx.h;
        if (!best || score < best.score) best = { score, x: x + dx, y: y + dy, bx };
        if (score === 0) break;
      }
      if (best.score === 0) break;
    }
    el.setAttribute('transform', `translate(${best.x.toFixed(1)},${best.y.toFixed(1)})`);
    taken.push(best.bx);
    return best.score;
  }

  function drawPaths(anchor, K, blocked, bounds) {
    gMe.replaceChildren();
    gTb.replaceChildren();
    const showMe = !compared || show !== 'tb';
    const showTb = compared && show !== 'me';
    gMe.style.display = showMe ? '' : 'none';
    gTb.style.display = showTb ? '' : 'none';
    // 그릴 화살표 모으기
    const arrows = [];
    const seen = new Map();
    const meArrows = [], tbArrows = [];
    if (showMe) {
      let prev = START;
      path.forEach((c, i) => {
        if (c === prev) return;
        meArrows.push({ g: gMe, kind: 'me', from: prev, to: c, num: i + 1, text: `${DECADES[i]}년대` });
        prev = c;
      });
    }
    if (showTb) {
      const seenLab = new Set();
      for (const t of TEXTBOOK_ARROWS) {
        const num = Math.min(4, DECADES.indexOf(Number(t.label.slice(0, 4))) + 1);
        tbArrows.push({ g: gTb, kind: 'tb', from: t.from, to: t.to, num, text: t.label, noLabel: seenLab.has(t.label) });
        seenLab.add(t.label);
      }
    }
    // 내 길과 교과서 길이 같은 구간(같은 출발, 같은 도착)이면 한 줄기로 합쳐 두 무늬를 나란히 긋는다
    const kk = 0.3 + 0.7 * K, lane = 2 * kk;   // 두 줄 가운데 사이 4kk, 선 굵기 3kk: 붙어 보이되 무늬는 갈린다
    for (const t of tbArrows) {
      const m = meArrows.find((a) => !a.pair && a.from === t.from && a.to === t.to);
      if (!m) continue;
      m.pair = t; t.pair = m;
      if (t.text === m.text) t.noLabel = true;   // 같은 시기 글자는 한 번만
    }
    for (const a of meArrows) {
      // 합친 줄기는 교과서 길 쪽(-1)으로 휜다: 교과서 화살표끼리는 서로 비켜 가게 정해 둔 모양이라 한 통로에 몰리지 않는다
      a.bend = bendFor(a.from, a.to, a.pair ? -1 : 1, seen);
      a.off = a.pair ? lane : 0;
    }
    for (const t of tbArrows) {
      t.bend = t.pair ? t.pair.bend : bendFor(t.from, t.to, -1, seen);
      t.off = t.pair ? -lane : 0;
    }
    arrows.push(...meArrows, ...tbArrows);
    for (const a of arrows) {
      const p = anchor[a.from], q = shorten(anchor[a.from], anchor[a.to], 9 * K);
      const { d, at } = arc(p, q, a.bend, a.off);
      a.at = at;
      a.g.append(s('path', { class: `sf-${a.kind}-line`, d, 'marker-end': `url(#${a.kind === 'me' ? markerMe : markerTb})` }));
    }
    // 자리를 차지한 것: 지명, 부산, 공장 점, 이름표
    const base = () => {
      const taken = [busanText, ...placeEls.map((p) => p.t)].map(boxOf).filter(Boolean);
      for (const c of COUNTRY_IDS) if (!COUNTRIES[c].off) { const [x, y] = anchor[c]; taken.push({ x: x - 8 * K, y: y - 8 * K, w: 16 * K, h: 16 * K }); }
      return taken.concat(blocked);
    };
    const labeled = arrows.filter((a) => !a.noLabel);
    // 1) 시기 글자로 놓아 본다
    let taken = base();
    let crowded = false;
    const labs = labeled.map((a) => {
      const el = s('g', { class: `sf-lab sf-lab-${a.kind}` }, s('text', { class: `sf-${a.kind}-lab` }, a.text));
      a.g.append(el);
      if (place(el, a.at, taken, bounds, [0, 0.9, -0.9]) > 0) crowded = true;   // 시기 글자는 선 바로 옆에만, 안 되면 번호로
      return el;
    });
    // 2) 몰리면 번호로 줄이고, 머리줄에서 번호와 시기를 잇는다
    numKey.hidden = !crowded;
    if (crowded) {
      labs.forEach((el) => el.remove());
      taken = base();
      const r = 9 * (0.3 + 0.7 * K);
      for (const a of labeled) {
        const mark = a.kind === 'me'
          ? s('circle', { class: 'sf-num-me', r })
          : s('rect', { class: 'sf-num-tb', x: -r, y: -r, width: 2 * r, height: 2 * r, rx: 2 });
        const el = s('g', { class: 'sf-lab' }, mark, s('text', { class: `sf-num-t sf-num-t-${a.kind}` }, String(a.num)));
        a.g.append(el);
        place(el, a.at, taken, bounds);
      }
      const nums = [...new Set(labeled.map((a) => a.num))].sort((x, y) => x - y);
      numKey.replaceChildren('번호는 시기예요: ', ...nums.map((n, i) => h('span', { class: 'sf-numkey-i' }, `${n} ${DECADES[n - 1]}년대${showTb && n === 4 ? '(교과서는 1990년대 이후)' : ''}${i < nums.length - 1 ? ',' : ''}`)));
    }
  }

  // 크기가 바뀌면 다시 그린다(이름표 글자 크기는 CSS 의 --bk 를 따른다)
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => layout()).observe(mapBox);
  root.addEventListener('dc:layout', () => requestAnimationFrame(layout));

  render();
  requestAnimationFrame(layout);
}

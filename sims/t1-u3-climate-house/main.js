// © 2026 김용현
// 기후에 맞는 집 짓기 (통합사회 1 54쪽 탐구 「주생활의 특징」, 53쪽 기후 지역, 89쪽 강수량과 건축 양식)
// 무대: three.js 로 집 한 채와 둘레 풍경. 집의 부분(지붕 경사, 처마, 바닥 높이, 창, 벽 재료)이 값에 따라 바뀐다.
//   1. 내가 지어 보기: 기후 카드를 보고 부분을 골라 「이 집에서 살아 보기」 → 비, 눈, 모래바람, 땅의 열기가 집에 닿고
//      부분마다 교과서와 맞는지 알림(아이콘과 문구). 다섯 기후를 차례로. 교과서의 집은 살아 본 뒤에만 볼 수 있다.
//   2. 기후 바꿔 보기: 기온, 강수량 슬라이더로 집이 매끄럽게 바뀐다. 교과서 다섯 집 단추로 바로 가기.
// 규칙과 집 값 계산은 model.js(순수 함수, 시험 있음). 칠판 모드: 무대 위 글자는 CSS var(--bk), 조작 패널은 틀이 키운다.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { createShell, addBlock } from '../../src/shared/shell.js';
import { attachPivot } from '../../src/shared/orbitPivot.js';
import { h, s, icon, clear } from '../../src/shared/dom.js';
import {
  PARTS, PART_IDS, CLIMATES, climateById, judge, choiceToHouse, climateToHouse, regionOf, describeHouse, optLabel,
  isTent, PRESETS, tempWord, rainWord,
} from './model.js';
import { createKit, buildHouse } from './house.js';
import { createScenery, createWeather, SCENES } from './scenery.js';
import './style.css';

const SCENE_OF = { tropical: 'rainforest', dry: 'desert', temperate: 'field', cold: 'taiga', polar: 'snow' };
const SHORT = { tropical: '열대', dry: '건조', temperate: '온대', cold: '냉대', polar: '한대' };
const PRESET_ORDER = ['polar', 'cold', 'temperate', 'tropical', 'dry'];
const PRESET_NAME = { polar: '네네츠족의 춤', cold: '통나무집', temperate: '한옥', tropical: '열대 고상 가옥', dry: '사막의 흙집' };
const PART_LABEL = Object.fromEntries(PARTS.map((p) => [p.id, p.label]));
const STATE_WORD = { ok: '교과서와 맞아요', bad: '다시 생각해 봐요', free: '어느 쪽이든 괜찮아요', tent: '텐트에 들어 있어요', none: '아직 고르지 않았어요' };
const lerp = (a, b, t) => a + (b - a) * t;
/** 받침이 있으면 '을', 없으면 '를' */
const eul = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? '을' : '를'; };
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/** 상태 아이콘(선 SVG): ok 체크, bad 세모 느낌표, free 빈 동그라미 */
function stateIcon(st, cls = 'ch-ico') {
  const a = { class: `ds-icon ${cls}`, viewBox: '0 0 24 24', 'aria-hidden': 'true' };
  if (st === 'ok') return s('svg', a, s('circle', { cx: 12, cy: 12, r: 9 }), s('polyline', { points: '7.5 12.5 10.5 15.5 16.5 9' }));
  if (st === 'bad') return s('svg', a, s('path', { d: 'M12 3 2 21h20L12 3z' }), s('line', { x1: 12, y1: 10, x2: 12, y2: 14 }), s('line', { x1: 12, y1: 17.5, x2: 12, y2: 17.6 }));
  return s('svg', a, s('circle', { cx: 12, cy: 12, r: 9 }), s('line', { x1: 8, y1: 12, x2: 16, y2: 12 }));
}
const rotIcon = (dir) => s('svg', { class: 'ds-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' },
  s('path', { d: dir < 0 ? 'M4 12a8 8 0 1 0 2.3-5.6' : 'M20 12a8 8 0 1 1-2.3-5.6' }),
  s('polyline', { points: dir < 0 ? '4 3 4 8 9 8' : '20 3 20 8 15 8' }));

export default function mount(root) {
  const { stage, panel } = createShell(root, 't1-u3-climate-house');
  stage.classList.add('ch-stage');
  const st = {
    mode: 'build', ci: 0, choice: { roof: null, floor: null, window: null, wall: null }, lived: false, book: false,
    done: new Set(), t: PRESETS.temperate.t, p: PRESETS.temperate.p,
  };

  // ---------- 렌더러, 장면 ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.classList.add('ds-canvas', 'ch-canvas');
  renderer.domElement.setAttribute('role', 'img');
  stage.prepend(renderer.domElement);
  const labelRenderer = new CSS2DRenderer();
  labelRenderer.domElement.classList.add('ch-labels');
  stage.append(labelRenderer.domElement);

  const scene = new THREE.Scene();
  const sky = new THREE.Color(0xbcd7ee);
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 60, 170);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.3, 400);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.minDistance = 9;
  controls.maxDistance = 48;
  controls.enablePan = false;
  const HOME_DIR = new THREE.Vector3(0.5, 0.23, 0.84).normalize();
  const TARGET = new THREE.Vector3(0, 2.3, 0.6);
  let homeDist = 20;

  const hemi = new THREE.HemisphereLight(0xdfeaff, 0x5e6e40, 1.05);
  const sun = new THREE.DirectionalLight(0xfff2dc, 2.4);
  sun.position.set(9, 16, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 60 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(hemi, sun);

  const scenery = createScenery(scene);
  const weather = createWeather(scene);
  const kit = createKit();

  // ---------- 집(값이 바뀌면 매끄럽게) ----------
  let snapNext = false;
  let cur = null, curHp = null, fromHp = null, toHp = null, tw = 1, swap = null;
  function build(hp) {
    if (cur) { scene.remove(cur.group); cur.dispose(); }
    cur = buildHouse(hp, kit);
    scene.add(cur.group);
    curHp = hp;
    placeTags();
  }
  function lerpHp(a, b, t) {
    return { ...b, pitch: lerp(a.pitch, b.pitch, t), eaves: lerp(a.eaves, b.eaves, t), lift: lerp(a.lift, b.lift, t), win: lerp(a.win, b.win, t), wallT: lerp(a.wallT, b.wallT, t), ondol: t < 0.5 ? a.ondol : b.ondol };
  }
  const same = (a, b) => a && b && a.type === b.type && ['pitch', 'eaves', 'lift', 'win', 'wallT'].every((k) => Math.abs(a[k] - b[k]) < 1e-3) && a.ondol === b.ondol;
  function setHouse(hp, animate = true) {
    if (same(hp, toHp ?? curHp)) return;
    toHp = hp;
    if (!cur || !animate) { swap = null; tw = 1; build(hp); return; }
    if (swap) { swap.hp = hp; if (swap.built) build(hp); return; }
    if (hp.type !== curHp.type) { swap = { t: 0, hp }; tw = 1; return; }
    fromHp = { ...curHp }; tw = 0;
  }
  function stepHouse(dt) {
    if (swap) {
      swap.t += dt;
      if (swap.t < 0.22) cur.group.scale.y = Math.max(0.02, 1 - swap.t / 0.22);
      else {
        if (!swap.built) { build(swap.hp); swap.built = true; }
        const k = Math.min(1, (swap.t - 0.22) / 0.3);
        cur.group.scale.y = Math.max(0.02, ease(k));
        if (k >= 1) swap = null;
      }
      return;
    }
    if (tw < 1) { tw = Math.min(1, tw + dt / 0.35); build(lerpHp(fromHp, toHp, ease(tw))); }
  }

  // ---------- 무대 위 글 ----------
  const chipName = h('b', { class: 'ch-chip-name' });
  const chipSub = h('span', { class: 'ch-chip-sub' });
  const chip = h('div', { class: 'ch-chip' }, chipName, chipSub);
  const hint = h('p', { class: 'ch-hint' }, '끌어서 돌려 보고, 휠이나 두 손가락으로 크게 볼 수 있어요. 두 번 누르면 그 자리를 중심으로 돌아요');
  const live = h('p', { class: 'dc-sr-only', 'aria-live': 'polite' });
  stage.append(chip, hint, live);

  // 두 번 누르면 그 자리가 회전 중심(집과 마당 둘레 안). 「처음 방향」은 원래 중심으로 되돌린다.
  const pivot = attachPivot({
    controls, camera, scene,
    bounds: { min: [-12, 0, -12], max: [12, 9, 12] },
    groundY: 0,
    onPivot: () => { live.textContent = '회전 중심을 옮겼어요'; },
  });

  // 부분 이름표(CSS2D)
  const tags = {};
  for (const id of PART_IDS) {
    const el = h('div', { class: 'ch-tag' });
    const o = new CSS2DObject(el);
    o.visible = false;
    scene.add(o);
    tags[id] = { el, o };
  }
  function placeTags() {
    if (!cur) return;
    for (const id of PART_IDS) tags[id].o.position.copy(cur.anchors[id]);
  }
  function setTag(id, cls, iconSt, text) {
    const t = tags[id];
    t.el.className = `ch-tag ${cls}`;
    clear(t.el);
    if (iconSt) t.el.append(stateIcon(iconSt, 'ch-tag-ico'));
    t.el.append(h('span', {}, text));
    t.o.visible = true;
  }
  const hideTags = () => { for (const id of PART_IDS) tags[id].o.visible = false; };

  // ---------- 조작 패널 ----------
  const modeBtns = [];
  const modeSeg = h('div', { class: 'ds-seg ch-mode', role: 'group', 'aria-label': '활동 고르기' },
    [['build', '내가 지어 보기'], ['change', '기후 바꿔 보기']].map(([k, t]) => {
      const b = h('button', { type: 'button', class: 'ds-seg-btn', 'aria-pressed': String(k === st.mode), on: { click: () => setMode(k) } }, t);
      modeBtns.push([k, b]);
      return b;
    }));
  addBlock(panel, modeSeg);

  // ===== 1. 내가 지어 보기 =====
  const stepBtns = CLIMATES.map((c, i) => h('button', { type: 'button', class: 'ds-btn ch-step', 'aria-pressed': 'false', on: { click: () => goClimate(i) } },
    h('span', { class: 'ch-step-no' }, String(i + 1)), h('span', {}, SHORT[c.id])));
  const stepsBlock = addBlock(panel, h('div', { class: 'ds-ctl' }, h('div', { class: 'ch-steps', role: 'group', 'aria-label': '기후 카드 고르기' }, stepBtns)));

  const cardNo = h('span', { class: 'ch-card-no' });
  const cardTitle = h('p', { class: 'ch-card-title' });
  const cardLines = h('ul', { class: 'ch-card-lines' });
  const cardBlock = addBlock(panel, h('div', { class: 'ch-card' }, h('div', { class: 'ch-card-head' }, h('span', { class: 'dc-badge-key' }, '기후 카드'), cardNo), cardTitle, cardLines));

  const optBtns = {};   // part -> [[opt, btn]]
  const partBlocks = {};
  for (const part of PARTS) {
    optBtns[part.id] = [];
    const out = h('output', { class: 'ds-out' });
    const grid = h('div', { class: `ch-opts ch-opts-${part.opts.length}`, role: 'group', 'aria-label': part.label },
      part.opts.map(([k, t]) => {
        const b = h('button', { type: 'button', class: 'ds-btn ch-opt', 'aria-pressed': 'false', on: { click: () => choose(part.id, k) } }, t);
        optBtns[part.id].push([k, b]);
        return b;
      }));
    partBlocks[part.id] = addBlock(panel, h('div', { class: 'ds-ctl ch-part' }, h('div', { class: 'ds-label' }, h('span', { class: 'ch-part-k' }, part.label), out), grid));
    partBlocks[part.id].out = out;
  }

  const liveBtn = h('button', { type: 'button', class: 'ds-btn ds-primary ch-live', on: { click: onPrimary } });
  const missMsg = h('p', { class: 'ch-miss', hidden: true, role: 'status' });
  // 주요 버튼 띠: 패널 맨 아래에 붙어(sticky) 어느 스크롤 위치에서도 보인다. 아래에서 패널 끝으로 옮긴다
  const liveBlock = h('div', { class: 'ds-ctl ch-dock ds-wide' }, missMsg, liveBtn);
  liveBlock.classList.add('ds-block');

  const resSum = h('div', { class: 'dc-feedback ch-sum', role: 'status' });
  const resList = h('ul', { class: 'ch-res' });
  const bookBtn = h('button', { type: 'button', class: 'ds-btn ch-book-btn', 'aria-pressed': 'false', on: { click: () => { st.book = !st.book; syncBuild(); } } });
  const bookText = h('p', { class: 'ch-book-text', hidden: true });
  const resBlock = addBlock(panel, h('div', { class: 'ch-result', hidden: true }, resSum, resList, bookBtn, bookText));

  // ===== 2. 기후 바꿔 보기 =====
  const tOut = h('output', { class: 'ds-out' });
  const tRange = h('input', { class: 'ds-range', type: 'range', min: '0', max: '100', step: '1', 'aria-label': '기온', on: { input: () => { st.t = Number(tRange.value) / 100; syncChange(); } } });
  const pOut = h('output', { class: 'ds-out' });
  const pRange = h('input', { class: 'ds-range', type: 'range', min: '0', max: '100', step: '1', 'aria-label': '강수량', on: { input: () => { st.p = Number(pRange.value) / 100; syncChange(); } } });
  const ends = (a, b) => h('div', { class: 'ch-ends', 'aria-hidden': 'true' }, h('span', {}, a), h('span', {}, b));
  const slidersBlock = addBlock(panel, h('div', { class: 'ch-sliders' },
    h('div', { class: 'ds-ctl' }, h('label', { class: 'ds-label' }, '기온', tOut), tRange, ends('추워요', '더워요')),
    h('div', { class: 'ds-ctl' }, h('label', { class: 'ds-label' }, '강수량', pOut), pRange, ends('적어요', '많아요'))));

  const presetBtns = PRESET_ORDER.map((id) => h('button', { type: 'button', class: 'ds-btn ch-preset', 'aria-pressed': 'false', on: { click: () => { st.t = PRESETS[id].t; st.p = PRESETS[id].p; syncChange(); } } }, PRESET_NAME[id]));
  const presetBlock = addBlock(panel, h('div', { class: 'ds-ctl' }, h('h2', { class: 'ds-h2' }, '교과서 다섯 집으로 가기'), h('div', { class: 'ch-presets' }, presetBtns)));

  const nums = {};
  const numRow = (k, label) => { nums[k] = h('b', { class: 'ch-num-v' }); return h('div', { class: 'ch-num' }, h('span', { class: 'ch-num-k' }, label), nums[k]); };
  const nearText = h('p', { class: 'ch-near-text' });
  const nearName = h('b', { class: 'ch-near-name' });
  const readBlock = addBlock(panel, h('div', { class: 'ch-read' },
    h('p', { class: 'ch-near' }, h('span', { class: 'ch-num-k' }, '가장 닮은 교과서 집'), nearName),
    h('div', { class: 'ch-nums' }, numRow('roof', '지붕 경사'), numRow('eaves', '처마'), numRow('floor', '바닥'), numRow('window', '창'), numRow('wall', '벽 재료')),
    nearText));

  // ===== 함께 쓰는 설명 =====
  const em = (t) => h('span', { class: 'ch-em' }, t);
  const li = (...c) => h('li', { class: 'ch-li' }, ...c);
  addBlock(panel, h('div', { class: 'ds-note' }, em('비와 지붕 (89쪽)'),
    h('p', { class: 'ch-p' }, '비가 많이 내리는 곳에서는 나무 기둥이 비에 젖지 않도록 처마를 길게 뽑고, 빗물이 잘 흐르도록 지붕의 경사를 급하게 만들었어요. 비가 적은 곳은 돌이나 벽돌로 벽이 지붕을 받치는 벽 중심의 건축을 했어요.')));
  addBlock(panel, h('div', { class: 'ds-note' }, em('보는 방향'),
    h('div', { class: 'ds-row ch-view' },
      h('button', { type: 'button', class: 'ds-btn', 'aria-label': '왼쪽으로 돌리기', on: { click: () => orbit(-1) } }, rotIcon(-1), '왼쪽'),
      h('button', { type: 'button', class: 'ds-btn', 'aria-label': '오른쪽으로 돌리기', on: { click: () => orbit(1) } }, rotIcon(1), '오른쪽'),
      h('button', { type: 'button', class: 'ds-btn', on: { click: () => resetView() } }, icon('reset'), '처음 방향'))));
  addBlock(panel, h('div', { class: 'ds-note ch-small' }, em('모형과 출처'), h('ul', { class: 'ch-list' },
    li('집 모양과 규칙: 고등학교 통합사회 1 교과서 54쪽 탐구 「주생활의 특징」 글과 사진, 89쪽 「강수량에 따라 다르게 발전한 건축 양식」, 53쪽 기후에 따른 의생활.'),
    li('단순화한 모형이에요. 집의 크기와 모양은 원리를 보여 주려고 정한 값이에요.'),
    li('교과서에는 기후를 가르는 기온, 강수량 숫자가 없어서 슬라이더에는 숫자를 쓰지 않았어요.'),
    li('교과서가 말하지 않은 부분은 「어느 쪽이든 괜찮아요」로 두었어요. 예를 들어 통나무집의 지붕과 창, 사막 흙집의 바닥이에요.'))));

  panel.append(liveBlock);   // 주요 버튼 띠는 패널 맨 끝(sticky)
  panel.classList.add('ch-panel');

  // ---------- 동작 ----------
  function setMode(k) {
    st.mode = k;
    for (const [kk, b] of modeBtns) b.setAttribute('aria-pressed', String(kk === k));
    const build = k === 'build';
    for (const el of [stepsBlock, cardBlock, liveBlock, ...Object.values(partBlocks)]) el.hidden = !build;
    resBlock.hidden = !build || !st.lived;
    for (const el of [slidersBlock, presetBlock, readBlock]) el.hidden = build;
    if (build) syncBuild(); else syncChange();
    panel.scrollTop = 0;
  }
  function goClimate(i) {
    st.ci = i; st.lived = false; st.book = false;
    st.choice = { roof: null, floor: null, window: null, wall: null };
    syncBuild();
    panel.scrollTop = 0;
  }
  function choose(part, opt) {
    if (isTent(st.choice) && part !== 'wall') return;
    st.choice[part] = st.choice[part] === opt && part !== 'wall' ? opt : opt;
    st.lived = false; st.book = false;
    syncBuild();
  }
  function onPrimary() {
    const c = CLIMATES[st.ci];
    if (st.lived) { goClimate((st.ci + 1) % CLIMATES.length); return; }
    const j = judge(c.id, st.choice);
    if (j.missing.length) {
      missMsg.classList.add('ch-miss-now');
      scrollPanelTo(partBlocks[j.missing[0]]);
      return;
    }
    st.lived = true;
    if (j.allOk) st.done.add(c.id);
    syncBuild();
    scrollPanelTo(resBlock);
  }

  /** 패널 안에서만 스크롤해 el 을 패널 위쪽에 둔다(바깥 쪽 페이지는 움직이지 않게) */
  function scrollPanelTo(el) {
    const pr = panel.getBoundingClientRect();
    const z = panel.offsetHeight ? pr.height / panel.offsetHeight : 1;   // 칠판 모드 패널 zoom
    panel.scrollTop += (el.getBoundingClientRect().top - pr.top) / z - 12;
  }
  function syncBuild() {
    const c = CLIMATES[st.ci];
    stepBtns.forEach((b, i) => {
      b.setAttribute('aria-pressed', String(i === st.ci));
      b.classList.toggle('is-done', st.done.has(CLIMATES[i].id));
      b.setAttribute('aria-label', `${i + 1}. ${SHORT[CLIMATES[i].id]} 기후 카드${st.done.has(CLIMATES[i].id) ? ', 교과서와 맞게 지음' : ''}`);
    });
    cardNo.textContent = `${st.ci + 1} / ${CLIMATES.length}  ${c.name}`;
    cardTitle.textContent = c.title;
    clear(cardLines);
    for (const l of c.lines) cardLines.append(h('li', { class: 'ch-li' }, l));
    const tent = isTent(st.choice);
    for (const part of PARTS) {
      const off = tent && part.id !== 'wall';
      for (const [k, b] of optBtns[part.id]) {
        b.setAttribute('aria-pressed', String(!off && st.choice[part.id] === k));
        b.disabled = off;
      }
      partBlocks[part.id].out.textContent = off ? '텐트에 들어 있어요' : st.choice[part.id] ? optLabel(part.id, st.choice[part.id]) : '골라 보세요';
    }
    clear(liveBtn);
    if (st.lived) liveBtn.append(icon('next'), st.ci === CLIMATES.length - 1 ? '첫 기후 카드로' : '다음 기후로');
    else liveBtn.append(icon('play'), '이 집에서 살아 보기');
    const miss = st.lived ? [] : judge(c.id, st.choice).missing;
    missMsg.hidden = miss.length === 0;
    if (!miss.length) missMsg.classList.remove('ch-miss-now');
    else { const names = miss.map((p) => PART_LABEL[p]).join(', '); missMsg.textContent = `${names}${eul(names)} 더 골라 주세요`; }

    // 결과
    resBlock.hidden = !st.lived;
    const j = judge(c.id, st.choice);
    if (st.lived) {
      clear(resSum);
      resSum.className = `dc-feedback ch-sum ${j.allOk ? 'dc-feedback--ok' : 'dc-feedback--bad'}`;
      resSum.append(stateIcon(j.allOk ? 'ok' : 'bad', 'ch-sum-ico'), h('span', {},
        j.allOk ? `교과서 근거가 있는 ${j.need}곳이 모두 맞아요. ${c.house}과 같은 생각이에요.` : `교과서 근거가 있는 ${j.need}곳 가운데 ${j.ok}곳이 맞아요. 세모 표시를 고쳐 다시 살아 보세요.`));
      clear(resList);
      for (const r of j.parts) {
        const stt = r.s === 'tent' ? 'free' : r.s;
        resList.append(h('li', { class: `ch-res-row ch-${stt}` }, stateIcon(stt),
          h('div', { class: 'ch-res-body' },
            h('p', { class: 'ch-res-head' }, h('b', {}, PART_LABEL[r.part]), r.opt ? ` ${optLabel(r.part, r.opt)}` : '', h('span', { class: 'ch-res-state' }, STATE_WORD[r.s])),
            h('p', { class: 'ch-res-why' }, r.why))));
      }
      clear(bookBtn);
      bookBtn.setAttribute('aria-pressed', String(st.book));
      bookBtn.append(icon(st.book ? 'back' : 'page'), st.book ? '내가 지은 집으로' : '교과서의 집 보기');
      bookText.hidden = !st.book;
      bookText.textContent = st.book ? `교과서 54쪽, ${c.house}: ${c.text}` : '';
      live.textContent = `${c.name}. ${resSum.textContent}`;
    }
    // 무대
    scenery.set(SCENE_OF[c.id]);
    applySky(SCENE_OF[c.id]);
    const showBook = st.lived && st.book;
    const hp = showBook ? climateToHouse(PRESETS[c.id].t, PRESETS[c.id].p) : choiceToHouse(st.choice);
    setHouse(hp);
    chipName.textContent = `${c.name}의 땅`;
    chipSub.textContent = showBook ? `교과서의 집: ${c.house}` : st.lived ? '살아 보는 중' : c.title;
    weatherNow = st.lived ? c.weather : { rain: 0, snow: 0, sand: 0, heat: 0 };
    if (!st.lived) { weather.clear(); snapWeather(); }
    // 이름표
    if (st.lived && !showBook) {
      for (const r of j.parts) {
        if (r.s === 'tent' || (isTent(st.choice) && r.part !== 'wall' && r.s !== 'bad')) { tags[r.part].o.visible = false; continue; }
        const stt = r.s;
        setTag(r.part, `ch-tag-${stt}`, stt, `${PART_LABEL[r.part]} ${stt === 'ok' ? '맞아요' : stt === 'bad' ? '다시 생각해요' : '괜찮아요'}`);
      }
    } else if (showBook) {
      hideTags();
    } else {
      for (const id of PART_IDS) {
        if (isTent(st.choice) && id !== 'wall') { tags[id].o.visible = false; continue; }
        if (st.choice[id]) setTag(id, 'ch-tag-plain', null, `${PART_LABEL[id]} ${optLabel(id, st.choice[id])}`);
        else tags[id].o.visible = false;
      }
    }
    renderer.domElement.setAttribute('aria-label', `${c.name}의 땅에 지은 집. ${describeText(hp)}`);
  }

  function describeText(hp) {
    const d = describeHouse(hp);
    return `지붕 경사 ${d.roof}, 처마 ${d.eaves}, 바닥 ${d.floor}, 창 ${d.window}, 벽 재료 ${d.wall}.`;
  }

  function syncChange() {
    tRange.value = String(Math.round(st.t * 100));
    pRange.value = String(Math.round(st.p * 100));
    tOut.textContent = tempWord(st.t);
    pOut.textContent = rainWord(st.p);
    const hp = climateToHouse(st.t, st.p);
    const region = hp.region;
    const c = climateById(region);
    const d = describeHouse(hp);
    for (const k of ['roof', 'eaves', 'floor', 'window', 'wall']) nums[k].textContent = d[k];
    nearName.textContent = c.house;
    nearText.textContent = `교과서 54쪽: ${c.text}`;
    presetBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(PRESET_ORDER[i] === region && Math.abs(PRESETS[region].t - st.t) < 0.01 && Math.abs(PRESETS[region].p - st.p) < 0.01)));
    if (scenery.kind !== SCENE_OF[region]) { snapNext = true; }
    scenery.set(SCENE_OF[region]);
    applySky(SCENE_OF[region]);
    setHouse(hp);
    chipName.textContent = `기온 ${tempWord(st.t)}, 강수량 ${rainWord(st.p)}`;
    chipSub.textContent = `가장 닮은 집: ${c.house}`;
    const cold = st.t < 0.42;
    weatherNow = {
      rain: cold ? 0 : Math.max(0, (st.p - 0.3) / 0.7),
      snow: cold ? 0.35 + 0.65 * (1 - st.t / 0.42) : 0,
      sand: !cold && st.p < 0.3 ? 1 - st.p / 0.3 : 0,
      heat: st.t > 0.7 ? (st.t - 0.7) / 0.3 : 0,
    };
    // 이름표: 지금 집의 부분을 말로
    const word = { roof: `지붕 ${d.roof}`, floor: `바닥 ${d.floor}`, window: `창 ${d.window}`, wall: `벽 ${d.wall}` };
    for (const id of PART_IDS) {
      if (hp.type === 'tent' && id !== 'wall') { tags[id].o.visible = false; continue; }
      setTag(id, 'ch-tag-plain', null, id === 'wall' && hp.type === 'tent' ? '가죽 텐트' : word[id]);
    }
    if (snapNext) { snapWeather(); weather.clear(); snapNext = false; }
    renderer.domElement.setAttribute('aria-label', `기온 ${tempWord(st.t)}, 강수량 ${rainWord(st.p)}인 곳의 집. ${describeText(hp)}`);
    const msg = `가장 닮은 교과서 집은 ${c.house}. ${describeText(hp)}`;
    if (live.textContent !== msg) live.textContent = msg;
  }

  let weatherNow = { rain: 0, snow: 0, sand: 0, heat: 0 };
  const wNow = { rain: 0, snow: 0, sand: 0, heat: 0 };
  function snapWeather() { Object.assign(wNow, weatherNow); }
  function applySky(k) {
    const S = SCENES[k];
    sky.setHex(S.sky);
    scene.fog.color.copy(sky);
    scene.fog.near = S.fog[0]; scene.fog.far = S.fog[1];
    sun.intensity = S.sun; sun.color.setHex(S.sunColor);
    hemi.color.setHex(S.hemi[0]); hemi.groundColor.setHex(S.hemi[1]); hemi.intensity = S.hemi[2];
  }

  // ---------- 보기 ----------
  function fit() {
    const w = stage.clientWidth, hgt = stage.clientHeight;
    const aspect = w / Math.max(1, hgt);
    homeDist = 23 * Math.max(1, 1.45 / aspect);
  }
  function resetView() {
    pivot.reset();
    camera.position.copy(TARGET).addScaledVector(HOME_DIR, homeDist);
    controls.target.copy(TARGET);
    controls.update();
  }
  function orbit(dir) {
    const off = camera.position.clone().sub(controls.target);
    off.applyAxisAngle(new THREE.Vector3(0, 1, 0), dir * Math.PI / 6);
    camera.position.copy(controls.target).add(off);
    controls.update();
  }
  function resize() {
    const w = stage.clientWidth, hgt = stage.clientHeight;
    if (!w || !hgt) return;
    renderer.setSize(w, hgt, false);
    labelRenderer.setSize(w, hgt);
    camera.aspect = w / hgt;
    camera.updateProjectionMatrix();
    const before = homeDist;
    fit();
    // 처음 방향 그대로라면 거리도 새 크기에 맞춘다
    const d = camera.position.distanceTo(controls.target);
    if (Math.abs(d - before) < 0.5 && controls.target.distanceTo(TARGET) < 1e-3) resetView();
  }
  if (typeof ResizeObserver === 'function') new ResizeObserver(resize).observe(stage);
  root.addEventListener('dc:layout', () => resize());

  // ---------- 시작 ----------
  setMode('build');
  fit();
  resize();
  resetView();
  if (import.meta.env?.DEV) window.__ch = { scene, camera, st, syncBuild, syncChange };

  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!root.isConnected) { renderer.setAnimationLoop(null); return; }
    stepHouse(dt);
    for (const k of Object.keys(wNow)) wNow[k] += (weatherNow[k] - wNow[k]) * Math.min(1, dt * 3);
    const r = cur?.roof;
    weather.update(dt, wNow, cur && {
      type: curHp.type,
      roofAt: r?.at,
      eave: r && { pitch: curHp.type === 'tent' ? 0 : curHp.pitch, hw: r.hw, hd: r.hd, e: r.e, zc: r.zc, yEave: r.yEave, yRidge: r.yRidge },
    });
    controls.update();
    renderer.render(scene, camera);
    labelRenderer.render(scene, camera);
  });
}

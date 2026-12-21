// scripts/t1-u3-climate-house/shots.mjs — 미리보기(embed/preview)를 여러 크기, 상태로 찍어 확인한다.
//   node scripts/t1-u3-climate-house/shots.mjs [묶음]   (먼저 npm run embed -- t1-u3-climate-house)
//   묶음: all(기본) | build | change | sizes
//   이 PC 규칙: 헤드리스 Chrome 하나, --disable-gpu + swiftshader(cdp.mjs), 캡처는 ASCII 경로 C:/Users/Public/sims-work/t1-u3-climate-house/shots
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launchChrome, sleep } from '../atlas/cdp.mjs';

const ID = 't1-u3-climate-house';
const WORK = 'C:/Users/Public/sims-work/t1-u3-climate-house';
const OUT = join(WORK, 'shots');
mkdirSync(OUT, { recursive: true });
const src = resolve(import.meta.dirname, '..', '..', 'embed', 'preview', `${ID}.html`);
const page = join(WORK, 'preview.html');
copyFileSync(src, page);
const url = `file:///${page.replaceAll('\\', '/')}`;
const which = process.argv[2] || 'all';

const W = `document.querySelector('.ds-${ID}')`;
const js = {
  set: (v) => `(()=>{const r=${W};const b=[...r.querySelectorAll('.dc-seg-btn')].find(b=>b.textContent==='${v}');b.click();return 1;})()`,
  click: (text) => `(()=>{const b=[...${W}.querySelectorAll('button')].find(b=>b.textContent.trim()==='${text}'||b.textContent.includes('${text}'));if(!b)return 'none';b.click();return b.textContent;})()`,
  pick: (group, text) => `(()=>{const g=${W}.querySelector('[role=group][aria-label="${group}"]');const b=[...g.querySelectorAll('button')].find(b=>b.textContent.trim()==='${text}');if(!b)return 'none';b.click();return 1;})()`,
  step: (i) => `(()=>{const b=${W}.querySelectorAll('.ch-step')[${i}];b.click();return 1;})()`,
  range: (label, v) => `(()=>{const i=${W}.querySelector('input[aria-label="${label}"]');i.value='${v}';i.dispatchEvent(new Event('input',{bubbles:true}));return i.value;})()`,
  scroll: (sel) => `(()=>{const e=${W}.querySelector('${sel}');if(e)e.scrollIntoView({block:'start'});return !!e;})()`,
  top: `${W}.querySelector('.ds-panel').scrollTop=0`,
  check: `(()=>{const r=${W};const out=[];for(const el of r.querySelectorAll('.ds-panel,.dc-topbar,.ch-chip')){if(el.scrollWidth>el.clientWidth+1)out.push(el.className+' 가로 넘침');}
    for(const t of r.querySelectorAll('.ch-opt,.ch-step,.ch-preset,.ds-btn')){if(t.offsetParent&&t.scrollWidth>t.clientWidth+1)out.push('넘친 단추: '+t.textContent);}
    const st=r.querySelector('.ds-stage').getBoundingClientRect();const p=r.querySelector('.ds-panel');
    const pr=p.getBoundingClientRect();const lb=r.querySelector('.ch-live');let live=null;if(lb&&lb.offsetParent){const b=lb.getBoundingClientRect();live=b.top>=pr.top-1&&b.bottom<=pr.bottom+1?'보임':'안 보임';}
    const vis=(sel)=>{const e=r.querySelector(sel);if(!e||!e.offsetParent)return null;const b=e.getBoundingClientRect();return b.top>=pr.top-1&&b.bottom<=pr.bottom+1;};
    const win=r.querySelector('[role=group][aria-label="창"]');const winVis=win&&win.offsetParent?(win.getBoundingClientRect().bottom<=r.querySelector('.ch-dock').getBoundingClientRect().top+1):null;
    return {out, live, sumVisible:vis('.ch-sum'), windowGroupAboveDock:winVis, panelScroll:[p.scrollHeight,p.clientHeight,p.scrollTop]};})()`,
};

const report = [];
async function shot(c, name, wait = 900) {
  await sleep(wait);
  const info = await c.evaluate(js.check);
  writeFileSync(join(OUT, `${name}.png`), await c.screenshot());
  report.push({ name, ...info });
}
async function open(w, h) {
  const c = await launchChrome({ width: w, height: h });
  await c.navigate(url);
  await sleep(4200);   // 로고 열림 화면이 끝날 때까지
  return c;
}
// 다섯 기후의 교과서 조합(근거 없는 부분은 사진과 닮게)
const ANSWERS = [
  ['tropical', { 지붕: '급하게', 바닥: '높이 띄우기', 창: '크고 많이', '벽 재료': '나무 판자' }],
  ['dry', { 지붕: '평평하게', 바닥: '땅에 붙이기', 창: '작게', '벽 재료': '흙과 모래' }],
  ['temperate', { 지붕: '급하게', 바닥: '대청마루와 온돌', 창: '크고 많이', '벽 재료': '나무 기둥과 주춧돌' }],
  ['cold', { 지붕: '급하게', 바닥: '땅에 붙이기', 창: '보통', '벽 재료': '통나무' }],
  ['polar', { '벽 재료': '동물 가죽' }],
];
const WRONG = { 지붕: '평평하게', 바닥: '땅에 붙이기', 창: '작게', '벽 재료': '흙과 모래' };

async function pickAll(c, combo) {
  // 벽 재료를 먼저(텐트면 나머지가 잠긴다)
  if (combo['벽 재료']) await c.evaluate(js.pick('벽 재료', combo['벽 재료']));
  for (const [g, v] of Object.entries(combo)) if (g !== '벽 재료') await c.evaluate(js.pick(g, v));
}

if (which === 'all' || which === 'build') {
  const c = await open(1280, 720);
  await c.evaluate(js.set('태블릿'));
  await c.evaluate(js.set('밝게'));
  await shot(c, '01-1280-light-start');
  for (let i = 0; i < ANSWERS.length; i++) {
    const [id, combo] = ANSWERS[i];
    await c.evaluate(js.step(i));
    await pickAll(c, combo);
    await shot(c, `b${i + 1}a-${id}-choosing`);
    await c.evaluate(js.click('이 집에서 살아 보기'));
    await shot(c, `b${i + 1}b-${id}-lived`, 2200);
    await c.evaluate(js.scroll('.ch-result'));
    await shot(c, `b${i + 1}c-${id}-lived-panel`, 300);
    await c.evaluate(js.click('교과서의 집 보기'));
    await shot(c, `b${i + 1}d-${id}-book`, 1500);
    await c.evaluate(js.top);
  }
  // 틀린 조합(열대)
  await c.evaluate(js.step(0));
  await pickAll(c, WRONG);
  await c.evaluate(js.click('이 집에서 살아 보기'));
  await shot(c, 'b6a-tropical-wrong-lived', 2200);
  await c.evaluate(js.scroll('.ch-result'));
  await shot(c, 'b6b-tropical-wrong-panel', 300);
  // 고르지 않고 누르기
  await c.evaluate(js.step(1));
  await c.evaluate(js.pick('지붕', '급하게'));
  await c.evaluate(js.click('이 집에서 살아 보기'));
  await shot(c, 'b7-dry-missing', 400);
  report.push({ name: 'errors-build', errors: [...c.errors] });
  await c.close();
}

if (which === 'all' || which === 'change') {
  const c = await open(1280, 720);
  await c.evaluate(js.set('태블릿'));
  await c.evaluate(js.set('밝게'));
  await c.evaluate(js.click('기후 바꿔 보기'));
  const P = ['네네츠족의 텐트형 가옥 춤', '침엽수림의 통나무집', '우리나라의 한옥', '열대 기후의 고상 가옥', '사막의 흙집'];
  for (let i = 0; i < P.length; i++) { await c.evaluate(js.click(P[i])); await shot(c, `c${i + 1}-preset-${i}`, 1800); }
  await c.evaluate(js.range('기온', 70)); await c.evaluate(js.range('강수량', 40));
  await shot(c, 'c6-mid', 1500);
  await c.evaluate(js.set('어둡게'));
  await shot(c, 'c7-dark', 800);
  report.push({ name: 'errors-change', errors: [...c.errors] });
  await c.close();
}

if (which === 'dock') {
  for (const [w, hh, board] of [[1280, 720, '태블릿'], [1024, 576, '태블릿'], [1920, 1080, '전자칠판'], [1180, 820, '태블릿']]) {
    const c = await open(w, hh);
    await c.evaluate(js.set(board));
    await c.evaluate(js.set('밝게'));
    await shot(c, `d-${w}-start`, 800);
    await c.evaluate(js.pick('지붕', '급하게'));
    await c.evaluate(js.pick('바닥', '높이 띄우기'));
    await shot(c, `d-${w}-choosing-missing`, 600);
    await c.evaluate(js.pick('창', '크고 많이'));
    await c.evaluate(js.pick('벽 재료', '나무 판자'));
    await shot(c, `d-${w}-choosing-all`, 600);
    await c.evaluate(js.click('이 집에서 살아 보기'));
    await shot(c, `d-${w}-lived`, 2000);
    report.push({ name: `errors-${w}`, errors: [...c.errors] });
    await c.close();
  }
}

if (which === 'all' || which === 'sizes') {
  // 어둡게 1280
  let c = await open(1280, 720);
  await c.evaluate(js.set('태블릿'));
  await c.evaluate(js.set('어둡게'));
  await pickAll(c, ANSWERS[0][1]);
  await c.evaluate(js.click('이 집에서 살아 보기'));
  await shot(c, 's1-1280-dark-lived', 2000);
  report.push({ name: 'errors-dark', errors: [...c.errors] });
  await c.close();
  // 칠판 1920
  c = await open(1920, 1080);
  await c.evaluate(js.set('전자칠판'));
  await c.evaluate(js.set('밝게'));
  await shot(c, 's2-1920-board-start', 1200);
  await c.evaluate(js.step(2));
  await pickAll(c, ANSWERS[2][1]);
  await c.evaluate(js.click('이 집에서 살아 보기'));
  await shot(c, 's3-1920-board-lived', 2200);
  await c.evaluate(js.scroll('.ch-result'));
  await shot(c, 's4-1920-board-panel', 400);
  await c.evaluate(js.set('어둡게'));
  await c.evaluate(js.click('기후 바꿔 보기'));
  await shot(c, 's5-1920-board-dark-change', 1500);
  report.push({ name: 'errors-1920', errors: [...c.errors] });
  await c.close();
  // 태블릿 1180
  c = await open(1180, 820);
  await c.evaluate(js.set('태블릿'));
  await c.evaluate(js.set('밝게'));
  await c.evaluate(js.step(3));
  await pickAll(c, ANSWERS[3][1]);
  await shot(c, 's6-1180-choosing', 1200);
  await c.evaluate(js.click('이 집에서 살아 보기'));
  await shot(c, 's7-1180-lived', 2200);
  report.push({ name: 'errors-1180', errors: [...c.errors] });
  await c.close();
  // 1024x576
  c = await open(1024, 576);
  await c.evaluate(js.set('태블릿'));
  await c.evaluate(js.set('밝게'));
  await shot(c, 's8-1024-start', 1000);
  await c.evaluate(js.step(4));
  await pickAll(c, ANSWERS[4][1]);
  await c.evaluate(js.click('이 집에서 살아 보기'));
  await shot(c, 's9-1024-lived', 2200);
  await c.evaluate(js.click('기후 바꿔 보기'));
  await shot(c, 's10-1024-change', 1500);
  report.push({ name: 'errors-1024', errors: [...c.errors] });
  await c.close();
}

console.log(JSON.stringify(report, null, 1));

// © 2026 김용현
// scripts/t1-u5-metro/shots.mjs — 미리보기(embed/preview)를 여러 크기로 찍어 확인한다.
//   node scripts/t1-u5-metro/shots.mjs [묶음 이름...]   (먼저 npm run embed -- t1-u5-metro)
//   묶음: virtual(가상 도시 전과 비교, old.html 이 있으면), light(1280x720 밝게), dark(1180x820 어둡게), small(1024x576), board(1920x1080 칠판)
//   SHOT_PREFIX=grid- 처럼 주면 파일 이름 앞에 붙인다.
//   이 PC 규칙: 헤드리스 Chrome 하나, --disable-gpu(cdp.mjs), 캡처는 ASCII 경로
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launchChrome, sleep } from '../atlas/cdp.mjs';

const ID = 't1-u5-metro';
const WORK = 'C:/Users/Public/sims-work/t1-u5-metro-seoul';
const OUT = join(WORK, 'shots');
mkdirSync(OUT, { recursive: true });
copyFileSync(resolve(import.meta.dirname, '..', '..', 'embed', 'preview', `${ID}.html`), join(WORK, 'preview.html'));
const url = (f, q = '') => `file:///${join(WORK, f).replaceAll('\\', '/')}${q}`;
const want = new Set(process.argv.slice(2));
const run = (k) => !want.size || want.has(k);

const W = (cls) => `document.querySelector('.${cls}')`;
const js = {
  set: (cls, v) => `(()=>{const r=${W(cls)};const b=[...r.querySelectorAll('.dc-seg-btn')].find(b=>b.textContent==='${v}');b.click();return 1;})()`,
  click: (cls, text) => `(()=>{const b=[...${W(cls)}.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(text)}&&b.offsetParent);if(!b)return 'none';b.click();return b.textContent;})()`,
  check: (cls) => `(()=>{const r=${W(cls)};const out=[];
    for(const el of r.querySelectorAll('.ds-panel,.dc-topbar')){if(el.scrollWidth>el.clientWidth+1)out.push(el.className+' 가로 넘침');}
    const st=r.querySelector('.ds-stage').getBoundingClientRect();
    const tags=[...r.querySelectorAll('.metro-tag')].filter(t=>t.style.opacity==='1'&&!t.closest('[hidden]')).map(t=>t.getBoundingClientRect());
    tags.forEach((a,i)=>{tags.slice(i+1).forEach(b=>{if(a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)out.push('이름표 겹침');});if(a.left<st.left-1||a.right>st.right+1||a.top<st.top-1)out.push('이름표 무대 밖');});
    const small=[...r.querySelectorAll('*')].filter(e=>e.offsetParent&&e.childNodes.length&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&parseFloat(getComputedStyle(e).fontSize)<12).map(e=>e.textContent.slice(0,20));
    if(small.length)out.push('12px 미만: '+small.slice(0,5).join(' / '));
    const prim=[...r.querySelectorAll('.ds-primary,.dc-btn--primary')].filter(b=>b.offsetParent).length;if(prim>1)out.push('채운 주색 버튼 '+prim+'개');
    const stats=[...r.querySelectorAll('.ds-stat-v')].filter(e=>e.offsetParent).map(e=>e.textContent);
    return {out, stats, stage:[Math.round(st.width),Math.round(st.height)], panelScroll: r.querySelector('.ds-panel').scrollHeight};})()`,
};

const report = [];
async function shot(c, cls, name) {
  await sleep(1500);
  const info = await c.evaluate(js.check(cls));
  name = `${process.env.SHOT_PREFIX || ''}${name}`;
  writeFileSync(join(OUT, `${name}.png`), await c.screenshot());
  report.push({ name, ...info });
}
async function open(file, w, hgt, q) {
  const c = await launchChrome({ width: w, height: hgt });
  await c.navigate(url(file, q));
  await sleep(4500);   // 로고 열림 화면이 끝날 때까지
  return c;
}
const cls = `ds-${ID}`;
async function seoulStages(c, prefix, list = [1, 2, 3, 4, 5]) {
  await c.evaluate(js.click(cls, '서울'));
  await sleep(1200);
  const btn = ['1960', '1970', '1980', '2000', '2010~'];
  for (const s of list) {
    await c.evaluate(js.click(cls, btn[s - 1]));
    await shot(c, cls, `${prefix}-seoul-${s}`);
  }
}

if (run('virtual')) {
  // 가상 도시: 바뀐 판(preview)과 예전 판(old.html)을 같은 연도에서
  for (const [file, k, tag] of [['preview.html', cls, 'new'], ['old.html', 'ds-_metroold', 'old']]) {
    if (!existsSync(join(WORK, file))) continue;
    const c = await open(file, 1280, 720, '?year=1995');
    await c.evaluate(js.set(k, '태블릿'));
    await c.evaluate(js.set(k, '밝게'));
    await shot(c, k, `00-virtual-${tag}-1995`);
    report.push({ name: `errors-virtual-${tag}`, errors: [...c.errors] });
    await c.close();
  }
}
if (run('light')) {
  const c = await open('preview.html', 1280, 720);
  await c.evaluate(js.set(cls, '태블릿'));
  await c.evaluate(js.set(cls, '밝게'));
  await seoulStages(c, '01-1280-light');
  await c.evaluate(js.click(cls, '표'));
  await shot(c, cls, '01-1280-light-seoul-5-table');
  await c.evaluate(js.click(cls, '가상 도시'));
  await shot(c, cls, '01-1280-light-back-virtual');
  report.push({ name: 'errors-1280', errors: [...c.errors] });
  await c.close();
}
if (run('dark')) {
  const c = await open('preview.html', 1180, 820);
  await c.evaluate(js.set(cls, '태블릿'));
  await c.evaluate(js.set(cls, '어둡게'));
  await seoulStages(c, '02-1180-dark');
  report.push({ name: 'errors-1180', errors: [...c.errors] });
  await c.close();
}
if (run('small')) {
  const c = await open('preview.html', 1024, 576);
  await c.evaluate(js.set(cls, '태블릿'));
  await c.evaluate(js.set(cls, '밝게'));
  await seoulStages(c, '03-1024-light');
  report.push({ name: 'errors-1024', errors: [...c.errors] });
  await c.close();
}
if (run('board')) {
  const c = await open('preview.html', 1920, 1080);
  await c.evaluate(js.set(cls, '전자칠판'));
  await c.evaluate(js.set(cls, '밝게'));
  await seoulStages(c, '04-1920-board');
  await c.evaluate(js.set(cls, '어둡게'));
  await shot(c, cls, '04-1920-board-dark-seoul-5');
  report.push({ name: 'errors-1920', errors: [...c.errors] });
  await c.close();
}
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));

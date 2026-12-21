// scripts/t1-u5-nanjido/shots.mjs — 미리보기(embed/preview)를 여러 크기, 연도, 트럭 수로 찍어 확인한다.
//   node scripts/t1-u5-nanjido/shots.mjs [묶음 이름...]   (먼저 npm run embed -- t1-u5-nanjido)
//   묶음: years, board, tablet, small (안 주면 모두)
//   이 PC 규칙: 헤드리스 Chrome 하나, --disable-gpu + swiftshader(cdp.mjs), 매번 새 user-data-dir,
//   캡처는 ASCII 경로 C:/Users/Public/sims-work/t1-u5-nanjido/shots
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launchChrome, sleep } from '../atlas/cdp.mjs';

const ID = 't1-u5-nanjido';
const WORK = 'C:/Users/Public/sims-work/t1-u5-nanjido';
const OUT = join(WORK, 'shots');
mkdirSync(OUT, { recursive: true });
const src = resolve(import.meta.dirname, '..', '..', 'embed', 'preview', `${ID}.html`);
const page = join(WORK, 'preview.html');
copyFileSync(src, page);
const url = `file:///${page.replaceAll('\\', '/')}`;
const want = new Set(process.argv.slice(2));
const run = (k) => !want.size || want.has(k);

const W = `document.querySelector('.ds-${ID}')`;
const js = {
  set: (attr, v) => `(()=>{const r=${W};const b=[...r.querySelectorAll('.dc-seg-btn')].find(b=>b.textContent==='${v}');b.click();return r.getAttribute('${attr}');})()`,
  range: (label, v) => `(()=>{const i=${W}.querySelector('input[aria-label="${label}"]');i.value='${v}';i.dispatchEvent(new Event('input',{bubbles:true}));return i.value;})()`,
  click: (text) => `(()=>{const b=[...${W}.querySelectorAll('button')].find(b=>b.textContent.includes('${text}'));if(!b)return 'none';b.click();return b.textContent;})()`,
  check: `(()=>{const r=${W};const out=[];for(const el of r.querySelectorAll('.ds-panel,.nj-head,.dc-topbar')){if(el.scrollWidth>el.clientWidth+1)out.push(el.className+' 가로 넘침');}
    const st=r.querySelector('.ds-stage').getBoundingClientRect();const cv=r.querySelector('.nj-canvas').getBoundingClientRect();
    if(cv.bottom>st.bottom+1)out.push('캔버스가 무대 밖');
    for(const t of r.querySelectorAll('.nj-read-k,.nj-read-v,.nj-read-sub')){if(t.scrollWidth>t.clientWidth+1)out.push('잘린 글: '+t.textContent);}
    const reads=[...r.querySelectorAll('.nj-read')].map(e=>e.querySelector('.nj-read-v').textContent+' / '+e.querySelector('.nj-read-sub').textContent);
    return {out, reads, stage:[Math.round(st.width),Math.round(st.height)], canvas:[Math.round(cv.width),Math.round(cv.height)]};})()`,
};

const report = [];
async function shot(c, name) {
  await sleep(1200);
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
const setYear = (c, y) => c.evaluate(js.range('연도', y));
const setTrucks = (c, t) => c.evaluate(js.range('하루 트럭 수', t));

if (run('years')) {
  const c = await open(1280, 720);
  await c.evaluate(js.set('data-board', '태블릿'));
  await c.evaluate(js.set('data-theme', '밝게'));
  await shot(c, '01-1280-light-1978');
  await setYear(c, 1985); await shot(c, '02-1280-light-1985');
  await setYear(c, 1993); await shot(c, '03-1280-light-1993');
  await setYear(c, 1996); await shot(c, '04-1280-light-1996');
  await setYear(c, 2002); await shot(c, '05-1280-light-2002');
  await setYear(c, 2026); await shot(c, '06-1280-light-now');
  // 만약에: 트럭이 많으면 1993년 전에 가득 참, 적으면 낮음
  await setTrucks(c, 4500); await setYear(c, 1990); await shot(c, '07-1280-light-if4500-1990');
  await setTrucks(c, 1000); await setYear(c, 1993); await shot(c, '08-1280-light-if1000-1993');
  await c.evaluate(js.set('data-theme', '어둡게'));
  await setTrucks(c, 3000); await setYear(c, 1988); await shot(c, '09-1280-dark-1988');
  // 재생 중
  await setYear(c, 1980);
  await c.evaluate(js.click('재생'));
  await sleep(2500);
  await shot(c, '10-1280-dark-playing');
  await c.evaluate(js.click('멈추기'));
  report.push({ name: 'errors-1280', errors: [...c.errors] });
  await c.close();
}
if (run('board')) {
  const c = await open(1920, 1080);
  await c.evaluate(js.set('data-board', '전자칠판'));
  await c.evaluate(js.set('data-theme', '밝게'));
  await setYear(c, 1990); await shot(c, '11-1920-board-1990');
  await setYear(c, 2026); await shot(c, '12-1920-board-now');
  await c.evaluate(js.set('data-theme', '어둡게'));
  await setTrucks(c, 6000); await setYear(c, 1988); await shot(c, '13-1920-board-dark-if6000');
  report.push({ name: 'errors-1920', errors: [...c.errors] });
  await c.close();
}
if (run('tablet')) {
  const c = await open(1180, 820);
  await c.evaluate(js.set('data-board', '태블릿'));
  await c.evaluate(js.set('data-theme', '밝게'));
  await setYear(c, 1993); await shot(c, '14-1180-tablet-1993');
  await c.evaluate(js.set('data-theme', '어둡게'));
  await setYear(c, 2026); await shot(c, '15-1180-tablet-dark-now');
  report.push({ name: 'errors-1180', errors: [...c.errors] });
  await c.close();
}
if (run('small')) {
  const c = await open(1024, 576);
  await c.evaluate(js.set('data-board', '태블릿'));
  await c.evaluate(js.set('data-theme', '밝게'));
  await setYear(c, 1990); await shot(c, '16-1024-light-1990');
  await setTrucks(c, 5000); await setYear(c, 1992); await shot(c, '17-1024-light-if5000');
  await c.evaluate(js.set('data-theme', '어둡게'));
  await setTrucks(c, 3000); await setYear(c, 2026); await shot(c, '18-1024-dark-now');
  report.push({ name: 'errors-1024', errors: [...c.errors] });
  await c.close();
}
console.log(JSON.stringify(report, null, 1));

// scripts/s1-u2-mountain-rain/shots.mjs — 미리보기(embed/preview)를 여러 크기, 상태로 찍어 확인한다.
//   node scripts/s1-u2-mountain-rain/shots.mjs   (먼저 npm run embed -- s1-u2-mountain-rain)
//   이 PC 규칙: 헤드리스 Chrome 하나, --disable-gpu(cdp.mjs), 캡처는 ASCII 경로 C:/Users/Public/sims-work/s1-u2-mountain-rain/shots
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launchChrome, sleep } from '../atlas/cdp.mjs';

const ID = 's1-u2-mountain-rain';
const WORK = 'C:/Users/Public/sims-work/s1-u2-mountain-rain';
const OUT = join(WORK, 'shots');
mkdirSync(OUT, { recursive: true });
const src = resolve(import.meta.dirname, '..', '..', 'embed', 'preview', `${ID}.html`);
const page = join(WORK, 'preview.html');
copyFileSync(src, page);
const url = `file:///${page.replaceAll('\\', '/')}`;

const W = `document.querySelector('.ds-${ID}')`;
const js = {
  set: (attr, v) => `(()=>{const r=${W};const b=[...r.querySelectorAll('.dc-seg-btn')].find(b=>b.textContent==='${v}');b.click();return r.getAttribute('${attr}');})()`,
  range: (label, v) => `(()=>{const i=${W}.querySelector('input[aria-label="${label}"]');i.value='${v}';i.dispatchEvent(new Event('input',{bubbles:true}));return i.value;})()`,
  click: (text) => `(()=>{const b=[...${W}.querySelectorAll('button')].find(b=>b.textContent.includes('${text}'));if(!b)return 'none';b.click();return b.textContent;})()`,
  overflow: `(()=>{const r=${W};const out=[];for(const el of r.querySelectorAll('.ds-panel,.mr-head,.dc-topbar')){if(el.scrollWidth>el.clientWidth+1)out.push(el.className+' 가로 넘침');}
    const st=r.querySelector('.ds-stage').getBoundingClientRect();const hd=r.querySelector('.mr-head').getBoundingClientRect();const cv=r.querySelector('.mr-canvas').getBoundingClientRect();
    if(cv.bottom>st.bottom+1)out.push('캔버스가 무대 밖');
    for(const t of r.querySelectorAll('.mr-read-k,.mr-read-v')){if(t.scrollWidth>t.clientWidth+1)out.push('잘린 글: '+t.textContent);}
    return {out, stage:[Math.round(st.width),Math.round(st.height)], head:Math.round(hd.height), canvas:[Math.round(cv.width),Math.round(cv.height)]};})()`,
};

const report = [];
async function shot(c, name) {
  await sleep(400);
  const info = await c.evaluate(js.overflow);
  writeFileSync(join(OUT, `${name}.png`), await c.screenshot());
  report.push({ name, ...info });
}

async function open(w, h) {
  const c = await launchChrome({ width: w, height: h });
  await c.navigate(url);
  await sleep(3800);   // 로고 열림 화면이 끝날 때까지
  return c;
}

// 1) 1280x720 밝게, 처음
let c = await open(1280, 720);
await c.evaluate(js.set('data-board', '태블릿'));
await c.evaluate(js.set('data-theme', '밝게'));
await shot(c, '01-1280x720-light-start');
// 여름 재생 중간
await c.evaluate(js.click('바람 불게 하기'));
await sleep(6500);
await shot(c, '02-1280x720-light-summer-playing');
await c.evaluate(js.click('멈추기'));
// 한 철 끝
await c.evaluate(js.range('한 철 가운데 지나간 때', 1000));
await shot(c, '03-1280x720-light-summer-end');
// 산 높이 0
await c.evaluate(js.range('산 높이', 0));
await shot(c, '04-1280x720-light-h0-end');
// 어둡게 + 견주기
await c.evaluate(js.set('data-theme', '어둡게'));
await c.evaluate(js.click('교과서와 견주기'));
await sleep(200);
await c.evaluate(`${W}.querySelector('.mr-cmp').scrollIntoView()`);
await shot(c, '05-1280x720-dark-h0-compare');
// 겨울 끝
await c.evaluate(js.range('산 높이', 100));
await c.evaluate(js.click('겨울'));
await c.evaluate(js.range('한 철 가운데 지나간 때', 1000));
await c.evaluate(`${W}.querySelector('.ds-panel').scrollTop=0`);
await shot(c, '06-1280x720-dark-winter-end');
// 여름 중간(멈춘 상태) 어둡게
await c.evaluate(js.click('여름'));
await c.evaluate(js.range('한 철 가운데 지나간 때', 450));
await shot(c, '07-1280x720-dark-summer-mid');
report.push({ name: 'errors-1280', errors: [...c.errors] });
await c.close();

// 2) 칠판 1920x1080
c = await open(1920, 1080);
await c.evaluate(js.set('data-board', '전자칠판'));
await c.evaluate(js.set('data-theme', '밝게'));
await sleep(300);
await shot(c, '08-1920x1080-board-start');
await c.evaluate(js.range('한 철 가운데 지나간 때', 600));
await shot(c, '09-1920x1080-board-summer-mid');
await c.evaluate(js.range('한 철 가운데 지나간 때', 1000));
await shot(c, '10-1920x1080-board-summer-end');
await c.evaluate(js.set('data-theme', '어둡게'));
await c.evaluate(js.range('산 높이', 0));
await shot(c, '11-1920x1080-board-dark-h0');
report.push({ name: 'errors-1920', errors: [...c.errors] });
await c.close();

// 3) 태블릿 1180x820
c = await open(1180, 820);
await c.evaluate(js.set('data-board', '태블릿'));
await c.evaluate(js.set('data-theme', '밝게'));
await c.evaluate(js.range('한 철 가운데 지나간 때', 1000));
await shot(c, '12-1180x820-tablet-summer-end');
await c.evaluate(js.set('data-theme', '어둡게'));
await c.evaluate(js.click('겨울'));
await c.evaluate(js.range('한 철 가운데 지나간 때', 500));
await shot(c, '13-1180x820-tablet-dark-winter-mid');
report.push({ name: 'errors-1180', errors: [...c.errors] });
await c.close();

// 4) 1024x576
c = await open(1024, 576);
await c.evaluate(js.set('data-board', '태블릿'));
await c.evaluate(js.set('data-theme', '밝게'));
await c.evaluate(js.range('한 철 가운데 지나간 때', 1000));
await shot(c, '14-1024x576-summer-end');
await c.evaluate(js.range('산 높이', 0));
await c.evaluate(js.set('data-theme', '어둡게'));
await shot(c, '15-1024x576-dark-h0');
report.push({ name: 'errors-1024', errors: [...c.errors] });
await c.close();

console.log(JSON.stringify(report, null, 1));

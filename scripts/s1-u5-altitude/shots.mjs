// scripts/s1-u5-altitude/shots.mjs — 고도 엘리베이터 미리보기(embed/preview) 캡처와 콘솔 오류 확인
//   node scripts/s1-u5-altitude/shots.mjs [출력 폴더]   (기본 C:/Users/Public/sims-work/s1-u5-altitude/shots)
//   먼저 npm run embed -- s1-u5-altitude. 헤드리스 Chrome 은 한 번에 하나, --disable-gpu (scripts/atlas/cdp.mjs).
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launchChrome, sleep } from '../atlas/cdp.mjs';

const OUT = process.argv[2] || 'C:/Users/Public/sims-work/s1-u5-altitude/shots';
mkdirSync(OUT, { recursive: true });
const URL_ = pathToFileURL(resolve(import.meta.dirname, '../../embed/preview/s1-u5-altitude.html')).href;
const R = 'document.querySelector(".ds-s1-u5-altitude")';
const js = {
  seg: (t) => `(()=>{const b=[...${R}.querySelectorAll('.dc-seg-btn')].find(x=>x.textContent.trim()==='${t}'); b.click(); return !!b;})()`,
  click: (sel, text) => `(()=>{const b=[...${R}.querySelectorAll('${sel}')].find(x=>${text ? `x.textContent.includes('${text}')` : 'true'}); if(!b) return false; b.click(); return true;})()`,
  overflow: `(()=>{const r=${R}; const out=[]; for (const el of r.querySelectorAll('.ds-panel, .ds-stage, .dc-topbar')) { const b=el.getBoundingClientRect(); if (b.right>innerWidth+1||b.bottom>innerHeight+1) out.push(el.className+' '+Math.round(b.right)+'x'+Math.round(b.bottom)); } return out; })()`,
};

const CASES = [
  { name: '01-light-1280-start', w: 1280, h: 720, steps: [] },
  { name: '02-light-1280-picked', w: 1280, h: 720, steps: [js.click('.dc-option', '보고타')] },
  { name: '03-light-1280-manaus', w: 1280, h: 720, steps: [js.click('.dc-option', '보고타'), js.click('.ds-primary', '엘리베이터')] },
  { name: '04-light-1280-bogota', w: 1280, h: 720, steps: [js.click('.dc-option', '보고타'), js.click('.ds-primary', '엘리베이터'), js.click('.alt-go', '보고타')] },
  { name: '05-light-1280-elalto-compare', w: 1280, h: 720, steps: [js.click('.dc-option', '마나우스'), js.click('.ds-primary', '엘리베이터'), js.click('.alt-go', '엘 알토'), js.click('.ds-primary', '교과서')] },
  { name: '06-dark-1280-quito', w: 1280, h: 720, steps: [js.seg('어둡게'), js.click('.dc-option', '보고타'), js.click('.ds-primary', '엘리베이터'), js.click('.alt-go', '키토')] },
  { name: '07-board-light-1920', w: 1920, h: 1080, steps: [js.seg('밝게'), js.click('.dc-option', '보고타'), js.click('.ds-primary', '엘리베이터'), js.click('.alt-go', '보고타')] },
  { name: '08-board-dark-1920-compare', w: 1920, h: 1080, steps: [js.seg('어둡게'), js.click('.dc-option', '보고타'), js.click('.ds-primary', '엘리베이터'), js.click('.alt-go', '라파스'), js.click('.ds-primary', '교과서')] },
  { name: '18-board-light-1920-elalto', w: 1920, h: 1080, steps: [js.seg('밝게'), js.click('.dc-option', '보고타'), js.click('.ds-primary', '엘리베이터'), js.click('.alt-go', '엘 알토')] },
  { name: '09-board-light-1920-start', w: 1920, h: 1080, steps: [js.seg('밝게')] },
  { name: '10-tablet-1180', w: 1180, h: 820, steps: [js.seg('밝게'), js.click('.dc-option', '보고타'), js.click('.ds-primary', '엘리베이터'), js.click('.alt-go', '라파스')] },
  { name: '11-tablet-1180-table', w: 1180, h: 820, steps: [js.seg('밝게'), js.click('.dc-option', '보고타'), js.click('.ds-primary', '엘리베이터'), js.click('.alt-tablebtn')] },
  { name: '12-small-1024x576', w: 1024, h: 576, steps: [js.seg('밝게'), js.click('.dc-option', '보고타'), js.click('.ds-primary', '엘리베이터'), js.click('.alt-go', '보고타')] },
  { name: '13-small-1024x576-compare', w: 1024, h: 576, steps: [js.seg('밝게'), js.click('.dc-option', '보고타'), js.click('.ds-primary', '엘리베이터'), js.click('.alt-go', '키토'), js.click('.ds-primary', '교과서')] },
  { name: '15-light-1280-drag-mid', w: 1280, h: 720, steps: [js.seg('밝게'), js.click('.dc-option', '마나우스'), js.click('.ds-primary', '엘리베이터'), 'DRAG:0.45'] },
  { name: '16-light-1280-drag-top', w: 1280, h: 720, steps: [js.seg('밝게'), js.click('.dc-option', '마나우스'), js.click('.ds-primary', '엘리베이터'), 'DRAG:1.0'] },
  { name: '17-light-1280-locked-compare', w: 1280, h: 720, steps: [js.seg('밝게'), js.click('.dc-option', '보고타'), js.click('.ds-primary', '엘리베이터')] },
  { name: '14-tablet-portrait-820', w: 820, h: 1180, steps: [js.seg('밝게'), js.click('.dc-option', '보고타'), js.click('.ds-primary', '엘리베이터'), js.click('.alt-go', '키토')] },
];

const only = process.env.ONLY;
const report = [];
const c = await launchChrome({ width: 1280, height: 720 });
try {
  for (const cs of CASES) {
    if (only && !cs.name.includes(only)) continue;
    await c.resize(cs.w, cs.h);
    await c.navigate(URL_);
    await sleep(3400);   // 로고 열림이 끝나기를 기다린다
    const ok = [];
    for (const st of cs.steps) {
      if (st.startsWith('DRAG:')) {
        // 엘리베이터 통로를 실제 마우스로 끈다: 0m 에서 시작해 (비율 x 5,000m) 까지
        const f = +st.slice(5);
        const r = await c.evaluate(`(()=>{const s=${R}.querySelector('.alt-shaft-bg').getBoundingClientRect(); return [s.x+s.width/2, s.bottom, s.top];})()`);
        const [x, yb, yt] = r;
        const y0 = yb - 2, y1 = yb - (yb - yt) * f * (5000 / 5000) + 2;
        await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y: y0, button: 'left', clickCount: 1 });
        for (let i = 1; i <= 12; i++) { await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: y0 + (y1 - y0) * i / 12, button: 'left', buttons: 1 }); await sleep(40); }
        await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y: y1, button: 'left', clickCount: 1 });
        ok.push(await c.evaluate(`${R}.querySelector('.alt-cabin').getAttribute('aria-valuenow')`));
      } else ok.push(await c.evaluate(st));
      await sleep(1300);
    }
    if (cs.extra) await c.evaluate(cs.extra);
    await sleep(500);
    const png = await c.screenshot();
    writeFileSync(join(OUT, `${cs.name}.png`), png);
    const over = await c.evaluate(js.overflow);
    report.push(`${cs.name}: steps ${JSON.stringify(ok)} overflow ${JSON.stringify(over)}`);
  }
} finally {
  report.push(`errors: ${JSON.stringify(c.errors)}`);
  await c.close();
}
console.log(report.join('\n'));

// © 2026 김용현
// scripts/t1-u5-metro/interact.mjs — 실제 마우스 입력으로 확인: 가상 도시와 서울을 여러 번 오가기(보이는 캔버스),
// 서울 확대 사진(단계 1, 3), 두 번 눌러 회전 중심 바꾸기, 초당 그림 수.
//   node scripts/t1-u5-metro/interact.mjs   (먼저 npm run embed -- t1-u5-metro, shots.mjs 가 preview.html 을 복사)
import { copyFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launchChrome, sleep } from '../atlas/cdp.mjs';

const WORK = 'C:/Users/Public/sims-work/t1-u5-metro-seoul';
copyFileSync(resolve(import.meta.dirname, '..', '..', 'embed', 'preview', 't1-u5-metro.html'), join(WORK, 'preview.html'));
const OUT = join(WORK, 'shots');
const R = `document.querySelector('.ds-t1-u5-metro')`;
const c = await launchChrome({ width: 1280, height: 720 });
const out = {};
const mouse = async (type, x, y, extra = {}) => c.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...extra });
const click = async (x, y, n = 1) => { for (let k = 1; k <= n; k++) { await mouse('mousePressed', x, y, { clickCount: k }); await mouse('mouseReleased', x, y, { clickCount: k }); } };
const btnXY = async (text) => c.evaluate(`(()=>{const b=[...${R}.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(text)}&&b.offsetParent);const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];})()`);
const visibleCanvases = () => c.evaluate(`[...${R}.querySelectorAll('canvas.ds-canvas')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height>100).map(e=>(e.classList.contains('metro-seoul-canvas')?'seoul':'virtual')+':'+Math.round(e.getBoundingClientRect().top))`);
const fps = () => c.evaluate(`new Promise(r=>{let n=0;const t0=performance.now();const f=()=>{n++;if(performance.now()-t0<2000)requestAnimationFrame(f);else r(Math.round(n/((performance.now()-t0)/1000)));};requestAnimationFrame(f);})`);
try {
  await c.navigate(`file:///${join(WORK, 'preview.html').replaceAll('\\', '/')}`);
  await sleep(5000);
  await c.evaluate(`(()=>{for(const v of ['태블릿','밝게'])[...${R}.querySelectorAll('.dc-seg-btn')].find(b=>b.textContent===v).click();})()`);
  await sleep(800);
  // 여러 번 오가기
  out.toggle = [];
  for (let n = 0; n < 4; n++) {
    for (const m of ['서울', '가상 도시']) {
      await click(...(await btnXY(m)));
      await sleep(900);
      out.toggle.push(`${m} -> ${(await visibleCanvases()).join(',')}`);
    }
  }
  await click(...(await btnXY('서울')));
  await sleep(1500);
  out.fpsSeoul = await fps();
  // 확대: 서울 이름표 근처에서 휠
  const tag = await c.evaluate(`(()=>{const t=[...${R}.querySelectorAll('.metro-tag-big')].find(e=>e.offsetParent);const r=t.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height+30];})()`);
  for (let k = 0; k < 6; k++) { await c.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: tag[0], y: tag[1], deltaX: 0, deltaY: -120 }); await sleep(120); }
  await sleep(1500);
  for (const [s, b] of [[1, '1960'], [2, '1970'], [3, '1980'], [5, '2010~']]) {
    await click(...(await btnXY(b)));
    await sleep(1600);
    writeFileSync(join(OUT, `grid-07-zoom-seoul-${s}.png`), await c.screenshot());
  }
  out.fpsSeoulZoom = await fps();
  // 두 번 눌러 회전 중심 바꾸기: 무대 왼쪽 아래 쪽을 두 번 누르고 알림 글을 읽는다
  const st = await c.evaluate(`(()=>{const r=${R}.querySelector('.ds-stage').getBoundingClientRect();return [r.x+r.width*0.3,r.y+r.height*0.7];})()`);
  await click(st[0], st[1], 2);
  await sleep(1200);
  out.pivotLive = await c.evaluate(`[...${R}.querySelectorAll('[aria-live]')].map(e=>e.textContent).filter(t=>t.includes('중심')).join('|')`);
  writeFileSync(join(OUT, 'grid-08-after-pivot.png'), await c.screenshot());
  // 가상 도시로 돌아가 같은지
  await click(...(await btnXY('가상 도시')));
  await sleep(1200);
  out.back = await visibleCanvases();
  out.fpsVirtual = await fps();
  writeFileSync(join(OUT, 'grid-09-back-virtual.png'), await c.screenshot());
  out.errors = [...c.errors];
} finally { await c.close(); }
console.log(JSON.stringify(out, null, 1));

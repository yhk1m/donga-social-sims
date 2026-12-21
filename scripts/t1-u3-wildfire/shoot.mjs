// 미리보기(embed/preview/t1-u3-wildfire.html) 캡처. 헤드리스 Chrome 하나(--disable-gpu, 새 user-data-dir)를 띄워 찍고 닫는다.
// 사용: node scripts/t1-u3-wildfire/shoot.mjs <장면> [W x H : theme : board ...]
//   장면: first(처음), pick(불씨 고르는 중, 키보드 자리), run(번지는 중 멈춤), endoff(장비 끈 끝), endon(장비 켠 끝), records(기록 여러 줄)
//   캡처는 C:/Users/Public/sims-work/t1-u3-wildfire/shots/ 에 (한글 경로에 쓰지 않는다)
import { launchChrome, sleep } from '../atlas/cdp.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = 'C:/Users/Public/sims-work/t1-u3-wildfire/shots';
mkdirSync(OUT, { recursive: true });
const [scene = 'first', ...modes] = process.argv.slice(2);
const url = 'file:///' + encodeURI(join(APP, 'embed', 'preview', 't1-u3-wildfire.html').replaceAll('\\', '/'));

// 불씨 자리: 숲에서 100m 안(21열 24행), 100m 밖(29열 24행)
const NEAR = [21, 24], FAR = [29, 24];
const SCENES = {
  first: '',
  pick: `cell(${FAR}); opt('강함'); opt('매우 마름'); cv.focus(); key('ArrowLeft'); key('ArrowUp');`,
  run: `cell(${NEAR}); opt('강함'); opt('매우 마름'); btn('불씨 놓기').click(); await wait(3200); btn('잠깐 멈추기').click();`,
  endoff: `cell(${FAR}); opt('강함'); opt('매우 마름'); opt('밤'); btn('불씨 놓기').click(); await wait(300); btn('끝까지 보기').click();`,
  endon: `cell(${FAR}); opt('강함'); opt('매우 마름'); opt('밤'); sw('AI CCTV'); sw('드론 열화상 카메라'); btn('불씨 놓기').click(); await wait(300); btn('끝까지 보기').click();`,
  records: `cell(${FAR}); opt('보통');
    const go = async () => { btn('불씨 놓기').click(); await wait(200); btn('끝까지 보기').click(); await wait(200); };
    await go(); opt('약함'); await go(); opt('강함'); await go(); opt('매우 마름'); await go(); sw('AI CCTV'); await go(); cell(${NEAR}); await go(); btn('실행 기록 표 보기').click();`,
};

for (const m of modes.length ? modes : ['1280x720:light:off']) {
  const [wh, theme, board] = m.split(':');
  const [w, h] = wh.split('x').map(Number);
  const c = await launchChrome({ width: w, height: h });
  try {
    await c.navigate(url);
    await sleep(3800);
    const info = await c.evaluate(`(async () => {
      const root = document.querySelector('.ds-t1-u3-wildfire');
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const seg = (t) => { const b = [...root.querySelectorAll('.dc-seg-btn')].find((x) => x.textContent === t); if (b) b.click(); };
      const btn = (t) => [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === t);
      const opt = (t) => [...root.querySelectorAll('.ds-seg-btn')].find((b) => b.textContent.startsWith(t)).click();
      const sw = (t) => [...root.querySelectorAll('.wf-toggle')].find((b) => b.textContent.startsWith(t)).click();
      const cv = root.querySelector('.wf-canvas');
      const key = (k) => cv.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
      const cell = (cc, rr) => {
        const b = cv.getBoundingClientRect();
        const z = Math.max(4, Math.floor(Math.min(b.width / 60, b.height / 40) * 4) / 4);
        const ox = Math.floor((b.width - z * 60) / 2);
        cv.dispatchEvent(new MouseEvent('click', { clientX: b.left + ox + (cc + 0.5) * z, clientY: b.top + (rr + 0.5) * z, bubbles: true }));
      };
      seg(${JSON.stringify(board === 'on' ? '전자칠판' : '태블릿')});
      seg(${JSON.stringify(theme === 'dark' ? '어둡게' : '밝게')});
      await wait(600);
      ${SCENES[scene]}
      await wait(700);
      ${process.env.SCROLL ? `root.querySelector(${JSON.stringify(process.env.SCROLL)}).scrollIntoView({ block: 'start' }); await wait(300);` : ''}
      const over = [...root.querySelectorAll('*')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible' && !e.closest('.wf-recbox') && e.clientWidth > 0)
        .map((e) => e.className.baseVal ?? e.className).slice(0, 6);
      const panel = root.querySelector('.ds-panel');
      const mainB = root.querySelector('.wf-main').getBoundingClientRect();
      const cvB = cv.getBoundingClientRect();
      return { bk: root.style.getPropertyValue('--bk'), over, panelScroll: panel.scrollHeight - panel.clientHeight, mainBottom: Math.round(mainB.bottom), vh: innerHeight, canvas: [Math.round(cvB.width), Math.round(cvB.height)], map: (() => { const z = Math.max(4, Math.floor(Math.min(cvB.width / 60, cvB.height / 40) * 4) / 4); return [z * 60, z * 40, Math.round(z * 60 / root.querySelector('.ds-stage').clientWidth * 100) + '%']; })(), status: root.querySelector('.wf-status').textContent };
    })()`);
    const f = `${OUT}/${scene}${process.env.SCROLL ? '-scroll' : ''}-${w}x${h}-${theme}-${board}.png`;
    writeFileSync(f, await c.screenshot());
    console.log(f, JSON.stringify(info), c.errors.length ? c.errors.slice(0, 5) : 'errors 0');
  } finally { await c.close(); }
}

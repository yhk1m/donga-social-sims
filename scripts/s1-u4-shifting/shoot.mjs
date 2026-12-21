// 미리보기(embed/preview/s1-u4-shifting.html) 캡처. 헤드리스 Chrome 하나(--disable-gpu, 새 user-data-dir)를 띄워 찍고 닫는다.
// 사용: node scripts/s1-u4-shifting/shoot.mjs <장면> [W x H : theme : board ...]
//   장면: first(처음), years(보통 인구 12년 + 태울 칸 고름), many(많음 인구 28년), plant(보통 8년 뒤 플랜테이션 + 6년), table(표 보기)
//   캡처는 C:/Users/Public/sims-work/s1-u4-shifting/shots/ 에 (한글 경로에 쓰지 않는다)
import { launchChrome, sleep } from '../atlas/cdp.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = 'C:/Users/Public/sims-work/s1-u4-shifting/shots';
mkdirSync(OUT, { recursive: true });
const [scene = 'first', ...modes] = process.argv.slice(2);
const url = 'file:///' + encodeURI(join(APP, 'embed', 'preview', 's1-u4-shifting.html').replaceAll('\\', '/'));

const SCENES = {
  first: '',
  years: `pop('보통'); for (let k = 0; k < 12; k++) { btn('알맞게 고르기').click(); btn('다음 해로').click(); } btn('알맞게 고르기').click();`,
  many: `pop('많음'); for (let k = 0; k < 28; k++) { btn('알맞게 고르기').click(); btn('다음 해로').click(); }`,
  plant: `pop('보통'); for (let k = 0; k < 8; k++) { btn('알맞게 고르기').click(); btn('다음 해로').click(); } btn('플랜테이션으로 바꾸기').click(); for (let k = 0; k < 6; k++) { btn('알맞게 고르기').click(); btn('다음 해로').click(); }`,
  table: `pop('많음'); for (let k = 0; k < 26; k++) { btn('알맞게 고르기').click(); btn('다음 해로').click(); } [...root.querySelectorAll('.ds-seg-btn')].find((b) => b.textContent === '표').click();`,
};

for (const m of modes.length ? modes : ['1280x720:light:off']) {
  const [wh, theme, board] = m.split(':');
  const [w, h] = wh.split('x').map(Number);
  const c = await launchChrome({ width: w, height: h });
  try {
    await c.navigate(url);
    await sleep(3800);
    const info = await c.evaluate(`(async () => {
      const root = document.querySelector('.ds-s1-u4-shifting');
      const seg = (t) => { const b = [...root.querySelectorAll('.dc-seg-btn')].find((x) => x.textContent === t); if (b) b.click(); };
      const btn = (t) => [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === t);
      const pop = (t) => [...root.querySelectorAll('.ds-seg-btn')].find((b) => b.textContent.startsWith(t)).click();
      seg(${JSON.stringify(board === 'on' ? '전자칠판' : '태블릿')});
      seg(${JSON.stringify(theme === 'dark' ? '어둡게' : '밝게')});
      await new Promise((r) => setTimeout(r, 600));
      ${SCENES[scene]}
      await new Promise((r) => setTimeout(r, 900));
      ${process.env.SCROLL ? `root.querySelector(${JSON.stringify(process.env.SCROLL)}).scrollIntoView({ block: 'start' }); await new Promise((r) => setTimeout(r, 300));` : ''}
      // 넘침 점검: 가로로 넘치는 요소, 패널이 스크롤되는지
      const over = [...root.querySelectorAll('*')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible' && !e.closest('.sc-tablebox') && e.clientWidth > 0)
        .map((e) => e.className.baseVal ?? e.className).slice(0, 6);
      const panel = root.querySelector('.ds-panel');
      const next = root.querySelector('.sc-next').getBoundingClientRect();
      return { bk: root.style.getPropertyValue('--bk'), over, panelScroll: panel.scrollHeight - panel.clientHeight, nextBottom: Math.round(next.bottom), vh: innerHeight };
    })()`);
    const f = `${OUT}/${scene}${process.env.SCROLL ? "-scroll" : ""}-${w}x${h}-${theme}-${board}.png`;
    writeFileSync(f, await c.screenshot());
    console.log(f, JSON.stringify(info), c.errors.length ? c.errors.slice(0, 5) : 'errors 0');
  } finally { await c.close(); }
}

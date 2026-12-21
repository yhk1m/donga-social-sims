// 키보드로 불씨 고르기, 밭 아닌 칸 거절, 멈춤과 이어 보기, 번지는 중 설정 잠금, 끝난 뒤 설정 바꾸면 되돌아가기, 기록 5줄 제한, 화면 설정 바꾸기를 눌러 보고 콘솔 오류를 센다
import { launchChrome, sleep } from '../atlas/cdp.mjs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const url = 'file:///' + encodeURI(join(APP, 'embed', 'preview', 't1-u3-wildfire.html').replaceAll('\\', '/'));
const c = await launchChrome({ width: 1280, height: 720 });
try {
  await c.navigate(url);
  await sleep(3500);
  const r = await c.evaluate(`(async () => {
    const root = document.querySelector('.ds-t1-u3-wildfire');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const btn = (t) => [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === t);
    const opt = (t) => [...root.querySelectorAll('.ds-seg-btn')].find((b) => b.textContent.startsWith(t));
    const out = {};
    const cv = root.querySelector('.wf-canvas');
    const live = root.querySelector('[aria-live="polite"].dc-sr-only');
    cv.focus();
    const key = (k) => cv.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    out.mainDisabledBefore = root.querySelector('.wf-main').disabled;
    for (let k = 0; k < 20; k++) key('ArrowLeft');   // 숲으로
    key('Enter');
    out.rejectForest = live.textContent;
    for (let k = 0; k < 20; k++) key('ArrowRight');  // 밭으로
    key('Enter');
    out.picked = root.querySelector('.wf-spot').textContent;
    out.mainDisabledAfter = root.querySelector('.wf-main').disabled;
    opt('매우 마름').click(); opt('약함').click();
    btn('불씨 놓기').click();
    await wait(800);
    out.windLocked = opt('강함').disabled;
    btn('잠깐 멈추기').click();
    const t1 = root.querySelector('.wf-read-v').textContent; await wait(600);
    out.pausedSame = t1 === root.querySelector('.wf-read-v').textContent;
    btn('이어서 보기').click(); await wait(400);
    btn('끝까지 보기').click(); await wait(200);
    out.end = root.querySelector('.wf-status').textContent;
    opt('강함').click();
    out.backToPick = root.querySelector('.wf-main').textContent;
    for (let k = 0; k < 6; k++) { btn('불씨 놓기').click(); await wait(50); btn('끝까지 보기').click(); await wait(50); btn('같은 조건으로 다시').click(); }
    out.recRows = root.querySelectorAll('.wf-table tbody tr').length;
    out.recTab = [...root.querySelectorAll('.ds-seg-btn')].find((b) => b.textContent.startsWith('실행 기록')).textContent;
    // 같은 조건이면 같은 결과: 마지막 줄들의 탄 넓이가 같다
    out.sameResult = new Set([...root.querySelectorAll('.wf-table tbody tr')].map((tr) => tr.children[7].textContent)).size === 1;
    for (const t of ['전자칠판', '어둡게', '태블릿', '밝게']) { [...root.querySelectorAll('.dc-seg-btn')].find((b) => b.textContent === t).click(); await wait(200); }
    btn('처음부터 다시 (기록도 지워요)').click();
    out.reset = [root.querySelector('.wf-spot').textContent, root.querySelectorAll('.wf-table tbody tr').length];
    return out;
  })()`);
  console.log(JSON.stringify(r, null, 1), c.errors.length ? c.errors : 'errors 0');
} finally { await c.close(); }

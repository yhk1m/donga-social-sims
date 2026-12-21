// 키보드 고르기, 자동으로 해 넘기기, 인구 바꾸기, 설정 바꾸기를 실제로 눌러 보고 콘솔 오류를 센다
import { launchChrome, sleep } from '../atlas/cdp.mjs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const url = 'file:///' + encodeURI(join(APP, 'embed', 'preview', 's1-u4-shifting.html').replaceAll('\\', '/'));
const c = await launchChrome({ width: 1280, height: 720 });
try {
  await c.navigate(url);
  await sleep(3500);
  const r = await c.evaluate(`(async () => {
    const root = document.querySelector('.ds-s1-u4-shifting');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const out = {};
    const map = root.querySelector('.sc-map');
    map.focus();
    const key = (k) => map.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    key('ArrowRight'); key('ArrowDown'); key('Enter');
    out.pickAfterEnter = root.querySelectorAll('.sc-pick').length;
    out.live = root.querySelector('[aria-live]').textContent;
    key(' ');
    out.pickAfterSpace = root.querySelectorAll('.sc-pick').length;
    const sw = root.querySelector('.sc-toggle');
    sw.click();
    await wait(2300);
    out.autoChecked = sw.getAttribute('aria-checked');
    sw.click();
    out.yearAfterAuto = root.querySelector('.sc-year').textContent;
    for (const t of ['전자칠판', '어둡게', '태블릿', '밝게']) { [...root.querySelectorAll('.dc-seg-btn')].find((b) => b.textContent === t).click(); await wait(200); }
    [...root.querySelectorAll('.ds-seg-btn')].find((b) => b.textContent.startsWith('많음')).click();
    out.need = root.querySelector('.sc-num').textContent;
    [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === '처음부터 다시').click();
    out.reset = root.querySelector('.sc-year').textContent;
    return out;
  })()`);
  console.log(JSON.stringify(r, null, 1), c.errors.length ? c.errors : 'errors 0');
} finally { await c.close(); }

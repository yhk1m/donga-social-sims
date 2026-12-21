// © 2026 김용현
// KOSIS 통계표 화면을 헤드리스 Chrome 으로 열어 글자를 읽는다(curl 은 KOSIS 가 막는다). 자료 확인용.
//   node scripts/t1-u5-metro/kosis-probe.mjs <url> [기다릴 ms] [js 식]
import { launchChrome, sleep } from '../atlas/cdp.mjs';
const [url, wait = '9000', expr] = process.argv.slice(2);
const c = await launchChrome({ width: 1600, height: 1000 });
try {
  await c.navigate(url);
  await sleep(Number(wait));
  const out = await c.evaluate(expr || `(()=>{const t=[document.title];const f=[...document.querySelectorAll('iframe')].map(i=>{try{return i.contentDocument.body.innerText}catch(e){return 'X'}});return t.concat([document.body.innerText.slice(0,6000)],f.map(x=>x.slice(0,20000))).join('\\n=====\\n')})()`);
  console.log(typeof out === 'string' ? out : JSON.stringify(out));
} finally { await c.close(); }

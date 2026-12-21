// © 2026 김용현
// KOSIS 통계표(start.jsp)를 헤드리스 Chrome 으로 열고, 통계표 칸(statHtmlContent.do)이 뜨면 js 식 파일을 그 칸 안에서 돌린다.
// curl 로는 KOSIS 가 500 을 돌려줘서 이렇게 읽는다. 자료 확인용(결과는 표준 출력).
//   node scripts/t1-u5-metro/kosis-table.mjs <tblId> <js 식 파일> [list_id=A111] [orgId=101] [지역 코드 정규식] [항목] [최대 단계] [덧붙일 식]
import { readFileSync } from 'node:fs';
import { launchChrome, sleep } from '../atlas/cdp.mjs';
const [tbl, exprFile, list = "A111", org = "101", prefix = '^(00|11|23|31)', item = 'T01', maxLvl = '2', extra = ''] = process.argv.slice(2);
const c = await launchChrome({ width: 1800, height: 1100 });
try {
  let ok = false;
  // KOSIS 는 가끔 첫 연결이 끊긴다(chrome-error) → 세 번까지 다시 연다
  for (let tryNo = 0; tryNo < 3 && !ok; tryNo++) {
    await c.navigate(`https://kosis.kr/start.jsp?orgId=${org}&tblId=${tbl}&vw_cd=MT_ZTITLE&list_id=${list}&scrId=&seqNo=&lang_mode=ko&obj_var_id=&itm_id=&conn_path=MT_ZTITLE&path=`);
    for (let k = 0; k < 40 && !ok; k++) {
      await sleep(1000);
      ok = await c.evaluate(`(()=>{try{const f=window.frames[1].frames[0];return f.location.href.includes('statHtmlContent')&&f.document.readyState==='complete'&&f.document.body.innerText.length>300}catch(e){return false}})()`);
      if (!ok && k > 8 && await c.evaluate('location.href.startsWith("chrome-error")')) break;
    }
  }
  if (!ok) throw new Error('통계표 칸이 뜨지 않음');
  await sleep(3000);
  const body = readFileSync(exprFile, 'utf8').replaceAll('__PREFIX__', prefix.replaceAll('\\', '\\\\')).replaceAll('__ITEM__', item).replaceAll('__MAXLVL__', maxLvl).replaceAll('__EXTRA__', extra);
  const out = await c.evaluate(`(async()=>{const W=window.frames[1].frames[0];const D=W.document;${body}})()`);
  console.log(typeof out === 'string' ? out : JSON.stringify(out));
} finally { await c.close(); }

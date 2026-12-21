// © 2026 김용현
// kosis-table.mjs 로 통계표 칸 안에서 돌리는 식 본문(W: 통계표 칸 window, D: 그 document).
// 분류 코드 앞자리(PREFIX)에 맞는 지역, 모든 시점, 항목 ITEM 하나를 골라 CSV 로 내려받아 글자로 돌려준다.
// __PREFIX__, __ITEM__, __MAXLVL__ 은 kosis-table.mjs 가 바꿔 넣는다.
const f = D.forms.ParamInfo;
const enc = () => new W.URLSearchParams(new W.FormData(f));
const t = await (await W.fetch('/statHtml/treeInfo.do', { method: 'POST', body: enc() })).text();
const cls = [...t.matchAll(/obj\.lvlInfo = "(\d)";\s*obj\.value = "([^"]*)"\+"@"\+"(\d+)";\s*obj\.text\s*= "([^"]*)"/g)].map((m) => ({ l: +m[1], c: m[2], t: m[4] }));
const ps = t.match(/var popSource = (\[\{"prdDe".*?\]);/);
const periods = ps ? JSON.parse(ps[1]).map((p) => p.prdDe) : [];
const se = (f.elements.periodStr.value || 'Y').split(',')[0];
const re = new RegExp('__PREFIX__');
const pick = cls.filter((c) => re.test(c.c) && c.l <= __MAXLVL__);
const fl = [{ targetId: 'PRD', targetValue: '', prdValue: se + ',' + periods.join(',') + ',@' }, { targetId: 'ITM_ID', targetValue: '__ITEM__', prdValue: '' }];
for (const c of pick) fl.push({ targetId: 'OV_L1_ID', targetValue: c.c, prdValue: '' });
__EXTRA__
f.elements.fieldList.value = JSON.stringify(fl);
f.elements.view.value = 'csv'; f.elements.viewKind.value = '2'; f.elements.viewSubKind.value = '2_3';
f.elements.reqCellCnt.value = String(pick.length * periods.length);
const r = await (await W.fetch('/statHtml/downGrid.do', { method: 'POST', body: enc() })).json();
f.elements.file.value = r.file;
const buf = await (await W.fetch('/statHtml/downNormal.do', { method: 'POST', body: enc() })).arrayBuffer();
const u8 = new Uint8Array(buf); let bin = ''; for (let i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
const b64 = W.btoa(bin);   // 글자 판(UTF-8/EUC-KR)은 Node 에서 가린다
return JSON.stringify({ periods, n: pick.length, names: pick.map((c) => c.l + ':' + c.c + ':' + c.t), b64 });

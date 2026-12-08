// 동아 디자인 v2 토큰을 이 저장소 규칙(EMBED_RULES.md)에 맞게 옮긴다.
//   node scripts/gen-donga2.mjs [스킬 폴더]
// 스킬의 assets/tokens.css 와 assets/logo/logo-open.snippet.html 의 <style> 을 읽어
//   - .dc-content 를 .ds-sim 으로 (빌드 때 .ds-<자료id>)
//   - @font-face 는 뺀다(글꼴 파일을 싣지 않는다. 시스템 글꼴로 대신)
//   - * 선택자, 태그 선택자처럼 규칙에 걸리는 선택자는 뺀다
// 결과는 src/shared/donga2.css. 손으로 고치지 말고 스킬을 고친 뒤 다시 만든다.
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const skill = process.argv[2] || join(homedir(), '.claude', 'skills', 'donga-design');
const tokens = readFileSync(join(skill, 'assets', 'tokens.css'), 'utf8');
const snippet = readFileSync(join(skill, 'assets', 'logo', 'logo-open.snippet.html'), 'utf8');
const logoCss = (snippet.match(/<style>([\s\S]*?)<\/style>/) || [, ''])[1];

function badSelector(sel) {
  if (!/^\.ds-sim(?![\w-])/.test(sel)) return true;
  if (/\*/.test(sel.replace(/\[[^\]]*\]/g, ''))) return true;
  const bare = sel.replace(/\[[^\]]*\]/g, '').replace(/\((?:[^()]|\([^()]*\))*\)/g, (m) => m.replace(/[a-z]/gi, ''));
  return bare.split(/[\s>+~]+/).filter(Boolean).some((p) => /^[a-zA-Z]/.test(p));
}

/** 블록 단위로 내려가며 규칙에 걸리는 선택자를 지운다. 주석은 지운다 */
function filterCss(src) {
  src = src.replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0;
  const out = [];
  const walk = (depth, inKeyframes) => {
    const pad = '  '.repeat(depth);
    const buf = [];
    while (i < src.length) {
      const open = src.indexOf('{', i);
      const close = src.indexOf('}', i);
      if (close !== -1 && (open === -1 || close < open)) { i = close + 1; return buf; }
      if (open === -1) { i = src.length; return buf; }
      const prelude = src.slice(i, open).trim().replace(/\s+/g, ' ');
      i = open + 1;
      if (prelude.startsWith('@font-face')) { i = src.indexOf('}', i) + 1; continue; }
      if (prelude.startsWith('@')) {
        const kf = /keyframes/.test(prelude);
        const inner = walk(depth + 1, kf);
        if (inner.length) buf.push(`${pad}${prelude} {\n${inner.join('\n')}\n${pad}}`);
        continue;
      }
      const end = src.indexOf('}', i);
      const body = src.slice(i, end).trim().replace(/\s*\n\s*/g, ' ');
      i = end + 1;
      if (inKeyframes) { buf.push(`${pad}${prelude} { ${body} }`); continue; }
      const sels = prelude.split(',').map((s) => s.trim()).filter((s) => s && !badSelector(s));
      if (sels.length && body) buf.push(`${pad}${sels.join(', ')} { ${body} }`);
    }
    return buf;
  };
  out.push(...walk(0, false));
  return out.join('\n');
}

const head = `/* © 2026 김용현 */
/* 동아 디자인 v2 토큰 (donga-design 스킬 assets/tokens.css + 열림 로고 조각의 <style>).
   scripts/gen-donga2.mjs 가 만든 파일이다. 손으로 고치지 말고 스킬을 고친 뒤 다시 만든다.
   이 저장소 규칙에 맞게 .dc-content 는 .ds-sim 으로, @font-face 와 * , 태그 선택자는 뺐다. */
`;
const css = (tokens + '\n' + logoCss).replace(/\.dc-content(?![\w-])/g, '.ds-sim');
writeFileSync(new URL('../src/shared/donga2.css', import.meta.url), head + filterCss(css) + '\n');
console.log('src/shared/donga2.css 만듦');

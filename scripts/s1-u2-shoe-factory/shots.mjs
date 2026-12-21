// 확인용 화면 캡처: npm run embed -- s1-u2-shoe-factory 뒤에
//   node scripts/s1-u2-shoe-factory/shots.mjs [출력 폴더]
// 미리보기(embed/preview)를 ASCII 경로로 복사해 열고(한글 경로 회피), 크기와 밝기, 칠판 모드, 진행 단계별로 찍는다.
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../atlas/cdp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = process.argv[2] || 'C:/Users/Public/sims-work/s1-u2-shoe-factory/shots';
mkdirSync(out, { recursive: true });
const page = join(out, '..', 'preview.html');
copyFileSync(join(ROOT, 'embed', 'preview', 's1-u2-shoe-factory.html'), page);
const url = `file:///${page.replaceAll('\\', '/')}`;

const R = `document.querySelector('.ds-s1-u2-shoe-factory')`;
const setup = (theme, board) => `(() => { const r = ${R};
  r.setAttribute('data-theme', '${theme}'); r.setAttribute('data-board', '${board}');
  [...r.querySelectorAll('.dc-seg-btn')].find((b) => b.textContent === '${board === 'on' ? '전자칠판' : '태블릿'}').click();
  return true; })()`;
// 나라 고르고 10년 운영하기 (패널의 선택 단추로)
const play = (names) => `(() => { const r = ${R};
  for (const n of ${JSON.stringify(names)}) {
    [...r.querySelectorAll('.sf-opt')].find((b) => b.querySelector('.sf-opt-name').firstChild.textContent === n).click();
    r.querySelector('.sf-run').click();
  }
  return r.querySelector('.sf-hud-decade').textContent; })()`;
const pickOnly = (n) => `(() => { const r = ${R}; [...r.querySelectorAll('.sf-opt')].find((b) => b.querySelector('.sf-opt-name').firstChild.textContent === '${n}').click(); return true; })()`;
const compare = `(() => { const r = ${R}; r.querySelector('.sf-run').click(); return r.querySelector('.sf-cmp').textContent.slice(0, 80); })()`;
// 넘침 검사: 무대와 패널 밖으로 나간 이름표, 가로 스크롤
const overflow = `(() => { const r = ${R}; const m = r.querySelector('.sf-map').getBoundingClientRect();
  const bad = [...r.querySelectorAll('.sf-chip')].filter((c) => { const b = c.getBoundingClientRect(); return b.left < m.left - 1 || b.right > m.right + 1 || b.top < m.top - 1 || b.bottom > m.bottom + 1; }).map((c) => c.textContent.slice(0, 6));
  const chips = [...r.querySelectorAll('.sf-chip')].map((c) => c.getBoundingClientRect());
  let overlap = 0; for (let i = 0; i < chips.length; i++) for (let j = i + 1; j < chips.length; j++) { const a = chips[i], b = chips[j]; if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) overlap++; }
  const res = r.querySelector('.sf-result').getBoundingClientRect(); const st = r.querySelector('.ds-stage').getBoundingClientRect();
  return { chipsOut: bad, overlap, resultCut: res.bottom > st.bottom + 1, scrollX: document.documentElement.scrollWidth > innerWidth }; })()`;

const scenes = [
  { name: 'light-1280', w: 1280, h: 720, theme: 'light', board: 'off' },
  { name: 'dark-1280', w: 1280, h: 720, theme: 'dark', board: 'off' },
  { name: 'board-1920', w: 1920, h: 1080, theme: 'light', board: 'on' },
  { name: 'board-dark-1920', w: 1920, h: 1080, theme: 'dark', board: 'on' },
  { name: 'tablet-1180', w: 1180, h: 820, theme: 'light', board: 'off' },
  { name: 'small-1024', w: 1024, h: 576, theme: 'light', board: 'off' },
  // 교과서와 다른 길로 끝까지 간 뒤 견주기
  { name: 'alt-1280', w: 1280, h: 720, theme: 'light', board: 'off', path: ['유럽', '일본', '일본', '중국', '중국', '중국'] },
];
const errors = [];
const only = process.argv[3] ? process.argv[3].split(',') : null;
for (const sc of scenes.filter((x) => !only || only.includes(x.name))) {
  const c = await launchChrome({ width: sc.w, height: sc.h });
  try {
    await c.navigate(url);
    await sleep(3600); // 열림 화면이 끝날 때까지
    await c.evaluate(setup(sc.theme, sc.board));
    await sleep(400);
    await c.evaluate(pickOnly('일본'));
    await sleep(300);
    writeFileSync(join(out, `${sc.name}-1-first.png`), await c.screenshot());
    console.log(sc.name, 'first', JSON.stringify(await c.evaluate(overflow)));
    const P = sc.path || ['일본', '타이완', '한국', '중국', '중국', '베트남'];
    await c.evaluate(play(P.slice(0, 3)));
    await c.evaluate(pickOnly(P[3]));
    await sleep(500);
    writeFileSync(join(out, `${sc.name}-2-middle.png`), await c.screenshot());
    console.log(sc.name, 'middle', JSON.stringify(await c.evaluate(overflow)));
    await c.evaluate(play(P.slice(3)));
    await sleep(400);
    writeFileSync(join(out, `${sc.name}-3-end.png`), await c.screenshot());
    console.log(sc.name, 'compare:', await c.evaluate(compare));
    await sleep(500);
    writeFileSync(join(out, `${sc.name}-4-compare.png`), await c.screenshot());
    console.log(sc.name, 'compare', JSON.stringify(await c.evaluate(overflow)));
    // 견주기 화면의 길 고르기: 교과서만, 내 길만
    for (const [label, file] of [['교과서만', '5-tb-only'], ['내 길만', '6-me-only']]) {
      const st = await c.evaluate(`(() => { const r = ${R}; [...r.querySelectorAll('.sf-viewseg .ds-seg-btn')].find((b) => b.textContent === '${label}').click();
        return { me: getComputedStyle(r.querySelector('.sf-me')).display, tb: getComputedStyle(r.querySelector('.sf-tb')).display }; })()`);
      await sleep(300);
      writeFileSync(join(out, `${sc.name}-${file}.png`), await c.screenshot());
      console.log(sc.name, label, JSON.stringify(st));
    }
    if (c.errors.length) errors.push(`${sc.name}: ${c.errors.join(' | ')}`);
  } finally { await c.close(); }
}
console.log('콘솔 오류:', errors.length ? errors : 0);

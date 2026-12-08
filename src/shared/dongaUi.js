// © 2026 김용현
// (예전 이름 유지) 화면 밝기와 칠판 모드 알림.
// v2 수업 화면 틀에서는 밝기와 칠판 모드를 상단바 설정판(shell.js)이 맡는다. 이 함수는 사이드바에 블록을 만들지 않고,
// 설정이 바뀔 때 자료가 다시 그리도록 알려 주기만 한다.
//   addViewBlock(panel, root, { onBoard: (k) => redraw(), onTheme: (v) => ... });
export { boardK } from './shell.js';
import { boardK } from './shell.js';

export function addViewBlock(panel, root, { onBoard, onTheme } = {}) {
  let lastK = boardK(root);
  let lastTheme = root.getAttribute('data-theme');
  root.addEventListener('dc:layout', () => {
    const k = boardK(root);
    const th = root.getAttribute('data-theme');
    if (k !== lastK) { lastK = k; if (onBoard) onBoard(k); }
    if (th !== lastTheme) { lastTheme = th; if (onTheme) onTheme(th); }
  });
  // 처음부터 칠판 모드로 열렸으면 한 번 알린다
  if (lastK !== 1 && onBoard) requestAnimationFrame(() => onBoard(boardK(root)));
  return { block: null };
}

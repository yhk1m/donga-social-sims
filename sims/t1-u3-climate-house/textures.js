// © 2026 김용현
// 그림 파일 없이 캔버스로 그리는 재질 무늬 (교과서 54쪽 사진 다섯 집의 겉모습을 닮게)
// 규칙: data: URL 을 만들지 않는다(CanvasTexture 는 캔버스를 그대로 쓴다). 난수는 씨앗 고정.
import * as THREE from 'three';
import { h } from '../../src/shared/dom.js';

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
function tex(size, draw, repeat = true) {
  const c = h('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
const rgb = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`;

/** 통나무 벽 옆면(가로 결) */
export const logTex = () => tex(128, (c, S) => {
  const R = rng(3);
  c.fillStyle = '#7a4f2c'; c.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 2) {
    const v = 0.85 + 0.3 * R();
    c.fillStyle = rgb(122 * v, 80 * v, 44 * v); c.fillRect(0, y, S, 2);
  }
  c.strokeStyle = 'rgba(40,22,10,0.35)'; c.lineWidth = 1;
  for (let i = 0; i < 14; i++) { const y = R() * S; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(S * 0.3, y + 3, S * 0.6, y - 3, S, y); c.stroke(); }
});
/** 통나무 끝(나이테) */
export const logEndTex = () => tex(64, (c, S) => {
  c.fillStyle = '#b98a57'; c.fillRect(0, 0, S, S);
  c.strokeStyle = 'rgba(90,55,25,0.55)';
  for (let r = 4; r < S / 2; r += 4) { c.beginPath(); c.arc(S / 2, S / 2, r, 0, Math.PI * 2); c.stroke(); }
}, false);
/** 낡은 나무 판자(세로 결, 열대 고상 가옥 사진) */
export const plankTex = () => tex(128, (c, S) => {
  const R = rng(11);
  for (let x = 0; x < S; x += 16) {
    const v = 0.8 + 0.35 * R();
    c.fillStyle = rgb(128 * v, 112 * v, 92 * v); c.fillRect(x, 0, 16, S);
    c.fillStyle = 'rgba(40,32,24,0.5)'; c.fillRect(x, 0, 1.5, S);
    for (let k = 0; k < 6; k++) { c.fillStyle = 'rgba(60,48,36,0.18)'; c.fillRect(x + 2 + R() * 12, 0, 1, S); }
  }
});
/** 골함석 지붕 */
export const metalTex = () => tex(64, (c, S) => {
  for (let x = 0; x < S; x++) {
    const v = 138 + 40 * Math.sin((x / S) * Math.PI * 2 * 6);
    c.fillStyle = rgb(v, v + 3, v + 6); c.fillRect(x, 0, 1, S);
  }
  c.fillStyle = 'rgba(120,80,50,0.18)';
  const R = rng(5);
  for (let i = 0; i < 10; i++) c.fillRect(R() * S, R() * S, 6, 14);
});
/** 나무 너와(통나무집 지붕) */
export const shingleTex = () => tex(128, (c, S) => {
  const R = rng(17);
  c.fillStyle = '#7d4a33'; c.fillRect(0, 0, S, S);
  for (let y = 0, row = 0; y < S; y += 16, row++) {
    for (let x = (row % 2) * -10; x < S; x += 20) {
      const v = 0.8 + 0.35 * R();
      c.fillStyle = rgb(146 * v, 88 * v, 62 * v); c.fillRect(x + 1, y + 1, 18, 15);
    }
    c.fillStyle = 'rgba(40,20,12,0.45)'; c.fillRect(0, y + 14, S, 2);
  }
});
/** 기와(한옥 지붕): 비탈을 따라 내려가는 골 */
export const tileTex = () => tex(128, (c, S) => {
  for (let x = 0; x < S; x++) {
    const v = 72 + 34 * Math.pow(Math.abs(Math.sin((x / S) * Math.PI * 8)), 0.6);
    c.fillStyle = rgb(v, v + 2, v + 6); c.fillRect(x, 0, 1, S);
  }
  c.fillStyle = 'rgba(20,22,26,0.35)';
  for (let y = 0; y < S; y += 16) c.fillRect(0, y, S, 2);
});
/** 흰 회벽(한옥 벽) */
export const plasterTex = () => tex(64, (c, S) => {
  const R = rng(23);
  c.fillStyle = '#ece4d2'; c.fillRect(0, 0, S, S);
  for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(150,130,100,${0.05 + R() * 0.06})`; c.fillRect(R() * S, R() * S, 2, 2); }
});
/** 창호(나무 살과 한지) */
export const latticeTex = () => tex(64, (c, S) => {
  c.fillStyle = '#efe6cf'; c.fillRect(0, 0, S, S);
  c.fillStyle = '#7b5a3c';
  for (let i = 0; i <= S; i += 8) { c.fillRect(i - 1, 0, 2, S); c.fillRect(0, i - 1, S, 2); }
  c.fillRect(0, 0, S, 4); c.fillRect(0, S - 4, S, 4); c.fillRect(0, 0, 4, S); c.fillRect(S - 4, 0, 4, S);
}, false);
/** 흙과 돌(사막 흙집 사진의 붉은 흙벽) */
export const mudTex = () => tex(128, (c, S) => {
  const R = rng(31);
  c.fillStyle = '#b06a48'; c.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 10) {
    for (let x = -R() * 20; x < S; x += 14 + R() * 12) {
      const v = 0.82 + 0.3 * R();
      c.fillStyle = rgb(178 * v, 108 * v, 76 * v);
      c.fillRect(x + 1, y + 1, 12 + R() * 8, 8);
    }
  }
  for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(90,50,30,${0.06 + R() * 0.08})`; c.fillRect(R() * S, R() * S, 2, 2); }
});
/** 짐승 가죽 덮개(춤) */
export const hideTex = () => tex(128, (c, S) => {
  const R = rng(41);
  c.fillStyle = '#e4ddcf'; c.fillRect(0, 0, S, S);
  for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(140,120,96,${0.04 + R() * 0.07})`; c.fillRect(R() * S, R() * S, 3, 2); }
  c.strokeStyle = 'rgba(120,100,80,0.45)'; c.lineWidth = 1.5;
  for (let x = 0; x < S; x += 32) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 6, S); c.stroke(); }
  for (let y = 0; y < S; y += 42) { c.beginPath(); c.moveTo(0, y); c.lineTo(S, y + 4); c.stroke(); }
});
/** 돌(굴뚝, 기단, 주춧돌) */
export const stoneTex = () => tex(128, (c, S) => {
  const R = rng(7);
  c.fillStyle = '#6f6a63'; c.fillRect(0, 0, S, S);
  for (let y = 0; y < S;) {
    const rh = 12 + R() * 10;
    for (let x = -R() * 16; x < S;) {
      const rw = 16 + R() * 20, g = 105 + R() * 60;
      c.fillStyle = rgb(g + 4, g, g - 6);
      c.beginPath(); c.roundRect(x + 1.5, y + 1.5, rw - 3, rh - 3, 4); c.fill();
      x += rw;
    }
    y += rh;
  }
});
/** 마루 널 */
export const maruTex = () => tex(64, (c, S) => {
  const R = rng(51);
  for (let x = 0; x < S; x += 8) {
    const v = 0.85 + 0.3 * R();
    c.fillStyle = rgb(176 * v, 128 * v, 82 * v); c.fillRect(x, 0, 8, S);
    c.fillStyle = 'rgba(70,45,25,0.5)'; c.fillRect(x, 0, 1, S);
  }
});
/** 아직 고르지 않은 벽(회색 밑그림) */
export const plainTex = () => tex(32, (c, S) => {
  c.fillStyle = '#d9dbde'; c.fillRect(0, 0, S, S);
  c.strokeStyle = 'rgba(120,125,135,0.35)'; c.setLineDash([3, 3]);
  c.strokeRect(0.5, 0.5, S - 1, S - 1);
});

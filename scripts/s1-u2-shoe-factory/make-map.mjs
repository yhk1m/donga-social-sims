// 신발 공장 자료의 지도 자료 만들기: world-atlas(Natural Earth 1:50m) 나라 경계에서 동아시아와 동남아시아만 잘라
// sims/s1-u2-shoe-factory/asia-50m.json 으로 쓴다(전체 파일을 조각에 싣지 않으려고).
//   node scripts/s1-u2-shoe-factory/make-map.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { feature } from 'topojson-client';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const topo = JSON.parse(readFileSync(join(ROOT, 'node_modules', 'world-atlas', 'countries-50m.json'), 'utf8'));
const BOX = { lon0: 88, lon1: 156, lat0: -2, lat1: 52 };   // 그리는 범위보다 조금 넓게
// 우리가 이름을 붙일 나라(Natural Earth 이름 → 자료 id)
const IDS = { Japan: 'japan', Taiwan: 'taiwan', 'South Korea': 'korea', 'S. Korea': 'korea', Korea: 'korea', China: 'china', Vietnam: 'vietnam' };

const inBox = ([x, y]) => x >= BOX.lon0 && x <= BOX.lon1 && y >= BOX.lat0 && y <= BOX.lat1;
const round = (v) => Math.round(v * 20) / 20;   // 0.05도 단위

// 고리를 네모 범위로 자른다(Sutherland-Hodgman). 경위도를 평면처럼 다뤄도 이 범위(날짜 변경선 없음)에서는 괜찮다
function clipRing(ring) {
  const edges = [
    [(p) => p[0] >= BOX.lon0, (a, b) => cut(a, b, 0, BOX.lon0)],
    [(p) => p[0] <= BOX.lon1, (a, b) => cut(a, b, 0, BOX.lon1)],
    [(p) => p[1] >= BOX.lat0, (a, b) => cut(a, b, 1, BOX.lat0)],
    [(p) => p[1] <= BOX.lat1, (a, b) => cut(a, b, 1, BOX.lat1)],
  ];
  function cut(a, b, k, v) { const t = (v - a[k]) / (b[k] - a[k]); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  let pts = ring.slice(0, -1);
  for (const [inside, inter] of edges) {
    const res = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const ia = inside(a), ib = inside(b);
      if (ia) res.push(a);
      if (ia !== ib) res.push(inter(a, b));
    }
    pts = res;
    if (!pts.length) return [];
  }
  return [...pts, pts[0]];
}

const area = (ring) => ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

const out = [];
for (const f of feature(topo, topo.objects.countries).features) {
  const g = f.geometry;
  if (!g) continue;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  // 고리 가운데 점 하나라도 범위에 들면 그 다각형을 남긴다(잘라 내지 않음: 지도 쪽 clipExtent 가 자른다)
  const keep = polys.filter((poly) => poly[0].some(inBox));
  if (!keep.length) continue;
  const slim = keep.map((poly) => poly.map((ring0) => {
    const ring = clipRing(ring0);
    const r = [];
    for (const p of ring) {
      const q = [round(p[0]), round(p[1])];
      const last = r[r.length - 1];
      // 화면 1px 이 약 0.07도라 0.1도보다 가까운 점은 버린다(파일 크기 줄이기)
      if (!last || Math.hypot(last[0] - q[0], last[1] - q[1]) >= 0.1) r.push(q);
    }
    if (r.length) r.push(r[0]);
    return r;
  }).filter((ring) => ring.length >= 4 && Math.abs(area(ring)) >= 0.01)).filter((poly) => poly.length);
  if (!slim.length) continue;
  out.push({ id: IDS[f.properties.name] || null, name: f.properties.name, polys: slim });
}
const file = join(ROOT, 'sims', 's1-u2-shoe-factory', 'asia-50m.json');
writeFileSync(file, JSON.stringify(out));
console.log(out.map((o) => `${o.name}${o.id ? `(${o.id})` : ''}`).join(', '));
console.log(`${(readFileSync(file).length / 1024).toFixed(0)} KB →`, file);

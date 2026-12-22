// © 2026 김용현
// 서울 버전 자료 하나(sims/t1-u5-metro/data/seoulData.js, export default 객체) 만들기: 지도 경계(out/seoul.topo.json, out/nk_land.json) + 인구 표(out/pop.json)
// 좌표는 km 단위 평면(동쪽 x, 남쪽 z). 150km 안쪽이라 단순 등장방형 투영(기준 위도 37.55)으로 충분하다(거리 오차 1% 안쪽).
// 같은 투영 식을 sims/t1-u5-metro/seoulModel.js 의 project() 가 쓴다(이름표, 철도, 도로 위치).
// 사용: node build_map.mjs   (이 폴더에서, 먼저 sh geo.sh 와 python -I build_pop.py)
import { readFileSync, writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';

const LON0 = 127.0, LAT0 = 37.55, R = 6371.0088;
const K = Math.cos((LAT0 * Math.PI) / 180);
const proj = ([lon, lat]) => [R * ((lon - LON0) * Math.PI / 180) * K, -R * ((lat - LAT0) * Math.PI / 180)];
const r1 = (v) => Math.round(v * 10) / 10;

const topo = JSON.parse(readFileSync('out/seoul.topo.json', 'utf8'));
const pop = JSON.parse(readFileSync('out/pop.json', 'utf8'));
const nk = JSON.parse(readFileSync('out/nk_land.json', 'utf8'));

function ringArea(r) { let a = 0; for (let i = 0; i < r.length; i++) { const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % r.length]; a += x1 * y2 - x2 * y1; } return a / 2; }
// 링을 투영하고 겹친 점, 닫는 점을 뺀 뒤 [x,z,x,z...] 로
function ring(coords) {
  const out = [];
  for (const c of coords) {
    const [x, z] = proj(c).map(r1);
    const n = out.length;
    if (n >= 2 && out[n - 2] === x && out[n - 1] === z) continue;
    out.push(x, z);
  }
  if (out.length >= 4 && out[0] === out.at(-2) && out[1] === out.at(-1)) out.splice(-2, 2);
  return out;
}
const pairs = (f) => { const p = []; for (let i = 0; i < f.length; i += 2) p.push([f[i], f[i + 1]]); return p; };
function polys(geom) {
  const ps = geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : [];
  return ps.map((p) => p.map(ring)).filter((p) => p[0].length >= 6);
}

const units = feature(topo, topo.objects.units).features;
const NAME_FIX = { 'I:중구동구': '중구, 동구' };
const outUnits = [];
let other = null;
for (const f of units) {
  const u = f.properties.u;
  const P = polys(f.geometry);
  if (u === 'X') { other = P; continue; }
  // 넓이(km², 지도 기준)와 가장 큰 조각의 무게 중심
  let area = 0, best = null, bestA = -1;
  for (const p of P) {
    const a = Math.abs(ringArea(pairs(p[0]))) - p.slice(1).reduce((s, h) => s + Math.abs(ringArea(pairs(h))), 0);
    area += a;
    if (a > bestA) { bestA = a; best = p[0]; }
  }
  const pts = pairs(best);
  let cx = 0, cz = 0, A = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length];
    const c = x1 * z2 - x2 * z1; A += c; cx += (x1 + x2) * c; cz += (z1 + z2) * c;
  }
  cx /= 3 * A; cz /= 3 * A;
  const [sido, nm] = u.split(':');
  const popKey = u === 'I:중구동구' ? null : u;
  const values = popKey ? pop.units[popKey] : pop.units['I:중구'].map((v, i) => v + pop.units['I:동구'][i]);
  if (!values) throw new Error('인구 없음 ' + u);
  outUnits.push({ id: u, sido, name: NAME_FIX[u] ?? nm, area: Math.round(area * 10) / 10, c: [r1(cx), r1(cz)], pop: values, polys: P });
}
if (outUnits.length !== 65) throw new Error('단위 수 ' + outUnits.length);
const order = { S: 0, I: 1, G: 2 };
outUnits.sort((a, b) => order[a.sido] - order[b.sido] || a.name.localeCompare(b.name, 'ko'));

const han = feature(topo, topo.objects.han);
const hanLines = [];
for (const f of han.features ?? [han]) {
  const g = f.geometry;
  const ls = g.type === 'LineString' ? [g.coordinates] : g.coordinates;
  for (const l of ls) hanLines.push(ring(l));
}
const nkPolys = nk.features.flatMap((f) => polys(f.geometry));

const out = {
  proj: { lon0: LON0, lat0: LAT0, R },
  years: pop.years, sido: pop.sido, early: pop.early,
  // 화면은 2km 격자(seoulGrid.js)로 그려서 시군구 다각형, 수도권 밖 땅은 넣지 않는다(조각 크기 줄이기). 한강 선만 남긴다.
  units: outUnits.map(({ polys: _p, ...u }) => u), han: hanLines,
};
void other; void nkPolys;
const s = JSON.stringify(out);
writeFileSync('../../sims/t1-u5-metro/data/seoulData.js', `// © 2026 김용현\n// scripts/t1-u5-metro/build_map.mjs 가 만든 파일(손으로 고치지 않는다). 경계: vuski/admdongkor(SGIS, CC BY 4.0), Natural Earth. 인구: KOSIS 인구총조사.\nexport default ${s};\n`);
console.log('units', outUnits.length, 'han', hanLines.length, hanLines.map((l) => l.length / 2), 'bytes', s.length);
console.log(outUnits.map((u) => `${u.id} ${u.area}km² ${(u.pop[1] / u.area) | 0}/${(u.pop[9] / u.area) | 0}`).join('\n'));

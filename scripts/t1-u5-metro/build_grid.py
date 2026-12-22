# © 2026 김용현
# 대도시권 형성 과정 서울 버전 격자 자료(sims/t1-u5-metro/data/seoulGrid.js) 만들기
#
# 자료: 유럽연합 공동연구센터(JRC) GHSL R2023A, 1km(World Mollweide, ESRI:54009) 타일 R5_C29, R5_C30
#   GHS-POP R2023A      칸 안 사람 수(명)
#   GHS-BUILT-S R2023A  칸 안 건물 바닥 면적(m²)
#   받는 곳: https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/  (없으면 이 스크립트가 raw/ghsl/ 에 zip 그대로 받는다, git 에 넣지 않음)
#   이용 조건: CC BY 4.0 (같은 곳의 copyright.txt)
# 소속(서울, 인천, 경기, 그 밖의 남한, 북한, 바다): geo.sh 가 만든 out/units_full.json(행정동을 2010년 시군구로 묶은 것)과
#   out/nk_land.json(Natural Earth 땅에서 남한을 뺀 것). units_full.json 은 커서 git 에 넣지 않으므로 먼저 sh geo.sh 를 돌린다.
# 큰 물(한강, 남한강): Natural Earth 10m 하천 중심선. NE_RIVERS(기본 sims-work 의 ne_rivers.geojson)가 있으면 거기서
#   이름 Han, Namhan 인 선만 뽑아 out/ne_han.json 에 두고, 없으면 out/ne_han.json 을 그대로 쓴다.
#
# 좌표: seoulData.js 와 같은 km 평면(동쪽 x, 남쪽 z, 기준 경도 127, 위도 37.55, 등장방형).
# 칸 하나는 CELL km 정사각형. GHSL 1km 화소를 SUB x SUB 조각으로 나눠 조각 중심이 든 칸에 값을 나눠 담는다
# (화소와 칸 경계가 어긋나 생기는 들쭉날쭉함을 줄이려는 것, 합계는 그대로).
#
# 사용: python -I build_grid.py [--png]   (이 폴더에서. --png 면 WORK 폴더에 시기별 그림을 그린다)
import json, os, re, sys, zipfile
from datetime import date

import numpy as np
import rasterio
from rasterio.windows import from_bounds
from pyproj import Transformer
import shapely
from shapely.geometry import shape, LineString, MultiLineString

sys.stdout.reconfigure(encoding='utf-8')

CELL = 2.0                     # km
SUB = 10                       # 1km 화소를 10x10 조각으로
YEARS_ALL = [1975, 1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020]
YEARS = [1975, 1980, 1995, 2010, 2020]          # 화면 다섯 단계에 쓰는 GHSL 연도
STAGE_YEARS = [1970, 1980, 1995, 2010, 2020]    # seoulModel.js SEOUL_STAGES 의 year
TILES = ['R5_C29', 'R5_C30']
WORK = os.environ.get('GRID_WORK', 'C:/Users/Public/sims-work/t1-u5-metro-grid')
NE_RIVERS = os.environ.get('NE_RIVERS', 'C:/Users/Public/sims-work/t1-u5-metro-seoul/dl/ne_rivers.geojson')
OUT_JS = '../../sims/t1-u5-metro/data/seoulGrid.js'
SRC_URL = 'https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/'

# ---------- seoulData.js(투영, 시군구 순서, KOSIS 인구) ----------
sd_text = open('../../sims/t1-u5-metro/data/seoulData.js', encoding='utf-8').read()
SD = json.loads(re.search(r'export default (\{.*\});', sd_text, re.S).group(1))
LON0, LAT0, R = SD['proj']['lon0'], SD['proj']['lat0'], SD['proj']['R']
K = np.cos(np.radians(LAT0))
def proj(lon, lat):
    return R * np.radians(np.asarray(lon) - LON0) * K, -R * np.radians(np.asarray(lat) - LAT0)
def unproj(x, z):
    return LON0 + np.degrees(np.asarray(x) / (R * K)), LAT0 - np.degrees(np.asarray(z) / R)
UNIT_IDS = [u['id'] for u in SD['units']]

# ---------- 경계 ----------
def proj_geom(g):
    return shapely.transform(g, lambda c: np.column_stack(proj(c[:, 0], c[:, 1])))

units = json.load(open('out/units_full.json', encoding='utf-8'))['features']
ugeoms, ucodes = [], []
for f in units:
    u = f['properties']['u']
    ugeoms.append(proj_geom(shape(f['geometry'])))
    ucodes.append(u)
nk = shapely.union_all([proj_geom(shape(f['geometry'])) for f in json.load(open('out/nk_land.json', encoding='utf-8'))['features']])
metro = [g for g, u in zip(ugeoms, ucodes) if u[0] in 'SIG']
mx0, mz0, mx1, mz1 = shapely.union_all(metro).bounds

# 칸 경계를 (0,0)(기준점)에 맞추고 수도권 바깥으로 한 칸씩 더 둔다
X0 = (np.floor(mx0 / CELL) - 1) * CELL
Z0 = (np.floor(mz0 / CELL) - 1) * CELL
COLS = int(np.ceil(mx1 / CELL) + 1 - X0 / CELL)
ROWS = int(np.ceil(mz1 / CELL) + 1 - Z0 / CELL)
NC = COLS * ROWS
print(f'격자 {COLS} x {ROWS} = {NC}칸, x {X0}~{X0 + COLS * CELL}, z {Z0}~{Z0 + ROWS * CELL} km')
lonW, latN = unproj(X0, Z0)
lonE, latS = unproj(X0 + COLS * CELL, Z0 + ROWS * CELL)
print(f'경위도 범위 경도 {lonW:.4f}~{lonE:.4f}, 위도 {latS:.4f}~{latN:.4f}')

# ---------- 칸 소속: 칸마다 5x5 점을 찍어 많은 쪽 ----------
NS = 5
ci, cj = np.meshgrid(np.arange(COLS), np.arange(ROWS))
off = (np.arange(NS) + 0.5) / NS * CELL
px = (X0 + ci.ravel()[:, None, None] * CELL + off[None, None, :]).repeat(NS, 1).reshape(NC, -1)
pz = (Z0 + cj.ravel()[:, None, None] * CELL + off[None, :, None]).repeat(NS, 2).reshape(NC, -1)
samp_unit = np.full(px.shape, -1, dtype=np.int16)      # 0.. units, -2 북한, -1 바다
for k, g in enumerate(ugeoms):
    shapely.prepare(g)
    samp_unit[shapely.contains_xy(g, px, pz)] = k
shapely.prepare(nk)
samp_unit[(samp_unit == -1) & shapely.contains_xy(nk, px, pz)] = -2

SIDO_CODE = {'S': 1, 'I': 2, 'G': 3, 'X': 4}
samp_cls = np.zeros(px.shape, dtype=np.int8)
for k, u in enumerate(ucodes):
    samp_cls[samp_unit == k] = SIDO_CODE[u[0]]
samp_cls[samp_unit == -2] = 5
cls = np.zeros(NC, dtype=np.int8)
unit = np.full(NC, -1, dtype=np.int16)
for c in range(NC):
    s = samp_cls[c]
    land = s[s > 0]
    # 바다와 맞닿은 칸은 땅 점이 40% 이상이면 땅(해안 신도시, 섬이 바다로 사라지지 않게)
    if land.size < 0.4 * s.size:
        continue
    cnt = np.bincount(land, minlength=6)
    cls[c] = int(np.argmax(cnt))
    if cls[c] in (1, 2, 3):
        us = samp_unit[c][(samp_cls[c] == cls[c])]
        uc = np.bincount(us)
        unit[c] = UNIT_IDS.index(ucodes[int(np.argmax(uc))])
METRO = np.flatnonzero((cls >= 1) & (cls <= 3))
print('소속 칸 수', {n: int((cls == v).sum()) for n, v in [('바다', 0), ('서울', 1), ('인천', 2), ('경기', 3), ('그 밖의 남한', 4), ('북한', 5)]})

# ---------- 큰 물 ----------
han_path = 'out/ne_han.json'
if os.path.exists(NE_RIVERS):
    ne = json.load(open(NE_RIVERS, encoding='utf-8'))
    def in_box(f):  # 이름이 Han 인 중국 강도 있어 수도권 근처 것만
        g = f['geometry']; ls = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
        return any(126.2 <= x <= 128.0 and 36.8 <= y <= 38.4 for l in ls for x, y in l)
    feats = [f for f in ne['features'] if f['properties'].get('name') in ('Han', 'Namhan') and in_box(f)]
    json.dump({'type': 'FeatureCollection', 'features': [{'type': 'Feature', 'properties': {'name': f['properties']['name']}, 'geometry': f['geometry']} for f in feats]},
              open(han_path, 'w', encoding='utf-8'), ensure_ascii=False)
river = set()
for f in json.load(open(han_path, encoding='utf-8'))['features']:
    g = proj_geom(shape(f['geometry']))
    lines = g.geoms if isinstance(g, MultiLineString) else [g]
    for ln in lines:
        n = max(2, int(ln.length / (CELL / 8)))
        pts = shapely.line_interpolate_point(ln, np.linspace(0, ln.length, n))
        xy = shapely.get_coordinates(pts)
        i = np.floor((xy[:, 0] - X0) / CELL).astype(int)
        j = np.floor((xy[:, 1] - Z0) / CELL).astype(int)
        ok = (i >= 0) & (i < COLS) & (j >= 0) & (j < ROWS)
        for c in (j[ok] * COLS + i[ok]):
            if cls[c] in (1, 2, 3): river.add(int(c))
river = sorted(river)
print('큰 물 칸', len(river))

# ---------- GHSL ----------
tif_dir = os.path.join(WORK, 'tif')
os.makedirs(tif_dir, exist_ok=True)
def tif(product, year, tile):
    name = f'GHS_{product}_E{year}_GLOBE_R2023A_54009_1000_V1_0_{tile}'
    path = os.path.join(tif_dir, name + '.tif')
    zpath = f'raw/ghsl/{name}.zip'
    if not os.path.exists(zpath):   # 없으면 받는다(타일 하나 2~6MB, 40개 모두 약 120MB, 서버가 느려 10분쯤 걸림)
        import urllib.request
        os.makedirs('raw/ghsl', exist_ok=True)
        url = f'{SRC_URL}GHS_{product}_GLOBE_R2023A/GHS_{product}_E{year}_GLOBE_R2023A_54009_1000/V1-0/tiles/{name}.zip'
        print('받기', url)
        urllib.request.urlretrieve(url, zpath + '.part')
        os.replace(zpath + '.part', zpath)
    if not os.path.exists(path):
        with zipfile.ZipFile(zpath) as z:
            with open(path, 'wb') as o: o.write(z.read(name + '.tif'))
    return path

to_moll = Transformer.from_crs('EPSG:4326', 'ESRI:54009', always_xy=True)
to_ll = Transformer.from_crs('ESRI:54009', 'EPSG:4326', always_xy=True)
# 격자 바깥 둘레(경위도)를 몰바이데로 바꿔 읽을 창 범위를 잡는다
bx, bz = np.meshgrid(np.linspace(X0, X0 + COLS * CELL, 40), np.linspace(Z0, Z0 + ROWS * CELL, 40))
mxs, mys = to_moll.transform(*unproj(bx.ravel(), bz.ravel()))
MB = (mxs.min() - 2000, mys.min() - 2000, mxs.max() + 2000, mys.max() + 2000)

# 타일마다: 창 안 화소 → SUB x SUB 조각 → 칸 번호(한 번만 계산해 모든 연도, 두 자료에 쓴다)
tile_maps = []
for t in TILES:
    with rasterio.open(tif('POP', 2020, t)) as ds:
        win = from_bounds(*MB, transform=ds.transform).round_offsets().round_lengths()
        win = win.intersection(rasterio.windows.Window(0, 0, ds.width, ds.height))
        tr = ds.window_transform(win)
        h, w = int(win.height), int(win.width)
    sub = (np.arange(SUB) + 0.5) / SUB
    cc, rr = np.meshgrid(np.arange(w), np.arange(h))
    X = tr.c + (cc.ravel()[:, None, None] + sub[None, None, :]) * tr.a
    Y = tr.f + (rr.ravel()[:, None, None] + sub[None, :, None]) * tr.e
    X = np.broadcast_to(X, (h * w, SUB, SUB)).ravel()
    Y = np.broadcast_to(Y, (h * w, SUB, SUB)).ravel()
    lon, lat = to_ll.transform(X, Y)
    x, z = proj(lon, lat)
    i = np.floor((x - X0) / CELL).astype(np.int64)
    j = np.floor((z - Z0) / CELL).astype(np.int64)
    ok = (i >= 0) & (i < COLS) & (j >= 0) & (j < ROWS)
    idx = np.where(ok, j * COLS + i, NC)        # 격자 밖은 NC 칸(버림)
    # 화소 중심의 시군구(검증용): 화소 중심점으로 소속을 정한다
    pcx = tr.c + (cc.ravel() + 0.5) * tr.a
    pcy = tr.f + (rr.ravel() + 0.5) * tr.e
    plon, plat = to_ll.transform(pcx, pcy)
    ppx, ppz = proj(plon, plat)
    psido = np.zeros(h * w, dtype=np.int8)
    for k, g in enumerate(ugeoms):
        if ucodes[k][0] in 'SIG':
            psido[shapely.contains_xy(g, ppx, ppz)] = SIDO_CODE[ucodes[k][0]]
    tile_maps.append((t, win, idx, psido))
    print('타일', t, '창', h, 'x', w)

def aggregate(product, year):
    cell = np.zeros(NC + 1)
    pix = np.zeros(4)
    for t, win, idx, psido in tile_maps:
        with rasterio.open(tif(product, year, t)) as ds:
            a = ds.read(1, window=win).astype(np.float64)
            nod = ds.nodata
        if nod is not None: a[a == nod] = 0
        a[a < 0] = 0
        v = a.ravel()
        cell += np.bincount(idx, weights=np.repeat(v, SUB * SUB) / (SUB * SUB), minlength=NC + 1)
        pix += np.bincount(psido, weights=v, minlength=4)
    return cell[:NC], pix

pop_all, built_all, pix_all = {}, {}, {}
for y in YEARS_ALL:
    pop_all[y], pix_all[y] = aggregate('POP', y)
    built_all[y], _ = aggregate('BUILT_S', y)

# ---------- KOSIS 대조 ----------
SIDO = [('서울', 1), ('인천', 2), ('경기', 3)]
check = {'years': YEARS_ALL}
print('\n연도  시도  KOSIS  격자합  차이%  화소중심합  차이%  보정계수(KOSIS/격자)')
for name, v in SIDO:
    check[name] = []
    for k, y in enumerate(YEARS_ALL):
        g = float(pop_all[y][cls == v].sum())
        p = float(pix_all[y][v])
        ko = SD['sido'][name][k]
        check[name].append(round(g))
        print(f'{y} {name} {ko:>10,} {g:>12,.0f} {100 * (g - ko) / ko:+6.1f} {p:>12,.0f} {100 * (p - ko) / ko:+6.1f}  {ko / g:.3f}')
check['kosis'] = {name: SD['sido'][name] for name, _ in SIDO}

# ---------- 내보내기 ----------
pop = [[int(round(pop_all[y][c])) for c in METRO] for y in YEARS]
cell_m2 = CELL * CELL * 1e6
built = [[int(min(100, round(100 * built_all[y][c] / cell_m2))) for c in METRO] for y in YEARS]
out = {
    'source': {
        'pop': 'GHS-POP R2023A (Schiavina M., Freire S., Carioli A., MacManus K. 2023), doi:10.2905/2FF68A52-5B5B-4A22-8F40-C41DA8332CFE',
        'built': 'GHS-BUILT-S R2023A (Pesaresi M., Politis P. 2023), doi:10.2905/9F06F36F-4B11-47EC-ABB0-4F8B7B1D72EA',
        'license': 'CC BY 4.0, (c) European Union, 1995-2026',
        'url': SRC_URL, 'files': '54009_1000 V1-0 tiles ' + ', '.join(TILES), 'fetched': '2026-12-22', 'built_on': date.today().isoformat(),
    },
    'proj': SD['proj'], 'cell': CELL, 'x0': X0, 'z0': Z0, 'cols': COLS, 'rows': ROWS,
    'lonlat': [round(float(lonW), 4), round(float(latS), 4), round(float(lonE), 4), round(float(latN), 4)],
    'years': YEARS, 'stageYears': STAGE_YEARS,
    'cls': ''.join(map(str, cls.tolist())),
    'river': river,
    'unit': [int(unit[c]) for c in METRO],
    'pop': pop, 'built': built,
    'check': check,
}
s = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
head = f'''// © 2026 김용현
// scripts/t1-u5-metro/build_grid.py 가 만든 파일(손으로 고치지 않는다).
// 수도권 격자: {CELL:g}km 정사각 칸 {COLS} x {ROWS} = {NC}칸, 서울, 인천, 경기 칸 {len(METRO)}개.
// 출처: European Commission, Joint Research Centre (JRC), GHSL R2023A, 1km 판(World Mollweide) 타일 {', '.join(TILES)}, 2026-12-22 받음.
//   GHS-POP R2023A: Schiavina M., Freire S., Carioli A., MacManus K. (2023), GHS population grid multitemporal (1975-2030). doi:10.2905/2FF68A52-5B5B-4A22-8F40-C41DA8332CFE
//   GHS-BUILT-S R2023A: Pesaresi M., Politis P. (2023), GHS built-up surface grid, derived from Sentinel2 composite and Landsat, multitemporal (1975-2030). doi:10.2905/9F06F36F-4B11-47EC-ABB0-4F8B7B1D72EA
//   방법: Pesaresi M. et al. (2024), Advances on the Global Human Settlement Layer..., International Journal of Digital Earth 17(1). doi:10.1080/17538947.2024.2390454
//   이용 조건: CC BY 4.0 ((c) European Union, 1995-2026). 아래 값은 원자료를 칸으로 묶어 고친 것이다.
// 소속: vuski/admdongkor 행정동(SGIS, CC BY 4.0)을 2010년 시군구로 묶은 경계, Natural Earth(공공 영역). 큰 물: Natural Earth 10m 하천 중심선(Han, Namhan).
// 가공: 1km 화소를 {SUB}x{SUB} 조각으로 나눠 조각 중심이 든 칸에 나눠 담음(합 보존). 좌표는 seoulData.js 와 같은 km 평면(동쪽 x, 남쪽 z).
//   칸 (i, j) 는 x0 + i*cell ~ x0 + (i+1)*cell, z0 + j*cell ~ z0 + (j+1)*cell. 칸 번호 c = j*cols + i.
// 값:
//   cls[c]   '0' 바다, '1' 서울, '2' 인천, '3' 경기, '4' 그 밖의 남한(충청, 강원), '5' 북한  (칸 안 5x5 점 중 많은 쪽, 땅 점이 40% 미만이면 바다)
//   river    한강, 남한강 중심선이 지나는 서울, 인천, 경기 칸 번호(칸 값은 그대로 들어 있음, 물로 그릴지는 화면이 정함)
//   unit[k], pop[y][k], built[y][k]   k 는 cls 가 1~3 인 칸을 칸 번호 순서로 센 순번
//   unit     seoulData.js units 배열의 순번(그 칸 땅이 가장 많이 든 시군구)
//   pop      years 연도의 칸 인구(명, GHSL 추정, KOSIS 에 맞춰 고치지 않음)
//   built    years 연도의 칸 넓이 중 건물 바닥 면적 비율(%, 0~100). 건물이 덮은 땅 비율이라 도심도 50% 안팎이다.
//   years    GHSL 연도. stageYears 는 화면 다섯 단계의 대표 연도. 첫 단계(1970)는 GHSL 이 1975년부터라 1975년 값이다(1970년 값을 지어내지 않음).
//   check    1975~2020년 GHSL 칸 인구를 시도별로 더한 값과 KOSIS 인구총조사(seoulData.js sido) 값
// 주의: GHSL 1975, 1980년 값은 위성 영상으로 되짚어 추정한 것이라 시군구 안 배치가 실제와 많이 다르다
//   (예: 1975년 강남구 칸 합이 KOSIS 의 약 4.8배, 종로구는 약 0.5배). 시군구 합을 KOSIS 에 맞추려면 unit 으로 묶어 비율을 곱한다.
'''
open(OUT_JS, 'w', encoding='utf-8', newline='\n').write(head + f'export default {s};\n')
print('\n쓴 파일', OUT_JS, len((head + s).encode('utf-8')), 'bytes', '서울/인천/경기 칸', len(METRO))

# ---------- 그림 ----------
if '--png' in sys.argv:
    from PIL import Image, ImageDraw, ImageFont
    P = 9
    font = ImageFont.truetype('C:/Windows/Fonts/malgunbd.ttf', 13)
    big = ImageFont.truetype('C:/Windows/Fonts/malgunbd.ttf', 17)
    marks = [('서울시청', 126.978, 37.566), ('인천시청', 126.705, 37.456), ('분당', 127.12, 37.38), ('일산', 126.77, 37.66),
             ('동탄', 127.07, 37.20), ('평택', 127.11, 36.99), ('수원', 127.03, 37.27), ('안산', 126.83, 37.32), ('의정부', 127.04, 37.74),
             ('파주 운정', 126.75, 37.72), ('김포 한강', 126.66, 37.64), ('송도', 126.65, 37.39), ('평촌', 126.96, 37.39), ('산본', 126.93, 37.36),
             ('강남', 127.03, 37.50), ('남양주', 127.21, 37.64), ('이천', 127.44, 37.27)]
    def ramp(b):  # 건물 비율 0~35%+ → 연두~주황~진홍
        t = min(1.0, b / 35)
        stops = [(0, (214, 222, 190)), (0.25, (240, 205, 120)), (0.6, (226, 120, 60)), (1, (150, 30, 40))]
        for (t0, c0), (t1, c1) in zip(stops, stops[1:]):
            if t <= t1:
                f = (t - t0) / (t1 - t0)
                return tuple(int(c0[q] + (c1[q] - c0[q]) * f) for q in range(3))
    pos = {int(c): k for k, c in enumerate(METRO)}
    for yi, y in enumerate(YEARS):
        im = Image.new('RGB', (COLS * P, ROWS * P + 60), (255, 255, 255))
        d = ImageDraw.Draw(im)
        for c in range(NC):
            i, j = c % COLS, c // COLS
            v = cls[c]
            if v == 0: col = (190, 205, 220)
            elif v in (4, 5): col = (225, 225, 220) if v == 4 else (205, 205, 200)
            else:
                k = pos[c]
                col = ramp(built[yi][k])
                # 인구 밀도(명/km²)가 클수록 어둡게
                dens = pop[yi][k] / (CELL * CELL)
                f = 1 - 0.6 * min(1, np.sqrt(dens / 30000))
                col = tuple(int(q * f) for q in col)
            d.rectangle([i * P, j * P, i * P + P - 1, j * P + P - 1], fill=col)
        for c in river:
            i, j = c % COLS, c // COLS
            d.rectangle([i * P + 1, j * P + 1, i * P + P - 2, j * P + P - 2], outline=(40, 110, 210))
        # 시도 경계(칸 경계에서 소속이 바뀌는 곳)
        for c in range(NC):
            i, j = c % COLS, c // COLS
            if i + 1 < COLS and cls[c] != cls[c + 1] and {cls[c], cls[c + 1]} & {1, 2, 3} and min(cls[c], cls[c + 1]) > 0:
                d.line([(i + 1) * P, j * P, (i + 1) * P, j * P + P], fill=(30, 30, 30))
            if j + 1 < ROWS and cls[c] != cls[c + COLS] and {cls[c], cls[c + COLS]} & {1, 2, 3} and min(cls[c], cls[c + COLS]) > 0:
                d.line([i * P, (j + 1) * P, i * P + P, (j + 1) * P], fill=(30, 30, 30))
        for name, lon, lat in marks:
            x, z = proj(lon, lat)
            X, Z = (x - X0) / CELL * P, (z - Z0) / CELL * P
            d.ellipse([X - 3, Z - 3, X + 3, Z + 3], outline=(0, 0, 0), fill=(255, 255, 255))
            d.text((X + 5, Z - 8), name, font=font, fill=(0, 0, 0), stroke_width=2, stroke_fill=(255, 255, 255))
        d.text((8, ROWS * P + 6), f'{y}년 (화면 단계 {STAGE_YEARS[yi]})  GHSL R2023A  {CELL:g}km 칸', font=big, fill=(0, 0, 0))
        d.text((8, ROWS * P + 32), '색: 건물 바닥 면적 비율(연두 0%, 진홍 35% 이상), 어두울수록 인구 밀도 큼, 파란 테: 한강', font=font, fill=(0, 0, 0))
        im.save(os.path.join(WORK, f'grid_{y}.png'))
    print('그림', WORK)

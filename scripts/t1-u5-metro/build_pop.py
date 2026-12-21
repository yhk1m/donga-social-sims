# © 2026 김용현
# KOSIS 에서 받은 CSV(raw/*.json 의 b64) → 서울 버전 인구 표(out/pop.json)
#   raw/DT_1TS2001.json      인구총조사 2010년 행정구역 기준 시군구 인구 추이(1975~2010), 총인구
#   raw/DT_1IN1502.json      인구총조사(등록센서스) 시군구 총인구 2015~2025, 여기서는 2015, 2020만 쓴다
#   raw/DT_1IN0001_ENG.json  총조사인구 총괄(시도), 1960, 1966, 1970 (내국인, 그때 경계)
# 받는 법: node scripts/t1-u5-metro/kosis-table.mjs <표> scripts/t1-u5-metro/kosis-csv.js ... (run.sh 참고)
# 사용: python -I build_pop.py   (이 폴더에서)
import base64, csv, io, json, sys

def table(path):
    d = json.load(open(path, encoding='utf-8'))
    text = base64.b64decode(d['b64']).decode('cp949')
    rows = list(csv.reader(io.StringIO(text)))
    return d, rows

def num(s):
    s = s.strip()
    return None if s in ('-', '') else int(s)

SEOUL = ['종로구','중구','용산구','성동구','광진구','동대문구','중랑구','성북구','강북구','도봉구','노원구','은평구','서대문구','마포구','양천구','강서구','구로구','금천구','영등포구','동작구','관악구','서초구','강남구','송파구','강동구']
INCHEON = ['중구','동구','남구','연수구','남동구','부평구','계양구','서구','강화군','옹진군']
GG = ['수원시','성남시','의정부시','안양시','부천시','광명시','평택시','동두천시','안산시','고양시','과천시','구리시','남양주시','오산시','시흥시','군포시','의왕시','하남시','용인시','파주시','이천시','안성시','김포시','화성시','광주시','양주시','포천시','여주시','연천군','가평군','양평군']

def unit_id(sido, name):
    return {'11': 'S', '23': 'I', '31': 'G'}[sido] + ':' + name

# ---------- 2010년 경계 1975~2010 ----------
d, rows = table('raw/DT_1TS2001.json')
years = [int(y) for y in rows[0][1:]]
codes = [n.split(':') for n in d['names']]          # [lvl, code, name] — CSV 행 순서와 같다
data = {}
sido_tot = {}
body = rows[2:]
if len(body) != len(codes): sys.exit(f'행 수가 다름 {len(body)} {len(codes)}')
for (lvl, code, name), r in zip(codes, body):
    if r[0].strip('"') != name: sys.exit(f'이름이 다름 {r[0]} {name}')
    vals = dict(zip(years, map(num, r[1:])))
    if lvl == '1':
        sido_tot[code] = vals
        continue
    sido = code[:2]
    nm = '여주시' if name == '여주군' else name
    data[unit_id(sido, nm)] = vals

# ---------- 2015, 2020 (등록센서스) ----------
d2, rows2 = table('raw/DT_1IN1502.json')
y2 = [int(y) for y in rows2[0][1:]]
codes2 = [n.split(':') for n in d2['names']]
body2 = rows2[2:]
if len(body2) != len(codes2): sys.exit('2015 표 행 수가 다름')
for (lvl, code, name), r in zip(codes2, body2):
    if r[0].strip('"') != name: sys.exit(f'이름이 다름 {r[0]} {name}')
    vals = dict(zip(y2, map(num, r[1:])))
    if lvl == '1':
        for y in (2015, 2020): sido_tot.setdefault(code, {})[y] = vals[y]
        continue
    if not code.endswith('0'): continue          # 동부, 읍부, 면부, 일반구
    sido = code[:2]
    nm = '남구' if name == '미추홀구' else name      # 2018년 이름 바뀜(같은 구역)
    uid = unit_id(sido, nm)
    if name in ('남구', '미추홀구'):
        for y in (2015, 2020):
            if vals[y] is not None: data[uid][y] = vals[y]
        continue
    if uid not in data: sys.exit('2010 표에 없는 단위 ' + uid)
    for y in (2015, 2020): data[uid][y] = vals[y]

# ---------- 시도 1960, 1966, 1970 ----------
d3, rows3 = table('raw/DT_1IN0001_ENG.json')
y3 = [int(y) for y in rows3[0][2:]]
early = {}
for r in rows3[2:]:
    nm = r[0].strip('"')
    vals = dict(zip(y3, map(num, r[2:])))
    early[nm] = {y: vals[y] for y in (1960, 1966, 1970)}

# ---------- 검사와 묶기 ----------
YEARS = [1975, 1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020]
want = [unit_id('11', n) for n in SEOUL] + [unit_id('23', n) for n in INCHEON] + [unit_id('31', n) for n in GG]
for u in want:
    for y in YEARS:
        if data.get(u, {}).get(y) is None: sys.exit(f'값 없음 {u} {y}')
# 시도 합 = 시도 행 (2010년 경계 표에서 확인)
for sido, names in (('11', SEOUL), ('23', INCHEON), ('31', GG)):
    for y in YEARS:
        s = sum(data[unit_id(sido, n)][y] for n in names)
        if s != sido_tot[sido][y]: print('합이 다름', sido, y, s, sido_tot[sido][y], file=sys.stderr)

out = {
    'years': YEARS,
    'units': {u: [data[u][y] for y in YEARS] for u in want},
    'sido': {k: [sido_tot[c][y] for y in YEARS] for k, c in (('전국', '00'), ('서울', '11'), ('인천', '23'), ('경기', '31'))},
    'early': {'years': [1960, 1966, 1970], '전국': [early['전국'][y] for y in (1960, 1966, 1970)],
              '서울': [early['서울특별시'][y] for y in (1960, 1966, 1970)],
              '경기': [early['경기도'][y] for y in (1960, 1966, 1970)]},
}
json.dump(out, open('out/pop.json', 'w', encoding='utf-8'), ensure_ascii=False)
print('units', len(out['units']), 'sido', out['sido'], 'early', out['early'])

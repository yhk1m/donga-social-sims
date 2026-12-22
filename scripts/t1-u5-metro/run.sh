#!/bin/sh
# © 2026 김용현
# 대도시권 형성 과정 서울 버전 자료 만들기 순서 (app 폴더에서 실행)
#   sh scripts/t1-u5-metro/run.sh
# 1) KOSIS 인구총조사 표 세 개를 헤드리스 Chrome 으로 받는다(raw/, git 에 넣지 않음). curl 은 KOSIS 가 500 을 돌려줘서 못 쓴다.
#    KOSIS 는 가끔 연결이 끊기므로 실패하면 잠시 뒤 다시 돌린다.
# 2) build_pop.py: 시군구 인구 표(out/pop.json)
# 3) geo.sh: 행정동 경계(t1-u5-extinction/raw)와 Natural Earth 땅으로 지도 경계(out/seoul.topo.json, out/nk_land.json)
# 4) build_map.mjs: 화면에 넣는 sims/t1-u5-metro/data/seoulData.js
# 5) build_grid.py: GHSL R2023A 1km 타일(raw/ghsl/, 받는 법은 build_grid.py 머리말)로 격자 자료 sims/t1-u5-metro/data/seoulGrid.js
set -e
export TMP=C:/Users/Public/tmp TEMP=C:/Users/Public/tmp
D=scripts/t1-u5-metro
mkdir -p $D/raw
# 2010년 행정구역 기준 시군구 총인구 1975~2010
node $D/kosis-table.mjs DT_1TS2001 $D/kosis-csv.js A1_10_20 101 > $D/raw/DT_1TS2001.json
# 등록센서스 시군구 총인구 2015~2025
node $D/kosis-table.mjs DT_1IN1502 $D/kosis-csv.js A11_2015_1_10_10 101 '^(00|11|23|31)' T100 2 > $D/raw/DT_1IN1502.json
# 총조사인구 총괄(시도) 1925~2010, 연령 계
node $D/kosis-table.mjs DT_1IN0001_ENG $D/kosis-csv.js A111 101 '^(00|11|23|31)$' T10 1 \
  "fl.splice(2, fl.length, ...[...new Set(pick.map(c=>c.c))].map(c=>({targetId:'OV_L1_ID',targetValue:c,prdValue:''})), {targetId:'OV_L2_ID',targetValue:'00',prdValue:''});" \
  > $D/raw/DT_1IN0001_ENG.json
(cd $D && python -I build_pop.py)
(cd $D && sh geo.sh)
node $D/build_map.mjs
(cd $D && python -I build_grid.py)

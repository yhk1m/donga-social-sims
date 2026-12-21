#!/bin/sh
# © 2026 김용현
# 서울 버전 지도 경계 만들기 (app/scripts/t1-u5-metro 에서 실행)
# 경계: vuski/admdongkor 행정동 ver20260701(SGIS 기반, CC BY 4.0) — t1-u5-extinction 이 이미 받아 둔 파일을 쓴다.
#   지금(2026) 행정동을 2010년 인구 통계 단위로 묶는다: 서울 25구, 인천(제물포구+영종구 = 옛 중구+동구, 미추홀구 = 옛 남구,
#   서해구+검단구 = 옛 서구), 경기 31시군(일반구는 시로 합침).
# 바다 건너 북한 땅: Natural Earth 10m land(공공 영역)에서 남한 행정 구역을 뺀 나머지.
set -e
DONG=../t1-u5-extinction/raw/HangJeongDong_ver20260701.geojson
NE=${NE:-C:/Users/Public/sims-work/t1-u5-metro-seoul/dl/ne_land.geojson}
BBOX=126.30,36.85,127.95,38.35
MS="npx -y mapshaper@0.6.102"
mkdir -p out
$MS -i $DONG name=dong \
  -each "u = sido=='11' ? 'S:'+sggnm : sido=='28' ? 'I:'+({'제물포구':'중구동구','영종구':'중구동구','미추홀구':'남구','서해구':'서구','검단구':'서구'}[sggnm]||sggnm) : sido=='41' ? 'G:'+sggnm.replace(/^(.+?시).+구$/,'\$1') : 'X'" \
  -clip bbox=$BBOX \
  -dissolve2 u name=units \
  -each "side = ['S:마포구','S:용산구','S:성동구','S:광진구','G:고양시','G:구리시','G:남양주시','G:파주시'].indexOf(u)>=0 ? 'N' : ['S:강서구','S:영등포구','S:동작구','S:서초구','S:강남구','S:송파구','S:강동구','G:김포시','G:하남시'].indexOf(u)>=0 ? 'S' : ''" \
  -o out/units_full.json format=geojson
# 남한 전체 합(북한 땅을 가려 내는 데만 쓴다)
$MS -i $DONG -clip bbox=$BBOX -dissolve2 -o out/sk_union.json format=geojson
$MS -i $NE -clip bbox=$BBOX -erase out/sk_union.json -filter-slivers min-area=30km2 -filter 'this.area > 30000000' -o out/nk_land.json format=geojson
# 단순화 + 한강 중심선(북쪽 강가 구역과 남쪽 강가 구역이 맞닿은 선)
$MS -i out/units_full.json name=units -simplify interval=180 keep-shapes -filter-slivers min-area=0.3km2 \
  -innerlines where="!!(A.side && B.side && A.side != B.side)" + name=han \
  -o out/seoul.topo.json format=topojson quantization=60000 target=units,han

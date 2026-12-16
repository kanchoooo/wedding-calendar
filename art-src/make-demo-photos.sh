#!/usr/bin/env bash
# 화면 사진(다운로드 쪽·홍보)에 쓸 견본 홀투어 사진 5장 · 실제 홀이 아닌 지어낸 장면 · 글자·로고 없음
cd "$(dirname "$0")/.." || exit 1
P="Realistic photo taken on a smartphone during a wedding hall tour in Seoul, natural lighting, slightly casual angle, no people, no text, no logos, no signs, no watermark, 4:3 framing."
gen() { [ -n "$(ls art-src/$1_*.png 2>/dev/null)" ] && { echo "skip $1"; return; }; bash scripts/codex-image.sh "$1" 1536x1024 "$P $2"; }
gen demo-hall-lobby "An elegant modern wedding hall lobby with a soft cream marble floor, a large flower arrangement of white and blush roses, warm pendant lights."
gen demo-hall-ceremony "A bright modern wedding ceremony hall with a long white aisle runner, high ceiling, rows of chairs with white flowers, soft daylight from tall windows, a small stage with greenery."
gen demo-hall-bride "A cozy bridal waiting room with a cream velvet sofa, a big round mirror, fresh white peonies, warm soft lighting."
gen demo-hall-banquet "A wedding banquet dining hall with round tables set with white tablecloths, glasses and plates, warm chandeliers, buffet counter in the background."
gen demo-hall-outside "The exterior entrance of a modern wedding venue building with glass doors, neat trees and a small parking area, daytime, clear sky."
echo ALLDONE

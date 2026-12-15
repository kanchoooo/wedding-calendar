#!/usr/bin/env bash
# 이모티콘 3묶음 만들기: 자르기 → 문구 얹기 (bash 로 돌릴 것)
cd "$(dirname "$0")/../.." || exit 1
A=src/renderer/src/assets; T=test-output/slice
rm -rf $A/stickers $T; mkdir -p $T
CA="안녕!|고마워|미안해ㅠ|사랑해|ㅇㅋ|좋아!|ㅋㅋㅋㅋ|엉엉|흥!"; CB="잘 자|굿모닝|보고 싶어|뭐 해?|화이팅!|축하해!|헐|배고파|수고했어"; CC="이거 어때?|계약 완료!|예산 초과...|같이 가자!|고민 중|결혼하자!|최고야|부끄|기다릴게"
SA="안녕~?|고맙긴 하네|미안~|사랑한다고|ㅇㅋㅇㅋ|굿|ㅋㅋㅋㅋㅋ|엉엉엉|흥칫뿡"; SB="잘 자라|굿모닝~|보고 싶냐?|뭐 하냐|파이팅|축하축하|헐ㄹㄹ|배고프다|수고했다"; SC="이거 어떰?|계약 끝!|통장 텅장|가즈아|고민 중..|결혼하자|짱이지?|부끄..|언제 와?"
for set in couple baby smug; do
  for part in a b c; do python3 scripts/art/slice.py art-src/stk2-$set-${part}_*.png 3 3 $T/$set-$part 360 >/dev/null; done
  case $set in
    couple) F=art-src/fonts/Jua-Regular.ttf; C='#6b4a3a'; L1=$CA; L2=$CB; L3=$CC;;
    baby) F=art-src/fonts/Jua-Regular.ttf; C='#c2577a'; L1=$CA; L2=$CB; L3=$CC;;
    smug) F=art-src/fonts/Gaegu-Bold.ttf; C='#222222'; L1=$SA; L2=$SB; L3=$SC;;
  esac
  python3 scripts/art/caption.py $T/$set-a $A/stickers/$set $F "$C" "$L1" 0
  python3 scripts/art/caption.py $T/$set-b $A/stickers/$set $F "$C" "$L2" 9
  python3 scripts/art/caption.py $T/$set-c $A/stickers/$set $F "$C" "$L3" 18
done

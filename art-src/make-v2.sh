#!/usr/bin/env bash
# 2판 그림 (2026-12-15 사용자: 캐릭터는 작고 동글한 유루카와 느낌 · 이모티콘은 카카오톡 구성처럼)
# 한 장씩 차례로 · 배경 마젠타 → scripts/art/slice.py 로 자름 · 이모티콘 문구는 scripts/art/caption.py 가 폰트로 얹음
cd "$(dirname "$0")/.." || exit 1
gen() { bash scripts/codex-image.sh "$1" "$2" "$3"; }
STYLE="Original characters (not based on any existing franchise or character). Minimal Japanese 'yuru-kawaii' doodle style: very simple round bean-shaped chubby body about two heads tall, tiny black dot eyes set wide apart, small soft pink blush ovals, tiny simple mouth, short stubby limbs, thin slightly wobbly dark-brown line art, flat soft pastel fills, no shading, no gradients, gentle and lovable. The entire background is one solid flat pure magenta color #FF00FF with no gradient, no floor, no shadow, no grid lines, no text, no letters, no numbers."
BRIDE="a tiny round cream-colored puppy bride with small floppy ears, wearing a simple short white veil and a tiny white dress, holding a little pink flower"
GROOM="a tiny round light-brown tanuki (raccoon dog) groom with a darker brown eye mask and a striped fluffy tail, wearing a tiny black jacket and a dusty-rose bow tie"
POSES="A 3x3 sprite sheet with the SAME character drawn nine times, one per equal cell, full body, centered, identical design and size in every cell, feet on the same baseline: 1 standing front-facing idle; 2 walking to the right, left foot forward; 3 walking to the right, right foot forward; 4 waving one hand; 5 sleeping curled up lying on the ground with eyes closed; 6 blowing a kiss with one small red heart floating beside; 7 sitting down on the ground; 8 jumping happily with both arms up; 9 sad with one small tear."
gen pet2-bride 1024x1024 "$POSES The character: $BRIDE. $STYLE"
gen pet2-groom 1024x1024 "$POSES The character: $GROOM. $STYLE"

CELL="A 3x3 sticker sheet of nine different chat stickers, one per equal cell. In every cell the drawing sits in the lower 70% and the TOP 30% of each cell is left completely empty (magenta) for a caption that will be added later. Each sticker has a thick white die-cut outline. The entire background is one solid flat pure magenta color #FF00FF, no grid lines, no text, no letters, no numbers, no speech bubbles."
S1="1 waving hello cheerfully; 2 bowing politely to say thank you; 3 pressing hands together apologizing with a sorry face; 4 hugging a big red heart; 5 making an OK circle with fingers; 6 thumbs up with a confident face; 7 rolling and laughing hard holding the belly; 8 crying a waterfall of tears; 9 sulking with arms crossed, turning away."
S2="1 sleeping under a small blanket; 2 stretching and yawning in the morning with a tiny sun; 3 hugging a pillow and missing someone, dreamy; 4 peeking in from the side of the cell curiously; 5 clenched fist cheering 'fighting' with fire in the eyes; 6 celebrating with confetti and a party popper; 7 frozen in shock with wide eyes and a sweat drop; 8 holding an empty bowl, very hungry; 9 patting someone's shoulder kindly."
S3="1 holding up a white wedding dress on a hanger to show it; 2 proudly holding a contract paper with a red stamp; 3 holding an empty wallet with a moth flying out, crying; 4 two characters walking together holding hands (or one character pointing forward excitedly); 5 thinking hard with chin on hand and a question mark shape (no letters); 6 kneeling and offering an open ring box; 7 sparkling with stars around, proud; 8 shy with deeply blushing cheeks covering face; 9 looking at a wristwatch, waiting patiently."
CPL="Characters: $BRIDE and $GROOM, sometimes together, sometimes alone. $STYLE"
BABY="Characters: an adorable chubby baby bride with a tiny white veil and a chubby baby groom with a tiny bow tie, big round heads, rosy cheeks, soft crayon-like pastel coloring, thin brown lines, warm and sweet. Original characters."
SMUG="Characters: an original smug round white seal-like blob couple, one wearing a tiny veil and one a tiny bow tie, half-lidded eyes, crooked smirk, deliberately crude thick wobbly black marker doodle lines, flat simple colors, exaggerated funny teasing expressions in the Korean 'king-badneun' meme vibe, still friendly and not offensive."
for set in couple baby smug; do
  case $set in couple) CH="$CPL";; baby) CH="$BABY";; smug) CH="$SMUG";; esac
  gen stk2-$set-a 1024x1024 "$CELL Nine expressions in order (left to right, top to bottom): $S1 $CH"
  gen stk2-$set-b 1024x1024 "$CELL Nine expressions in order (left to right, top to bottom): $S2 $CH"
  gen stk2-$set-c 1024x1024 "$CELL Nine wedding-planning expressions in order (left to right, top to bottom): $S3 $CH"
done
echo ALLDONE

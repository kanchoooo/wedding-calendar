#!/usr/bin/env bash
# 앱 그림 한 번에 만들기 (한 장씩 차례로 · codex-image.sh 는 동시에 돌리면 안 됨)
cd "$(dirname "$0")/.." || exit 1
STYLE="Soft, warm, minimal flat illustration for a Korean wedding-planning desktop app. Muted dusty-rose (#B5566A), warm ivory, sage green and soft gold palette, gentle paper texture, rounded shapes, no text, no letters, no people's faces in detail, plain pure white background, centered object with generous empty margin, calm and elegant, not cartoonish, not childish."
gen() { bash scripts/codex-image.sh "$1" "$2" "$3"; }
gen icon 1024x1024 "App icon for a desktop wedding planner called Wedding Calendar: a rounded-square badge in dusty rose (#B5566A) with a simple ivory calendar page and a small gold ring resting on it, subtle soft shadow, flat modern macOS app icon style, no text, no letters, fills the square with rounded corners and a 6% transparent-looking white margin."
gen empty-album 1024x1024 "$STYLE Illustration: a small stack of instant photos of an elegant wedding hall interior and a white dress on a hanger, with a tiny heart pin."
gen empty-guests 1024x1024 "$STYLE Illustration: a neat stack of wedding invitation envelopes with a ribbon and a small guest book with a pen."
gen empty-links 1024x1024 "$STYLE Illustration: a cork board with three pinned small cards connected by a thin thread, one card showing a tiny dress silhouette and another a tiny building."
gen empty-chat 1024x1024 "$STYLE Illustration: two speech bubbles overlapping gently, one dusty rose one sage, with a tiny heart between them."
gen empty-compare 1024x1024 "$STYLE Illustration: two small cards side by side each with a tiny wedding hall picture and star ratings, a little balance scale in front."
gen empty-records 1024x1024 "$STYLE Illustration: a signed contract paper with a small gold ring and a fountain pen, a tiny calendar page beside it."
echo ALLDONE

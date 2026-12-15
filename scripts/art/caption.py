"""이모티콘에 한글 문구 얹기 (카카오톡 이모티콘처럼 위쪽 · 흰 테두리 글씨)
사용법: python3 scripts/art/caption.py <잘린 그림 폴더> <내보낼 폴더> <폰트> <글자색 #rrggbb> <문구1|문구2|…> [시작 번호]"""
import sys, os
from PIL import Image, ImageDraw, ImageFont

src, out, font, color, caps = sys.argv[1:6]
start = int(sys.argv[6]) if len(sys.argv) > 6 else 0
caps = caps.split('|')
os.makedirs(out, exist_ok=True)
S = 300  # 최종 크기
for i, cap in enumerate(caps):
    art = Image.open(os.path.join(src, f'{i}.png')).convert('RGBA')
    canvas = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    # 그림은 아래쪽 78% 안에 가운데
    box_w, box_h = int(S * 0.94), int(S * 0.76)
    s = min(box_w / art.width, box_h / art.height)
    a = art.resize((max(1, int(art.width * s)), max(1, int(art.height * s))), Image.LANCZOS)
    canvas.alpha_composite(a, ((S - a.width) // 2, S - a.height - 2))
    # 문구: 위쪽, 넓이에 맞춰 글자 크기
    d = ImageDraw.Draw(canvas)
    size = 54
    while size > 26:
        f = ImageFont.truetype(font, size)
        l, t, r, b = d.textbbox((0, 0), cap, font=f, stroke_width=7)
        if r - l <= S - 16:
            break
        size -= 2
    x = (S - (r - l)) // 2 - l
    y = 6 - t
    d.text((x, y), cap, font=f, fill=color, stroke_width=7, stroke_fill='white')
    canvas.save(os.path.join(out, f'{start + i}.png'), optimize=True)
print(out, len(caps))

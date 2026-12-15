"""마젠타(#FF00FF) 배경 그림 → 배경 빼고 격자 칸마다 잘라 투명 PNG 로 (캐릭터 2x2 · 이모티콘 3x3)
사용법: python3 scripts/art/slice.py <원본.png> <열> <행> <내보낼 폴더> <긴 변 픽셀> [바닥맞춤]
바닥맞춤(1)이면 칸마다 같은 높이 캔버스에 발을 바닥에 맞춰 놓는다(걷기 애니메이션이 흔들리지 않게)."""
import sys, os
import numpy as np
from scipy import ndimage
from PIL import Image

src, cols, rows, out, size = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], int(sys.argv[5])
ground = len(sys.argv) > 6 and sys.argv[6] == '1'
os.makedirs(out, exist_ok=True)
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
# 마젠타와의 거리 → 투명도 (90 안은 완전 투명, 170 밖은 불투명)
d = np.sqrt((255 - r) ** 2 + g ** 2 + (255 - b) ** 2)
a = np.clip((d - 90) / 80, 0, 1)
# 가장자리 번짐 빼기: c = (c - (1-a)·key) / a
key = np.array([255, 0, 255], np.float32)
with np.errstate(divide='ignore', invalid='ignore'):
    rgb = (im - (1 - a)[..., None] * key) / np.maximum(a, 1e-3)[..., None]
rgb = np.clip(np.where(a[..., None] > 0, rgb, 0), 0, 255)
rgba = np.dstack([rgb, a * 255]).astype(np.uint8)
H, W = a.shape
cells = []
for j in range(rows):
    for i in range(cols):
        x0, x1 = W * i // cols, W * (i + 1) // cols
        y0, y1 = H * j // rows, H * (j + 1) // rows
        c = rgba[y0:y1, x0:x1].copy()
        al = c[..., 3] > 24
        # 옆 칸 그림이 넘어온 조각 버리기: 칸 경계에 닿은 덩어리 중 가장 큰 덩어리의 25% 보다 작은 것
        lab, n = ndimage.label(ndimage.binary_dilation(al, iterations=3))
        if n > 1:
            sizes = ndimage.sum(al, lab, range(1, n + 1))
            big = sizes.max()
            edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
            for k in range(1, n + 1):
                if (k in edge and sizes[k - 1] < big * 0.25) or sizes[k - 1] < big * 0.004:
                    c[lab == k] = 0
            al = c[..., 3] > 24
        ys, xs = np.where(al)
        if not len(ys):
            continue
        cells.append(Image.fromarray(c[ys.min():ys.max() + 1, xs.min():xs.max() + 1]))
if ground:
    # 모든 칸을 같은 비율로 줄여 같은 크기 캔버스 아래 가운데에
    h = max(c.height for c in cells); w = max(c.width for c in cells)
    s = size / max(h, w)
    cw, ch = round(w * s), round(h * s)
    for n, c in enumerate(cells):
        c = c.resize((max(1, round(c.width * s)), max(1, round(c.height * s))), Image.LANCZOS)
        cv = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
        cv.paste(c, ((cw - c.width) // 2, ch - c.height), c)
        cv.save(os.path.join(out, f'{n}.png'), optimize=True)
else:
    for n, c in enumerate(cells):
        s = size / max(c.width, c.height)
        c = c.resize((max(1, round(c.width * s)), max(1, round(c.height * s))), Image.LANCZOS)
        c.save(os.path.join(out, f'{n}.png'), optimize=True)
print(out, len(cells))

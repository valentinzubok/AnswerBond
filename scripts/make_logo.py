"""Draws assets/logo.png (512x512): an agent's answer bubble sealed by a gold bond coin.
Run: python3 scripts/make_logo.py"""

from pathlib import Path

from PIL import Image, ImageDraw

S = 4  # supersample, then downscale for smooth edges
W = 512 * S
img = Image.new("RGBA", (W, W), (0, 0, 0, 0))

bg = Image.new("RGBA", (W, W))
bd = ImageDraw.Draw(bg)
for y in range(W):
    t = y / W
    bd.line([(0, y), (W, y)], fill=(int(22 - 10 * t), int(32 - 14 * t), int(46 - 20 * t), 255))
mask = Image.new("L", (W, W), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, W - 1, W - 1], radius=110 * S, fill=255)
img.paste(bg, (0, 0), mask)
d = ImageDraw.Draw(img)

# the answer bubble with its tail
d.rounded_rectangle([70 * S, 92 * S, 400 * S, 318 * S], radius=46 * S, fill=(236, 241, 247, 255))
d.polygon([(120 * S, 300 * S), (110 * S, 392 * S), (196 * S, 316 * S)], fill=(236, 241, 247, 255))
for i, w in enumerate((250, 210, 150)):
    y = (142 + i * 50) * S
    d.rounded_rectangle(
        [112 * S, y, (112 + w) * S, y + 24 * S], radius=12 * S, fill=(150, 168, 190, 255)
    )

# the bond coin, overlapping the bubble's corner
cx, cy, r = 352 * S, 352 * S, 104 * S
d.ellipse(
    [cx - r - 10 * S, cy - r - 10 * S, cx + r + 10 * S, cy + r + 10 * S], fill=(16, 22, 30, 255)
)
d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(245, 185, 66, 255))
d.ellipse(
    [cx - r + 16 * S, cy - r + 16 * S, cx + r - 16 * S, cy + r - 16 * S],
    outline=(160, 108, 20, 255),
    width=8 * S,
)
# a check mark on the coin: the answer stands until a source contradicts it
d.line(
    [(cx - 46 * S, cy + 2 * S), (cx - 12 * S, cy + 36 * S), (cx + 50 * S, cy - 34 * S)],
    fill=(40, 28, 6, 255),
    width=22 * S,
    joint="curve",
)

out = img.resize((512, 512), Image.LANCZOS)
root = Path(__file__).resolve().parents[1]
out.save(root / "assets" / "logo.png")
out.save(root / "web" / "public" / "logo.png")
print("wrote assets/logo.png and web/public/logo.png")

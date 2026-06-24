"""Generate GitHub Social Preview (1280x640) for the imgTest repo.

Output: docs/assets/social-preview.png
"""
from __future__ import annotations
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont


OUT = Path(__file__).resolve().parent.parent / "docs" / "assets" / "social-preview.png"
OUT.parent.mkdir(parents=True, exist_ok=True)

W, H = 1280, 640
# Brand palette (slate-800 → blue-400)
BG = (15, 23, 42)           # slate-900
ACCENT = (96, 165, 250)     # blue-400
MUTED = (148, 163, 184)     # slate-400
TEXT = (248, 250, 252)      # slate-50

img = Image.new("RGB", (W, H), BG)
draw = ImageDraw.Draw(img)

# Soft radial highlight (top-left) to give some depth
for r in range(800, 0, -20):
    alpha = int(40 * (1 - r / 800))
    color = (ACCENT[0], ACCENT[1], ACCENT[2])
    # Draw concentric circles with diminishing alpha via blend to BG
    draw.ellipse(
        [-200 + (800 - r) // 2, -200 + (800 - r) // 2,
         200 + (800 - r) // 2 + r, 200 + (800 - r) // 2 + r],
        outline=None, fill=None,
    )
# (Above loop is a no-op since fill=None; we use a simple rectangle gradient instead.)
# Cheap gradient: horizontal bands
for y in range(H):
    t = y / H
    r = int(BG[0] * (1 - t * 0.3) + ACCENT[0] * (t * 0.05))
    g = int(BG[1] * (1 - t * 0.3) + ACCENT[1] * (t * 0.05))
    b = int(BG[2] * (1 - t * 0.1) + ACCENT[2] * (t * 0.05))
    draw.line([(0, y), (W, y)], fill=(r, g, b))

# Try to find a reasonable font; fall back to default
def find_font(size: int) -> ImageFont.ImageFont:
    candidates = [
        r"C:\Windows\Fonts\segoeuib.ttf",   # Segoe UI Bold
        r"C:\Windows\Fonts\segoeui.ttf",    # Segoe UI
        r"C:\Windows\Fonts\arial.ttf",
        r"C:\Windows\Fonts\msyh.ttc",       # Microsoft YaHei
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
    ]
    for p in candidates:
        try:
            return ImageFont.truetype(p, size)
        except OSError:
            continue
    return ImageFont.load_default()

title_font = find_font(76)
subtitle_font = find_font(36)
tag_font = find_font(28)


def text_w(s: str, font: ImageFont.ImageFont) -> int:
    bbox = draw.textbbox((0, 0), s, font=font)
    return bbox[2] - bbox[0]


def draw_centered(s: str, y: int, font: ImageFont.ImageFont, fill: tuple[int, int, int]) -> None:
    w = text_w(s, font)
    draw.text(((W - w) // 2, y), s, font=font, fill=fill)


# Logo mark (left side): a stylized "GT" inside a rounded square
mark_size = 160
mark_x, mark_y = 80, (H - mark_size) // 2
draw.rounded_rectangle(
    [mark_x, mark_y, mark_x + mark_size, mark_y + mark_size],
    radius=32,
    fill=ACCENT,
)
mark_font = find_font(96)
mark_label = "GT"
mw = text_w(mark_label, mark_font)
mh = draw.textbbox((0, 0), mark_label, font=mark_font)
draw.text(
    (mark_x + (mark_size - mw) // 2, mark_y + (mark_size - (mh[3] - mh[1])) // 2 - 6),
    mark_label, font=mark_font, fill=BG,
)

# Title (centered)
draw_centered("批量图片生成 · imgTest", 200, title_font, TEXT)

# Subtitle
draw_centered("GPT-IMAGE-2 批量出图 · 结构化 Prompt · PWA 控制台", 300, subtitle_font, MUTED)

# Tag chips at bottom
tags = ["Python", "FastAPI", "Svelte 5", "PWA", "WebSocket", "Cron"]
x = (W - (sum(text_w(t + "   ", tag_font) for t in tags))) // 2
y = 460
for t in tags:
    w = text_w(t, tag_font)
    pad = 18
    box = [x - pad, y - 8, x + w + pad, y + 40]
    draw.rounded_rectangle(box, radius=18, outline=ACCENT, width=2)
    draw.text((x, y), t, font=tag_font, fill=TEXT)
    x += w + pad * 2 + 12

img.save(OUT, format="PNG", optimize=True)
print(f"Wrote {OUT} ({W}x{H})")

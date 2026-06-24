"""Generate logo SVG + multi-size PNGs + favicon.

Outputs:
  docs/assets/logo.svg
  docs/assets/favicon.ico        (32x32)
  frontend/public/favicon.ico    (32x32)
  frontend/public/icons/icon-192.png
  frontend/public/icons/icon-512.png
  frontend/public/icons/icon-maskable-512.png
"""
from __future__ import annotations
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "docs" / "assets"
FRONTEND_ICONS = ROOT / "frontend" / "public" / "icons"
FRONTEND_PUBLIC = ROOT / "frontend" / "public"
ASSETS.mkdir(parents=True, exist_ok=True)
FRONTEND_ICONS.mkdir(parents=True, exist_ok=True)


# Brand palette
BG = (15, 23, 42)            # slate-900
ACCENT = (96, 165, 250)      # blue-400
ACCENT_DARK = (37, 99, 235)  # blue-600


# --- SVG logo ------------------------------------------------------------
LOGO_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" role="img" aria-label="imgTest logo">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#60a5fa"/>
      <stop offset="100%" stop-color="#2563eb"/>
    </linearGradient>
  </defs>
  <rect x="8" y="8" width="240" height="240" rx="48" fill="url(#g)"/>
  <!-- Two overlapping "image" frames to evoke a gallery -->
  <rect x="60" y="60" width="120" height="120" rx="16" fill="none" stroke="#0f172a" stroke-width="10"/>
  <rect x="80" y="80" width="120" height="120" rx="16" fill="none" stroke="#0f172a" stroke-width="10" opacity="0.7"/>
  <circle cx="108" cy="108" r="10" fill="#0f172a"/>
  <path d="M88 168 L120 132 L148 156 L180 124" stroke="#0f172a" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
</svg>
"""
(ASSETS / "logo.svg").write_text(LOGO_SVG, encoding="utf-8")
print(f"Wrote {ASSETS / 'logo.svg'}")


# --- PNG generation ------------------------------------------------------
def render_png(size: int, maskable: bool = False) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    # Maskable requires ~10% safe inset; we use full bleed but a smaller mark.
    inset = int(size * 0.10) if maskable else 0
    radius = int(size * 0.18)
    # Rounded square
    draw.rounded_rectangle(
        [inset, inset, size - inset, size - inset],
        radius=radius,
        fill=ACCENT,
    )
    # Inner mark: two overlapping frames
    s = size - inset * 2
    f1_x = inset + int(s * 0.20)
    f1_y = inset + int(s * 0.20)
    f_w = int(s * 0.45)
    stroke = max(2, int(s * 0.06))
    draw.rounded_rectangle(
        [f1_x, f1_y, f1_x + f_w, f1_y + f_w],
        radius=int(f_w * 0.10),
        outline=BG, width=stroke,
    )
    f2_x = inset + int(s * 0.35)
    f2_y = inset + int(s * 0.35)
    draw.rounded_rectangle(
        [f2_x, f2_y, f2_x + f_w, f2_y + f_w],
        radius=int(f_w * 0.10),
        outline=BG, width=stroke,
    )
    # Sun in the back frame
    cx = f1_x + int(f_w * 0.30)
    cy = f1_y + int(f_w * 0.30)
    r = max(2, int(f_w * 0.10))
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=BG)
    # Mountain path in the front frame
    path_pts = [
        (f2_x + int(f_w * 0.10), f2_y + int(f_w * 0.80)),
        (f2_x + int(f_w * 0.30), f2_y + int(f_w * 0.50)),
        (f2_x + int(f_w * 0.45), f2_y + int(f_w * 0.70)),
        (f2_x + int(f_w * 0.60), f2_y + int(f_w * 0.45)),
        (f2_x + int(f_w * 0.85), f2_y + int(f_w * 0.80)),
    ]
    draw.line(path_pts, fill=BG, width=stroke, joint="curve")
    return img


# PNG icons
for size, maskable in [(192, False), (512, False), (512, True)]:
    fname = "icon-maskable-512.png" if maskable else f"icon-{size}.png"
    img = render_png(size, maskable=maskable)
    img.save(FRONTEND_ICONS / fname, format="PNG", optimize=True)
    print(f"Wrote {FRONTEND_ICONS / fname}")

# Favicon (32x32 ICO)
favicon = render_png(64)  # 64 keeps edges crisp at 32
favicon_32 = favicon.resize((32, 32), Image.LANCZOS)
favicon_32.save(FRONTEND_PUBLIC / "favicon.ico", format="ICO", sizes=[(32, 32)])
(ASSETS / "favicon.ico").write_bytes((FRONTEND_PUBLIC / "favicon.ico").read_bytes())
print(f"Wrote {FRONTEND_PUBLIC / 'favicon.ico'}")
print(f"Wrote {ASSETS / 'favicon.ico'}")

# README preview images (placeholder - real screenshots can replace these)
# 1440x900 desktop preview
preview_bg = Image.new("RGB", (1440, 900), (248, 250, 252))
draw = ImageDraw.Draw(preview_bg)
draw.rectangle([0, 0, 1440, 64], fill=(30, 41, 59))
draw.text((24, 20), "批量图片生成控制台", font=ImageFont.load_default(), fill=(248, 250, 252))
draw.text((24, 80), "提示词", font=ImageFont.load_default(), fill=(15, 23, 42))
draw.rounded_rectangle([24, 120, 480, 240], radius=12, fill=(255, 255, 255), outline=(226, 232, 240), width=1)
draw.rounded_rectangle([24, 260, 480, 460], radius=12, fill=(255, 255, 255), outline=(226, 232, 240), width=1)
draw.rounded_rectangle([24, 480, 480, 560], radius=12, fill=(37, 99, 235))
draw.text((180, 510), "开始生成", font=ImageFont.load_default(), fill=(255, 255, 255))
# Gallery grid
for i in range(10):
    col = i % 5
    row = i // 5
    x = 520 + col * 180
    y = 120 + row * 220
    draw.rounded_rectangle([x, y, x + 160, y + 200], radius=8, fill=(226, 232, 240))
preview_bg.save(ASSETS / "preview-desktop.png", format="PNG", optimize=True)
print(f"Wrote {ASSETS / 'preview-desktop.png'}")

# 375x812 mobile preview (iPhone X-ish)
mobile = Image.new("RGB", (375, 812), (248, 250, 252))
m = ImageDraw.Draw(mobile)
m.rectangle([0, 0, 375, 56], fill=(30, 41, 59))
m.text((16, 20), "imgTest", font=ImageFont.load_default(), fill=(248, 250, 252))
for i in range(4):
    col = i % 2
    row = i // 2
    x = 16 + col * 180
    y = 80 + row * 200
    m.rounded_rectangle([x, y, x + 160, y + 180], radius=8, fill=(226, 232, 240))
# Bottom tab bar
m.rectangle([0, 720, 375, 812], fill=(255, 255, 255))
for i in range(4):
    m.text((50 + i * 90, 750), ["配置", "队列", "画廊", "日志"][i], font=ImageFont.load_default(), fill=(100, 116, 139))
mobile.save(ASSETS / "preview-mobile.png", format="PNG", optimize=True)
print(f"Wrote {ASSETS / 'preview-mobile.png'}")

"""Build the 3x3 portrait hero matrix with a JSON snippet at the center."""
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path

CURATED = Path("docs/assets/curated")
OUT = Path("docs/assets/hero-matrix.png")
CELL = 360          # px per cell
GAP = 8             # px between cells

# 9 slots: indices 0,1,2 / 3,4,5 / 6,7,8 — center=4 reserved for the JSON snippet
portrait_files = sorted(p for p in CURATED.glob("portrait-*.png"))[:8]
assert len(portrait_files) == 8, f"need 8 portraits, found {len(portrait_files)}"

W = CELL * 3 + GAP * 2
H = CELL * 3 + GAP * 2
canvas = Image.new("RGB", (W, H), (24, 24, 27))  # zinc-900

slot_order = [0, 1, 2, 3, 5, 6, 7, 8]            # skip center (slot 4)
for slot, pf in zip(slot_order, portrait_files):
    r, c = divmod(slot, 3)
    im = Image.open(pf).convert("RGB")
    im = im.resize((CELL, CELL), Image.LANCZOS)
    canvas.paste(im, (c * (CELL + GAP), r * (CELL + GAP)))

# Center cell: JSON snippet on dark background
center = Image.new("RGB", (CELL, CELL), (39, 39, 42))  # zinc-800
draw = ImageDraw.Draw(center)
# Try a few common monospaced fonts; fall back to default if none available.
font = None
for name in ("consola.ttf", "Consolas.ttf", "DejaVuSansMono.ttf",
             "Menlo.ttc", "Courier New.ttf", "cour.ttf"):
    try:
        font = ImageFont.truetype(name, 16)
        break
    except OSError:
        continue
if font is None:
    font = ImageFont.load_default()

snippet = (
    '{\n'
    '  "identity_lock": {\n'
    '    "input_fidelity": "high",\n'
    '    "face_consistency": "strict"\n'
    '  },\n'
    '  "scene_pack":  "golden_hour",\n'
    '  "lighting":    "85mm_natural"\n'
    '}'
)
draw.multiline_text((24, 24), snippet, fill=(228, 228, 231), font=font, spacing=6)
canvas.paste(center, (CELL + GAP, CELL + GAP))

OUT.parent.mkdir(parents=True, exist_ok=True)
canvas.save(OUT, "PNG", optimize=True)
print(f"wrote {OUT} ({OUT.stat().st_size // 1024} KB, {W}x{H})")

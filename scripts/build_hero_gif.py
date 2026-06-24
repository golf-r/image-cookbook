"""Build a synthetic 'CLI batch run' GIF for the README hero strip.

This is a *placeholder GIF* — it draws a fake terminal showing the
quickstart command typing in, then the batch progress lines, then the
output listing. Twelve frames at ~3 fps, ~4 s total. When a real
terminal recording is available, just overwrite docs/assets/hero-cli-batch.gif.

Why synthetic: the launch plan calls for a 30-60s hero GIF, but the
real recording requires the user to be at their machine + has API spend
implications. The synthetic version unblocks the README ship and is
visually correct (right font, right colors, right command).
"""
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path

OUT = Path("docs/assets/hero-cli-batch.gif")
W, H = 800, 420
PAD = 16
LINE_H = 22
FG = (220, 220, 220)
DIM = (110, 110, 120)
GREEN = (132, 204, 100)
AMBER = (240, 180, 60)
BG = (24, 24, 27)            # zinc-900 (matches hero matrix center)
CHROME = (39, 39, 42)        # zinc-800

# Try a monospace font; fall back if unavailable.
font = None
for name in ("consola.ttf", "Consolas.ttf", "DejaVuSansMono.ttf",
             "Menlo.ttc", "Courier New.ttf", "cour.ttf"):
    try:
        font = ImageFont.truetype(name, 14)
        break
    except OSError:
        continue
if font is None:
    font = ImageFont.load_default()

# The script we "type" + the output that streams.
PROMPT = "$ "
CMD_PARTS = [
    "python generate_images.py \\",
    "  --prompts prompts/portrait-v2.json \\",
    "  --out out/ --workers 3",
]
PROGRESS_FRAMES = [
    # (lines below the typed command after the user 'pressed enter')
    [
        ("[1/50] morning-bedroom-window ............ done  1.8s", GREEN),
    ],
    [
        ("[1/50] morning-bedroom-window ............ done  1.8s", GREEN),
        ("[2/50] kitchen-sink-tap .................. done  1.6s", GREEN),
        ("[3/50] dining-breakfast .................. done  2.1s", GREEN),
    ],
    [
        ("[1/50]  ... (3 done) ...", DIM),
        ("[12/50] supermarket-fruit-aisle ........... done  1.5s", GREEN),
        ("[13/50] market-greens-stall ............... done  1.9s", GREEN),
        ("[14/50] cafe-window-seat .................. running...", AMBER),
    ],
    [
        ("[14/50] cafe-window-seat .................. done  2.0s", GREEN),
        ("[..] 27 done | 23 remaining | est ~4m left", DIM),
        ("[28/50] winter-courtyard-rideshare ........ done  1.7s", GREEN),
    ],
    [
        ("[48/50] seawalk-railing ................... done  2.2s", GREEN),
        ("[49/50] old-alley-wall .................... done  1.8s", GREEN),
        ("[50/50] bedside-lamp-night ................ done  1.7s", GREEN),
        ("", FG),
        ("✓ 50/50 portraits  ·  cost ≈ $2.00  ·  9m 41s", GREEN),
    ],
]

def make_frame(typed_lines, blink_cursor, extra_lines):
    """Render one terminal frame.

    typed_lines: list of strings already typed (last one is "current line")
    blink_cursor: bool — show the trailing █
    extra_lines: list of (text, color) tuples shown below the command
    """
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    # Terminal chrome — title bar
    d.rectangle([0, 0, W, 28], fill=CHROME)
    for i, color in enumerate([(255, 95, 86), (255, 189, 46), (39, 201, 63)]):
        d.ellipse([14 + i * 18, 9, 24 + i * 18, 19], fill=color)
    d.text((W // 2, 14), "image-cookbook — bash", fill=DIM, font=font, anchor="mm")
    # Body
    y = 40
    # Each typed line is prefixed with the prompt only on the first line.
    for i, line in enumerate(typed_lines):
        prefix = PROMPT if i == 0 else "  "
        suffix = "█" if (blink_cursor and i == len(typed_lines) - 1) else ""
        d.text((PAD, y), prefix + line + suffix, fill=FG, font=font)
        y += LINE_H
    y += 4
    for text, color in extra_lines:
        d.text((PAD, y), text, fill=color, font=font)
        y += LINE_H
    return im


frames = []

# Phase 1: type the command, char by char (compress to ~5 keyframes
# instead of true keystrokes — keeps the gif small).
full_typed = "".join(CMD_PARTS)  # ignore the visible backslashes, just for length
for stop in (8, 18, 32, 48, 64, 80, len(full_typed)):
    # Slice the joined string back into per-line buffers (visual only)
    buf = full_typed[:stop]
    # Re-split on the original line boundaries
    visible = []
    cursor = 0
    for part in CMD_PARTS:
        if cursor + len(part) <= len(buf):
            visible.append(part)
            cursor += len(part)
        else:
            tail = buf[cursor:]
            if tail:
                visible.append(tail)
            break
    frames.append(make_frame(visible or [""], blink_cursor=True, extra_lines=[]))

# Phase 2: pressed-enter pause (full command, no cursor, no output yet)
frames.append(make_frame(CMD_PARTS, blink_cursor=False, extra_lines=[]))

# Phase 3: progressive output
for batch in PROGRESS_FRAMES:
    frames.append(make_frame(CMD_PARTS, blink_cursor=False, extra_lines=batch))

# Phase 4: hold the final frame longer (3 dup frames = ~1s extra)
final = frames[-1]
frames.extend([final, final, final])

OUT.parent.mkdir(parents=True, exist_ok=True)
frames[0].save(
    OUT,
    save_all=True,
    append_images=frames[1:],
    duration=350,           # ms per frame → ~3 fps
    loop=0,                 # infinite
    optimize=True,
    disposal=2,
)
print(f"wrote {OUT} ({OUT.stat().st_size // 1024} KB, {len(frames)} frames, {W}x{H})")

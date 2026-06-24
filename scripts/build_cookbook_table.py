"""Build the README cookbook table from the v2 prompt set + matching output images."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from PIL import Image

PROMPTS = Path("artifacts/prompts/prompts.shots.generated.gpt-img2.woman-portrait.v2.json")
THUMBS = Path("docs/assets/cookbook")
DEFAULT_SRC = Path("06233/images")

# Keywords to scan the (Chinese) prompt body for a lighting cue.
LIGHTING_KEYWORDS = [
    ("golden hour",   r"golden.?hour|金色|黄昏|傍晚"),
    ("blue hour",     r"blue.?hour|蓝调|晨昏"),
    ("window light",  r"窗(光|边|户)|window.?light"),
    ("overcast",      r"阴天|overcast|cloudy"),
    ("night",         r"夜(晚|景|色)|night|路灯"),
    ("backlight",     r"逆光|backlight|轮廓光"),
    ("studio",        r"影棚|studio"),
    ("natural",       r"自然光|natural.?light|日光"),
    ("fluorescent",   r"日光灯|荧光灯|超市|地铁|便利店"),
]

TEMPLATE_PREFIX = "{character_profile}{style_profile}"


def detect_lighting(prompt_text: str) -> str:
    """Return the first matching lighting label, or '—' if none."""
    for label, pat in LIGHTING_KEYWORDS:
        if re.search(pat, prompt_text, re.IGNORECASE):
            return label
    return "—"


def scene_from_filename(name: str) -> str:
    """`017_bookstore-shelf.png` → 'bookstore shelf'."""
    stem = Path(name).stem
    if "_" in stem:
        _, slug = stem.split("_", 1)
        return slug.replace("-", " ")
    return stem


def summarize_prompt(text: str, n: int = 60) -> str:
    body = text
    if body.startswith(TEMPLATE_PREFIX):
        body = body[len(TEMPLATE_PREFIX):]
    body = re.sub(r"\s+", " ", body).strip()
    body = body.replace("|", "/")
    if len(body) > n:
        body = body[:n].rstrip() + "…"
    return body


def main(src_dir: Path) -> int:
    THUMBS.mkdir(parents=True, exist_ok=True)
    data = json.loads(PROMPTS.read_text(encoding="utf-8"))
    shots = data.get("shots") or []
    if not shots:
        print(f"ERROR: no 'shots' array in {PROMPTS}", file=sys.stderr)
        return 1

    # Index source images by 3-digit id prefix for O(1) lookup.
    images_by_id: dict[str, Path] = {}
    if src_dir.exists():
        for p in src_dir.glob("*.png"):
            m = re.match(r"^(\d{3})_", p.name)
            if m:
                images_by_id[m.group(1)] = p
        for p in src_dir.glob("*.jpg"):
            m = re.match(r"^(\d{3})_", p.name)
            if m and m.group(1) not in images_by_id:
                images_by_id[m.group(1)] = p

    rows: list[str] = []
    missing = 0
    for shot in shots:
        sid = str(shot.get("id", "")).zfill(3)
        prompt_text = shot.get("prompt", "")
        src = images_by_id.get(sid)

        thumb_md = "—"
        scene = "—"
        if src is not None:
            thumb_path = THUMBS / f"thumb-{sid}.jpg"
            im = Image.open(src).convert("RGB")
            im.thumbnail((180, 180))
            im.save(thumb_path, "JPEG", quality=70, optimize=True)
            thumb_md = f"![{sid}](docs/assets/cookbook/thumb-{sid}.jpg)"
            scene = scene_from_filename(src.name)
        else:
            missing += 1

        rows.append(
            f"| {sid} | {thumb_md} | {scene[:32]} | {detect_lighting(prompt_text)} | "
            f"{summarize_prompt(prompt_text)} |"
        )

    if missing:
        print(f"warning: {missing}/50 shots had no matching image in {src_dir}",
              file=sys.stderr)

    table = (
        "<details>\n"
        "<summary><b>Click to expand the 50-prompt cookbook table</b></summary>\n\n"
        "| # | preview | scene | lighting | prompt summary |\n"
        "|---|---|---|---|---|\n"
        + "\n".join(rows)
        + "\n\n</details>\n"
    )
    # Force UTF-8 on stdout (Windows default cp936/cp1252 mangles CJK).
    try:
        sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    except Exception:
        pass
    sys.stdout.write(table)
    return 0


if __name__ == "__main__":
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SRC
    sys.exit(main(src))

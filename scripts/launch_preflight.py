"""Pre-flight checker for launch day.

Runs a battery of checks against the working tree + the live Vercel demo
(if a URL is supplied) so you don't discover at 11:01 EST that the README
has a YOURNAME left in it.

Usage:
    python scripts/launch_preflight.py                          # static checks only
    python scripts/launch_preflight.py --demo https://...       # + live demo smoke
    python scripts/launch_preflight.py --pin-demo https://...   # replace placeholders in-place

Exit code 0 = all green; nonzero = at least one check failed (details printed).
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import urllib.request
import urllib.error
from pathlib import Path

# Ensure stdout can render the check marks below regardless of the
# console codepage (Windows defaults to cp936/GBK when stdout is a tty).
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

# ---- File location constants. Adjust if the layout changes. ----
README = Path("README.md")
ZH_README = Path("README.zh-CN.md")
LAUNCH_DIR = Path("docs/launch")
LAUNCH_FILES = sorted(LAUNCH_DIR.glob("*.md"))
LICENSE_FILE = Path("LICENSE")
CONTRIB_FILE = Path("CONTRIBUTING.md")
CI_FILE = Path(".github/workflows/ci.yml")
HERO_MATRIX = Path("docs/assets/hero-matrix.png")
HERO_GIF = Path("docs/assets/hero-cli-batch.gif")
METHOD_SVG = Path("docs/assets/method-anatomy.svg")
ARCH_SVG = Path("docs/assets/architecture.svg")
COOKBOOK_THUMBS_DIR = Path("docs/assets/cookbook")
VERCEL_JSON = Path("vercel.json")

# Strings that MUST be replaced before launch.
PLACEHOLDER_LITERALS = [
    "YOURNAME",
    "YOUR-VERCEL-URL",
    "your-real-vercel-url",
    "your-real.vercel.app",
    "BODY_PLACEHOLDER",
    "HERO_MATRIX_PLACEHOLDER",
    "HERO_GIF_PLACEHOLDER",
    "COOKBOOK_TABLE_PLACEHOLDER",
    "METHOD_DIAGRAM_PLACEHOLDER",
    "ARCHITECTURE_DIAGRAM_PLACEHOLDER",
]

# The pre-launch demo URL we used as a placeholder in README.
PRELAUNCH_DEMO = "https://cookbook.imgtest.dev"

# Files we expect to be modified by --pin-demo. vercel-deploy.md is
# intentionally excluded: it's the runbook itself and contains
# placeholder commands like `DEMO=https://your-real-vercel-url.vercel.app`
# that need to stay literal so the next operator can read the
# instructions.
DEMO_FILES = [
    p for p in [README] + LAUNCH_FILES
    if p.name != "vercel-deploy.md"
]


# ---- Check primitives ------------------------------------------------

class Check:
    def __init__(self, name: str):
        self.name = name
        self.ok: bool | None = None
        self.detail: str = ""

    def pass_(self, detail: str = ""):
        self.ok, self.detail = True, detail

    def fail(self, detail: str):
        self.ok, self.detail = False, detail

    def render(self) -> str:
        mark = "✓" if self.ok else "✗"
        return f"  [{mark}] {self.name}" + (f"  — {self.detail}" if self.detail else "")


def run(checks: list[Check], skip_demo: bool, demo_url: str | None):
    # ---- File existence ----
    for p in [
        README, ZH_README, LICENSE_FILE, CONTRIB_FILE,
        HERO_MATRIX, HERO_GIF, METHOD_SVG, ARCH_SVG,
        VERCEL_JSON, COOKBOOK_THUMBS_DIR,
    ]:
        c = Check(f"exists: {p}")
        if p.exists():
            c.pass_()
        else:
            c.fail(f"missing — required for launch")
        checks.append(c)

    # ---- Placeholder sweep ----
    c = Check("README has zero placeholder strings left")
    if README.exists():
        leftover = [tok for tok in PLACEHOLDER_LITERALS if tok in README.read_text(encoding="utf-8")]
        # Also flag pre-launch demo URL — it MUST be replaced once we have a real one
        if PRELAUNCH_DEMO in README.read_text(encoding="utf-8"):
            leftover.append(PRELAUNCH_DEMO)
        if leftover:
            c.fail(f"found: {leftover}")
        else:
            c.pass_()
    else:
        c.fail("README missing")
    checks.append(c)

    c = Check("launch drafts have zero placeholder strings left")
    # vercel-deploy.md is the runbook for the operator; its
    # placeholders are intentional teaching text, so exclude it.
    drafts = [f for f in LAUNCH_FILES if f.name != "vercel-deploy.md"]
    if drafts:
        leftover_per_file: dict[str, list[str]] = {}
        for f in drafts:
            body = f.read_text(encoding="utf-8")
            hits = [tok for tok in PLACEHOLDER_LITERALS if tok in body]
            if hits:
                leftover_per_file[str(f)] = hits
        if leftover_per_file:
            c.fail(json.dumps(leftover_per_file, ensure_ascii=False))
        else:
            c.pass_()
    else:
        c.fail("no launch/ markdown files found")
    checks.append(c)

    # ---- Cookbook thumbnails coverage ----
    c = Check("cookbook has 50 thumbnails")
    n = len(list(COOKBOOK_THUMBS_DIR.glob("thumb-*.jpg")))
    if n == 50:
        c.pass_(f"{n}/50")
    else:
        c.fail(f"{n}/50 — re-run scripts/build_cookbook_table.py")
    checks.append(c)

    # ---- 8 curated portraits ----
    curated = Path("docs/assets/curated")
    c = Check("8 curated portraits present")
    found = sorted(curated.glob("portrait-*.png"))
    if len(found) == 8:
        c.pass_("8/8 — note: may still be placeholders; replace before launch for hero matrix")
    else:
        c.fail(f"{len(found)}/8")
    checks.append(c)

    # ---- Title length — Show HN ----
    show_hn = LAUNCH_DIR / "show-hn.md"
    c = Check("Show HN titles all ≤ 80 chars (HN limit)")
    if show_hn.exists():
        lines = show_hn.read_text(encoding="utf-8").splitlines()
        titles = [l for l in lines if re.match(r"^\d+\.\s+Show HN:", l)]
        overlong = [(t, len(re.sub(r"^\d+\.\s*", "", t))) for t in titles
                    if len(re.sub(r"^\d+\.\s*", "", t)) > 80]
        if not titles:
            c.fail("couldn't find any 'N. Show HN:' titles")
        elif overlong:
            c.fail(f"{len(overlong)} title(s) over 80 chars: {overlong}")
        else:
            c.pass_(f"all {len(titles)} ≤ 80")
    else:
        c.fail("show-hn.md missing")
    checks.append(c)

    # ---- Twitter post length ----
    twitter = LAUNCH_DIR / "twitter-thread.md"
    c = Check("Twitter posts all ≤ 280 chars")
    if twitter.exists():
        body = twitter.read_text(encoding="utf-8")
        # Skip the controller-only playbook at the bottom.
        body = body.split("\n---\n")[0]
        # Split into posts. Body of each post = lines after the heading,
        # before the next '## Post N' OR a '**Attach:**' note.
        sections = re.split(r"^## Post \d+\s+\([^)]+\)$", body, flags=re.MULTILINE)[1:]
        bad = []
        for i, sec in enumerate(sections, 1):
            tweet = re.split(r"^\*\*Attach:\*\*", sec, flags=re.MULTILINE)[0].strip()
            if len(tweet) > 280:
                bad.append((i, len(tweet)))
        if not sections:
            c.fail("couldn't parse Post sections")
        elif bad:
            c.fail(f"posts over 280: {bad}")
        else:
            c.pass_(f"{len(sections)} posts, max OK")
    else:
        c.fail("twitter-thread.md missing")
    checks.append(c)

    # ---- vercel.json parseable ----
    c = Check("vercel.json parses as JSON")
    if VERCEL_JSON.exists():
        try:
            json.loads(VERCEL_JSON.read_text(encoding="utf-8"))
            c.pass_()
        except json.JSONDecodeError as e:
            c.fail(str(e))
    else:
        c.fail("missing")
    checks.append(c)

    # ---- No leaked API key strings anywhere committed ----
    c = Check("no sk-proj-/sk-svcacct- key prefixes in tracked files")
    try:
        r = subprocess.run(
            ["git", "grep", "-IPn", r"sk-(proj|svcacct)-"],
            check=False, capture_output=True, text=True, encoding="utf-8",
        )
        # git grep exits 1 when no matches — that's the success case.
        if r.returncode == 1:
            c.pass_()
        elif r.returncode == 0:
            c.fail(f"matches:\n{r.stdout[:600]}")
        else:
            c.fail(f"git grep returned {r.returncode}: {r.stderr[:200]}")
    except FileNotFoundError:
        c.fail("git not on PATH")
    checks.append(c)

    # ---- Working tree clean (no uncommitted README edits etc) ----
    c = Check("working tree has no staged or unstaged changes to launch-critical files")
    try:
        critical = [str(p) for p in [README, ZH_README] + LAUNCH_FILES + [VERCEL_JSON]]
        r = subprocess.run(
            ["git", "status", "--porcelain"] + critical,
            check=False, capture_output=True, text=True, encoding="utf-8",
        )
        if r.returncode != 0:
            c.fail(f"git status failed: {r.stderr[:200]}")
        elif r.stdout.strip():
            c.fail("uncommitted changes:\n" + r.stdout)
        else:
            c.pass_()
    except FileNotFoundError:
        c.fail("git not on PATH")
    checks.append(c)

    # ---- Live demo smoke (only if URL supplied) ----
    if demo_url and not skip_demo:
        c = Check(f"live demo /api/health returns 200 {{ok:true}}")
        try:
            req = urllib.request.Request(demo_url.rstrip("/") + "/api/health")
            with urllib.request.urlopen(req, timeout=10) as r:
                body = json.loads(r.read())
                if r.status == 200 and body.get("ok") is True:
                    c.pass_()
                else:
                    c.fail(f"status={r.status} body={body}")
        except (urllib.error.URLError, json.JSONDecodeError, OSError) as e:
            c.fail(f"{type(e).__name__}: {e}")
        checks.append(c)

        c = Check("live demo /api/generate rejects missing key with 401")
        try:
            req = urllib.request.Request(
                demo_url.rstrip("/") + "/api/generate",
                data=json.dumps({"prompt": "test"}).encode(),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            try:
                urllib.request.urlopen(req, timeout=10)
                c.fail("expected 401, got 200")
            except urllib.error.HTTPError as e:
                if e.code == 401:
                    c.pass_()
                else:
                    c.fail(f"expected 401, got {e.code}")
        except (urllib.error.URLError, OSError) as e:
            c.fail(f"{type(e).__name__}: {e}")
        checks.append(c)


def pin_demo(demo_url: str) -> int:
    """Rewrite YOUR-VERCEL-URL and the pre-launch domain in all DEMO_FILES."""
    if not demo_url.startswith("https://"):
        print(f"ERROR: --pin-demo URL must be https://, got {demo_url}", file=sys.stderr)
        return 2
    touched = []
    for f in DEMO_FILES:
        if not f.exists():
            continue
        body = f.read_text(encoding="utf-8")
        new = body.replace("https://YOUR-VERCEL-URL", demo_url) \
                  .replace("YOUR-VERCEL-URL", demo_url) \
                  .replace(PRELAUNCH_DEMO, demo_url)
        if new != body:
            f.write_text(new, encoding="utf-8")
            touched.append(str(f))
    print(f"Pinned demo URL in {len(touched)} files:")
    for f in touched:
        print(f"  {f}")
    print(
        "\nReview with `git diff`, then:\n"
        '  git add ' + " ".join(touched) + "\n"
        '  git commit -m "docs: pin demo URL to live Vercel deployment"'
    )
    return 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--demo", help="https URL of the deployed Vercel demo")
    ap.add_argument("--pin-demo", help="rewrite placeholder demo URLs to this https URL, then exit")
    ap.add_argument("--skip-demo", action="store_true", help="don't hit the live demo even if --demo is set")
    args = ap.parse_args()

    if args.pin_demo:
        return pin_demo(args.pin_demo)

    checks: list[Check] = []
    run(checks, skip_demo=args.skip_demo, demo_url=args.demo)

    print("Launch pre-flight\n=================")
    for c in checks:
        print(c.render())
    failed = [c for c in checks if not c.ok]
    print(f"\n{len(checks) - len(failed)}/{len(checks)} checks passed.")
    if failed:
        print("\nFAIL — fix the above before launching.")
        return 1
    print("\nAll green. You may launch.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

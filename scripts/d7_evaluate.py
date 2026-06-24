"""D+7 evaluation helper.

Fetches current star count for golf-r/image-cookbook via the GitHub
public API (no auth required for the basic repo metadata, but with
auth the rate limit goes from 60/hr to 5000/hr).

Decision tree from the launch plan:
  ≥ 100 stars → submit PRs to awesome-* lists
  50-99      → wait for D+14, evaluate again
  <  50      → write retrospective; don't push further

Usage:
    python scripts/d7_evaluate.py
    GITHUB_TOKEN=ghp_... python scripts/d7_evaluate.py   # higher rate limit
"""
from __future__ import annotations

import json
import os
import sys
import urllib.request
import urllib.error
from datetime import datetime, timezone

# Ensure UTF-8 stdout even when the console codepage isn't (Windows).
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

REPO = "golf-r/image-cookbook"
AWESOME_TARGETS = [
    ("Shubhamsaboo/awesome-llm-apps",       "https://github.com/Shubhamsaboo/awesome-llm-apps"),
    ("promptslab/Awesome-Prompt-Engineering", "https://github.com/promptslab/Awesome-Prompt-Engineering"),
    ("f/awesome-chatgpt-prompts",            "https://github.com/f/awesome-chatgpt-prompts"),
]


def fetch_repo() -> dict | None:
    url = f"https://api.github.com/repos/{REPO}"
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "d7-eval"}
    token = os.environ.get("GITHUB_TOKEN")
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        if e.code == 404:
            print(f"  ✗ {REPO} not found — repo not yet created or wrong slug.")
            return None
        print(f"  ✗ HTTP {e.code}: {e.read().decode('utf-8', 'replace')[:200]}")
        return None
    except (urllib.error.URLError, OSError) as e:
        print(f"  ✗ {type(e).__name__}: {e}")
        return None


def main() -> int:
    print(f"D+7 evaluation — {datetime.now(timezone.utc).isoformat()}")
    print(f"Repo: {REPO}\n")

    repo = fetch_repo()
    if not repo:
        return 2

    stars = repo.get("stargazers_count", 0)
    forks = repo.get("forks_count", 0)
    watchers = repo.get("watchers_count", 0)
    issues = repo.get("open_issues_count", 0)
    created = repo.get("created_at", "?")

    print(f"  stars        {stars}")
    print(f"  forks        {forks}")
    print(f"  watchers     {watchers}")
    print(f"  open issues  {issues}")
    print(f"  created      {created}")
    print()

    if stars >= 100:
        verdict = "PROMOTE"
        print(f"  → ≥ 100 stars. Submit PRs to awesome-* lists:")
        for name, url in AWESOME_TARGETS:
            print(f"      - {name}  ({url})")
        print()
        print("    For each: fork → add one line under the appropriate")
        print("    category → open PR with ≤50-word description.")
    elif stars >= 50:
        verdict = "WAIT"
        print(f"  → 50-99 stars. Wait for D+14 and run this script again.")
        print(f"    Consider a second-wave action: dev.to post, lobsters,")
        print(f"    or a different sub (r/ChatGPT, r/coding).")
    else:
        verdict = "RETROSPECTIVE"
        print(f"  → < 50 stars. Write the retrospective:")
        print(f"    What got 0 traction? Was the niche framing right?")
        print(f"    Did the demo URL break? Did HN miss the post entirely?")
        print(f"    Park the project; the work itself is still good.")

    print(f"\nVerdict: {verdict}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

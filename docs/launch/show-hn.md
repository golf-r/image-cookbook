# Show HN drafts

## Title candidates (pick one at launch)

1. Show HN: gpt-image cookbook — 50 prompts for OpenAI's image API
2. Show HN: 50 reproducible OpenAI gpt-image-1 prompts + a Svelte 5 reference UI
3. Show HN: I packaged my portrait workflow into 50 prompts and a PWA

> Recommended: #1 (clearest noun phrase + immediate value).
> All three titles are ≤80 chars (HN's hard limit). Verified with `awk '{print length}'`.

## Body (~150 words, plain text, no markdown links — paste URL once)

Hey HN — I've been building production-grade photo-realistic portraits with OpenAI's
gpt-image-1 / 2 endpoint for a few months and the methodology kept growing
unwieldy in my notes. I packaged everything into a repo:

  https://github.com/golf-r/image-cookbook

What's actually in it:
- 50 structured-JSON prompts (identity_lock, scene_pack, lighting_physics,
  negatives) — copy verbatim, edit fields, diff in PR
- Python CLI for batch + retry + resume + results.jsonl audit log
- Svelte 5 PWA frontend with WebSocket live progress (gzip <100KB)
- Live demo, bring your own OpenAI key, nothing stored server-side:
  https://YOUR-VERCEL-URL

What's NOT in it: it doesn't try to be ComfyUI or a SaaS. Just the prompts
and a clean reference implementation if you want to ship something with the
OpenAI image API instead of running your own SD.

Happy to take feedback — especially on the 5-question prompt self-check (in
the README). Pretty sure I'm wrong about at least one of them.

## Likely comments + drafted replies

**Q: "Why not just use ComfyUI / SD?"**
A: Use whatever fits — this is for people who specifically want the
OpenAI endpoint (managed, no GPU, often better at faces/text). Both are
valid; different tradeoffs.

**Q: "How does this compare to Replicate / Together prompt libraries?"**
A: Those are model-agnostic but shallow. This is OpenAI-specific and goes
into identity_lock + face_consistency depth that I haven't seen elsewhere.

**Q: "Cost per image?"**
A: Roughly $0.04 / image at gpt-image-1 1024² standard quality, so all 50
prompts ≈ $2. CLI has cost estimation flag — `--dry-run`.

**Q: "Can I plug in other providers?"**
A: Endpoint + model are CLI flags. The shared kernel doesn't care; I've
tested OpenAI + MiniMax. Adding another is ~50 lines of adapter.

## Launch notes (for the controller, NOT to paste anywhere)

- Submit at 11:00 AM EST Tue/Wed (HN front-page traffic peak)
- Title char limit: 80
- URL field: github.com/golf-r/image-cookbook
- Text field: paste the "Body" section above (NOT the Q&A — those are reply ammo)
- First 30 minutes: reply to top 3 comments inline. Algorithm weights early
  engagement heavily.
- Don't argue with skeptics; concede gracefully if they have a point.
- `YOUR-VERCEL-URL` placeholder gets replaced in Task 5.1.

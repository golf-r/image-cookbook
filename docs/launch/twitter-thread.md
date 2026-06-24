# Twitter/X launch thread

## Post 1 (hook — must do most heavy lifting; attach 4-image carousel from curated portraits)

I open-sourced my OpenAI gpt-image-1 / 2 production workflow.

50 prompts, structured JSON not poetry. Batch CLI. Svelte 5 PWA. Live demo.

3 months of "why does my portrait look like wax" → packaged so you don't have to.

🧵👇

https://github.com/golf-r/image-cookbook

**Attach:** 2x2 of `docs/assets/curated/portrait-0{1,3,5,7}.png`

## Post 2 (the unlock)

The single biggest unlock I missed for 6 weeks:

input_fidelity: "high"

The difference between "looks like the reference" and "loosely inspired by."
If you're using gpt-image-1 without it, that's why your faces drift.

## Post 3 (schema)

The full 5-axis prompt schema:

1. identity_lock — what makes the face the face
2. scene_pack — where + when + wearing what
3. micro_details — 8 sub-fields incl. hands
4. lighting_physics — key/fill + color temp
5. negative_prompt — constraints

One slot per axis, no overlap.

## Post 4 (anti-pattern)

The anti-pattern that ate weeks of my time:

Negative prompts that overlap scene_pack values.

If "scene_pack" sets `golden_hour` but negatives say `harsh light`,
the model picks the negative half the time. Silent failure.

## Post 5 (cookbook table teaser)

50 prompts cover:
- portrait (everyday, editorial, environmental)
- product shots
- abstract / texture
- scene photography

Each one is one JSON file. Diff in PR. Review in code review.

**Attach:** screenshot of the cookbook table in README (capture
`<details>`-expanded view at 800px wide)

## Post 6 (CLI demo)

Batch CLI in action — 50 portraits in ~12 minutes, ~$2 in API cost.

Retries, resumes if interrupted, appends to results.jsonl for audit.

No queue, no DB, just files.

**Attach:** `docs/assets/hero-cli-batch.gif` (when Task 1.3 lands)

## Post 7 (PWA shoutout)

Bundled Svelte 5 PWA frontend if you don't want to write your own:
- gzip <100KB
- WebSocket live progress
- Installable to home screen on iOS/Android

**Attach:** `docs/assets/preview-desktop.png` + `docs/assets/preview-mobile.png`

## Post 8 (demo CTA)

Try it now, no signup, bring your own OpenAI key:

→ https://YOUR-VERCEL-URL

Nothing stored server-side. Rate-limited to 10/hr per IP to keep costs sane.

## Post 9 (what it's not)

What this is NOT:
- not a Stable Diffusion frontend (use ComfyUI)
- not a SaaS (run it yourself)
- not a model — it's a recipe book

It's for people who specifically want to ship with the OpenAI image API.

## Post 10 (call to action)

If you've spent weeks fighting OpenAI image prompts, the repo will save
you those weeks.

Star if useful, share if you know someone wrestling the same dragon.

https://github.com/golf-r/image-cookbook

end / 🙌

---

## Posting playbook (controller notes — not part of the thread)

- Best window: 9-11 AM EST Tue/Wed (Twitter algorithm rewards engagement
  within first 60 min; US wake-up window has highest dev population online)
- Post #1 alone first; let it sit 5 minutes for impressions to register
- Reply chain #2-#10 onto your own post #1; one tweet every ~30 seconds
  to avoid bot-detection cooldowns
- Pin Post #1 to profile for 7 days
- If a post >280 chars when you paste it, split the longest sentence —
  do NOT abbreviate the repo URL (full URL has SEO weight)
- `YOUR-VERCEL-URL` gets replaced in Task 5.1

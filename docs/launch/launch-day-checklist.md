# Launch day checklist

> **Pre-condition:** Tasks 1.1–4.3 done. Real Vercel URL exists. Real
> portraits replaced the placeholders in `docs/assets/curated/`.
>
> If any of the above is not done, stop and finish them first. The
> automated preflight will tell you what's missing.

## T-24 h — final pre-flight (the night before)

```bash
# Replace the demo URL placeholders everywhere
python scripts/launch_preflight.py --pin-demo https://<your-real-vercel-url>

# Review the rewrite, then commit
git diff
git add README.md docs/launch/
git commit -m "docs: pin demo URL to live Vercel deployment"

# Static + live demo check (should be all-green now)
python scripts/launch_preflight.py --demo https://<your-real-vercel-url>
# Expected: "All green. You may launch."

# Push to GitHub and merge to main
git checkout main
git merge feat/svelte-frontend --no-ff -m "Merge: GitHub launch prep"
git push origin main

# Make repo public if it isn't already
# Settings → General → Danger zone → Change repository visibility
```

## T-1 h — final visual sanity

- [ ] Open `https://github.com/golf-r/image-cookbook` in incognito
- [ ] README hero matrix renders (not a broken-image icon)
- [ ] GIF auto-plays
- [ ] `## 🌐 Live demo` link clicks through to your Vercel URL
- [ ] Live demo loads, settings dialog accepts an OpenAI key, generates 1 image
- [ ] Cookbook table `<details>` expands to ~50 rows with thumbnails
- [ ] SVG diagrams render (some browsers strip SVGs without `xmlns` — both have it)
- [ ] `LICENSE`, `CONTRIBUTING.md`, `.github/workflows/*` all present

If any of the above fails: fix and re-push. Don't launch broken.

## T-0 (11:00 AM EST Tuesday or Wednesday) — fire

The order is **deliberate**. Don't shuffle.

### 11:00 EST — Show HN

1. Open https://news.ycombinator.com/submit
2. **Title:** paste the recommended title from `docs/launch/show-hn.md`
   (currently candidate #1)
3. **URL:** `https://github.com/golf-r/image-cookbook`
4. **Text:** paste the "Body (~150 words …)" section from `show-hn.md`
   (NOT the Q&A — those are reply ammo)
5. Submit. Record the post URL.

### 11:05 EST — Reddit (3 subs in parallel)

For each sub:

| Sub | Flair | Draft file |
|---|---|---|
| r/MachineLearning | `[P]` Project | `docs/launch/reddit-r-machinelearning.md` |
| r/StableDiffusion | Resource - Update | `docs/launch/reddit-r-stablediffusion.md` |
| r/OpenAI | Resources | `docs/launch/reddit-r-openai.md` |

Open each sub's submission page, paste the corresponding draft, set
flair, submit. **Don't cross-post via Reddit's built-in crosspost** —
each sub gets the bespoke framing in its draft file.

### 11:10 EST — Twitter thread

1. Open `docs/launch/twitter-thread.md`
2. Tweet Post 1 alone, attach the 2×2 portrait carousel
   (`docs/assets/curated/portrait-{01,03,05,07}.png`)
3. Wait 5 minutes for impressions
4. Reply to your own Post 1 with Post 2; then ~30 s apart, reply
   each subsequent post into the chain
5. Pin Post 1 to profile

## T+30 min — first wave of comments

**Reply to the top 3 HN comments inline within 30 minutes.** HN's
ranker weights early author engagement heavily.

For likely comments, drafted replies live in `docs/launch/show-hn.md`
under "Likely comments + drafted replies". Adapt — don't paste verbatim
or it reads as bot-spam.

## T+6 h — first scoring

Open https://news.ycombinator.com/from?site=github.com/golf-r/image-cookbook

If the post hit page-1 (top 30): great, keep replying as comments roll in.

If it didn't hit page-1: post likely won't recover. **Don't repost** —
HN flags duplicates. Either accept the result or wait 4-6 weeks before
trying a different angle.

## T+24 h — log the numbers

Record (paste into a private note, NOT into the repo):

| Metric | Value |
|---|---|
| HN post URL | |
| HN peak rank | |
| HN final score | |
| HN comments count | |
| Reddit r/ML upvotes | |
| Reddit r/SD upvotes | |
| Reddit r/OpenAI upvotes | |
| Twitter Post 1 impressions | |
| Twitter Post 1 RTs | |
| **GitHub stars at T+24h** | |
| Vercel hits to /api/generate (24h) | |

## What to do if it goes sideways

| Symptom | Response |
|---|---|
| Vercel bandwidth alarm | Suspend the project from Vercel dashboard; update README live-demo section to "demo offline due to traffic, clone instead" |
| OpenAI key abuse via demo (someone scraping) | rate limit is already 10/IP/hr, but consider lowering to 3/hr in `api/generate.ts:RATE_LIMIT_PER_HOUR` and redeploying |
| HN flagged as spam | Email `hn@ycombinator.com` once, politely, asking why; do NOT submit again |
| Top HN comment is "this is just a wrapper" | Reply once acknowledging the framing is fair; explain the niche value (50 prompts + the schema methodology, not the wrapper); then stop. Don't argue. |
| Negative consensus on Reddit | Don't delete the post. Reply once to the top critic. Move on. |

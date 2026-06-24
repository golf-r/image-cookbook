# Vercel BYO-key demo — deploy runbook

The code is already wired (see `vercel.json`, `api/generate.ts`,
`api/health.ts`, `frontend/src/lib/api/demo.ts`). This runbook covers
the human-only steps to take it live.

## Prerequisites

- [ ] Vercel account (hobby plan is fine, free)
- [ ] Upstash account with one free-tier Redis DB created
- [ ] `vercel` CLI installed: `npm i -g vercel`
- [ ] Logged in: `vercel login`

## 1. Local dry-run

```bash
vercel dev
# Open http://localhost:3000
curl http://localhost:3000/api/health
# → {"ok": true}

curl -X POST http://localhost:3000/api/generate \
  -H "Content-Type: application/json" \
  -H "X-OpenAI-Key: sk-FAKE" \
  -d '{"prompt": "test"}'
# → {"error": "missing_or_invalid_key", "hint": "..."}    (because sk-FAKE fails OpenAI auth)
# (If you have a real key, swap it in and you should get a 200 with image data.)
```

Without `UPSTASH_REDIS_REST_*` env vars locally, the rate limiter
"fails open" — every request is allowed. That's intentional for local
dev. **Production must set both env vars.**

## 2. First deploy

```bash
vercel --prod
# Follow the prompts. Vercel will assign a URL like
#   https://image-cookbook-xxxxx.vercel.app
```

Note the URL — you'll need it for Step 4.

## 3. Wire Upstash rate-limit

In Vercel dashboard → your project → Settings → Environment Variables:

| Key | Value | Environment |
|---|---|---|
| `UPSTASH_REDIS_REST_URL` | (copy from Upstash console) | Production, Preview |
| `UPSTASH_REDIS_REST_TOKEN` | (copy from Upstash console) | Production, Preview |

Redeploy so the new env vars take effect:

```bash
vercel --prod
```

## 4. Remote smoke test

```bash
DEMO=https://your-real-vercel-url.vercel.app

curl $DEMO/api/health
# → {"ok": true}

# Rate-limit check (11 calls; 11th should be 429).
# Use sk-FAKE so we don't bill a real OpenAI account — every request
# still hits the limiter before the OpenAI call.
for i in $(seq 1 11); do
  printf "%2d  " $i
  curl -s -o /dev/null -w "%{http_code}\n" -X POST $DEMO/api/generate \
    -H "Content-Type: application/json" \
    -H "X-OpenAI-Key: sk-FAKE" \
    -d '{"prompt": "test"}'
done
# Expected: ten lines of 401, then one line of 429.
```

If you see all 401 / no 429: the env vars didn't take effect; redeploy.

## 5. Write the URL back into the repo

Once the deploy URL is final:

```bash
# Bash / git-bash:
DEMO=https://your-real-vercel-url.vercel.app
sed -i "s|https://YOUR-VERCEL-URL|$DEMO|g" README.md docs/launch/*.md
sed -i "s|https://cookbook.imgtest.dev|$DEMO|g" README.md
git diff --stat
# Should show: README.md, show-hn.md, reddit-r-*.md, twitter-thread.md modified.
git add README.md docs/launch/
git commit -m "docs: pin demo URL to live Vercel deployment"
git push
```

## 6. Operational notes

- Vercel hobby plan: 100 GB bandwidth / month. If HN sends a burst that
  threatens to blow through it, suspend the project from the Vercel
  dashboard rather than losing the personal account quota.
- Upstash free tier: 10 000 commands / day. The rate-limiter uses 2
  commands per accepted request (INCR + occasional EXPIRE), so the
  per-IP cap means you'd need 5 000 distinct IPs / day to hit the
  Upstash ceiling — comfortable.
- The user's OpenAI key travels in the `X-OpenAI-Key` header. Verify
  on launch day that `api/generate.ts` has no `console.log(userKey)` /
  logging additions and that Vercel's request logs (Dashboard → Logs)
  redact the header (Vercel does this automatically for `Authorization`
  but custom headers may be visible — check before announcing).

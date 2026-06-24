# r/OpenAI post

## Flair: Resources

## Title
I open-sourced my gpt-image-1 production setup — 50 prompts + batch CLI + PWA

## Body

If you've been trying to get consistently good photo-realistic images out
of the OpenAI image API and ended up frustrated with prompt drift / face
inconsistency / random scene shifts — same.

I spent ~3 months iterating and wrote everything down:

https://github.com/golf-r/image-cookbook

What's in the box:
- 50 prompts that actually work (structured JSON, easy to diff/edit)
- The 5-axis schema I converged on (identity_lock, scene_pack, etc.)
- Python CLI for batch + retry + resume + audit log
- Svelte 5 PWA so you don't have to curl + jq

Live demo (BYO key, nothing stored): https://YOUR-VERCEL-URL

Specifically NOT a SaaS. You run it locally with your own key. ~$0.04/image
on gpt-image-1 1024².

Hoping this saves someone the months I spent figuring out that
input_fidelity:"high" + explicit wardrobe fields is the actual unlock.

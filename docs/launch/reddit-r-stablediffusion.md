# r/StableDiffusion post

## Flair: Resource - Update

## Title
A 50-prompt cookbook for OpenAI gpt-image-1 (yes, not SD — for when you want managed)

## Body

I know this sub leans local SD/Flux, but figured some of you also use the
OpenAI image API for client work / when you don't want to run a GPU. I
packaged my prompt workflow into a public repo:

https://github.com/golf-r/image-cookbook

What's in it:
- 50 structured prompts (JSON, not poetry) for realistic portraits
- Batch CLI with retry + resume
- Svelte PWA frontend if you want a UI
- Live demo (bring your own key, no signup): https://YOUR-VERCEL-URL

**Why this matters even if you mainly use SD:** the prompt schema
(identity_lock + scene_pack + lighting_physics + negatives) ports
straight to SDXL / Flux negatives — the methodology is what carries,
not the model.

Not trying to convert anyone — different tools for different jobs.
Just sharing because I couldn't find anything similar that was free
and didn't gate-keep.

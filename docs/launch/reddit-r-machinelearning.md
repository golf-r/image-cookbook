# r/MachineLearning post

## Flair: [P] (Project)

## Title
[P] gpt-image cookbook: 50 reproducible prompts with identity_lock + scene_pack methodology

## Body

I'd been collecting techniques for getting photo-realistic portraits out of
OpenAI's gpt-image-1 / 2 (the API, not DALL-E 3) and the methodology
stabilized enough that I wrote it up.

**TL;DR:** A repo with (1) the 5-axis prompt schema I converged on,
(2) 50 working prompts in structured JSON, (3) a Python batch CLI,
(4) a Svelte 5 PWA reference frontend, (5) a live demo (BYO key).

Repo: https://github.com/golf-r/image-cookbook
Demo: https://YOUR-VERCEL-URL

**The 5-axis schema** (one slot per axis, no overlap):
- identity_lock (input_fidelity, face_consistency, negative_drift)
- scene_pack (location, season, time, wardrobe)
- micro_details (8 sub-fields incl. hands)
- lighting_physics (key/fill, color temp)
- negative_prompt (constraints)

**Things I learned the hard way:**
- input_fidelity:"high" is the difference between "looks like the
  reference" and "loosely inspired by"
- Negative prompts that overlap with scene_pack values silently nuke the
  scene
- "Same wardrobe across a 50-shot series" requires explicit wardrobe
  fields, not just hoping the model remembers

Happy to dig in on any of the 5 axes if useful.

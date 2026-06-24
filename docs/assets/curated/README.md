# Curated portraits — placeholder set

These 8 PNGs are **placeholders**, not real generations. They exist so
`scripts/build_hero_matrix.py` (Task 2.2) can run end-to-end before the
real portraits are sourced.

## Replacing with real portraits

When 8 final portraits are ready:

1. Overwrite `portrait-01.png` … `portrait-08.png` with real images
2. Each should be ≤ 800 KB, ≥ 800×800 px, face-sharp, no obvious AI tells
3. Aim for **scene diversity** (3-4 settings: outdoor / indoor / studio / night)
   and **lighting variety** (natural / golden hour / soft window / studio)
4. Re-run `python scripts/build_hero_matrix.py` to regenerate
   `docs/assets/hero-matrix.png`
5. Commit replacements + regenerated matrix together

## Why placeholders are committed

Without them, anyone cloning the repo before the real portraits land
would hit a `FileNotFoundError` running the build script, and CI (if it
ever exercises the script) would break. Distinct hues make accidental
"this is the real thing!" reading impossible.

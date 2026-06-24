import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

export default {
  preprocess: vitePreprocess(),
  // Leave `runes` undefined so Svelte 5 auto-detects per file. Our app code
  // uses runes (`$state`, `$props`, `$derived`, …) explicitly; library
  // components (e.g. lucide-svelte 0.460) still use legacy `$$props` and
  // stay compatible under auto-detect.
  compilerOptions: {},
};

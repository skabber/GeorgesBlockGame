import { defineConfig } from 'vite';

// Relative asset URLs so the build works from any sub-path – notably a GitHub Pages
// project site (https://<user>.github.io/<repo>/) – without hard-coding the repo name.
export default defineConfig({
  base: './',
});

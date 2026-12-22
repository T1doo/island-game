import { defineConfig } from 'vite';

// `npm run chat:build`: one file for Node, with the islanders and the map inside (nothing to install next to it)
export default defineConfig({
  root: import.meta.dirname,
  publicDir: false,
  build: { ssr: 'node.ts', outDir: 'dist', emptyOutDir: true, target: 'node20', minify: false },
});

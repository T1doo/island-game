import { defineConfig } from 'vite';

// Relative base so the build works from any sub-path (GitHub Pages, artifact hosting, file server).
export default defineConfig({
  base: './',
  // index.html is the outer page, island.html the island in its frame (src/app/host.ts)
  build: { target: 'es2022', chunkSizeWarningLimit: 1500, rollupOptions: { input: { index: 'index.html', island: 'island.html' } } },
  server: { host: true },
});

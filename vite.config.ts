import { defineConfig } from 'vite';

// Relative base so the build works from any sub-path (GitHub Pages, artifact hosting, file server).
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  server: { host: true },
});

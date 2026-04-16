import { defineConfig } from 'vite';
import { resolve } from 'path';

/**
 * Vite configuration for Naval Warfare.
 * - Serves the Pixi.js renderer on port 5173 in dev mode.
 * - Produces a static build in `dist/` that is packaged by Electron.
 */
export default defineConfig({
  base: './',
  root: '.',
  publicDir: 'assets',
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: true,
    rollupOptions: {
      input: resolve(__dirname, 'index.html'),
    },
  },
});

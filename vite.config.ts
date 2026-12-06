import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

const root = import.meta.dirname;
const src = resolve(root, 'src');

// Builds the extension pages (review, popup) and the background service worker.
// The content script is built separately (vite.content.config.ts) because
// classic content scripts can't load ES module chunks.
export default defineConfig({
  root: src,
  base: '/',
  publicDir: resolve(root, 'public'),
  plugins: [react()],
  build: {
    outDir: resolve(root, 'dist'),
    emptyOutDir: true,
    target: 'chrome120',
    rollupOptions: {
      input: {
        review: resolve(src, 'review/index.html'),
        popup: resolve(src, 'popup/index.html'),
        games: resolve(src, 'games/index.html'),
        background: resolve(src, 'background.ts'),
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js',
      },
    },
  },
});

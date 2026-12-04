import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const root = import.meta.dirname;

// Content script: a single self-contained IIFE, appended to the main build output.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: resolve(root, 'dist'),
    emptyOutDir: false,
    target: 'chrome120',
    lib: {
      entry: resolve(root, 'src/content.ts'),
      formats: ['iife'],
      name: 'BetterChessReviewContent',
      fileName: () => 'content.js',
    },
  },
});

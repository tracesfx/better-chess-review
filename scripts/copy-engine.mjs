// Copies the Stockfish WASM builds the extension ships into dist/engine/.
// Lite multi-threaded is used when the page is cross-origin isolated,
// lite single-threaded is the fallback.
import { copyFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const from = resolve(root, 'node_modules/stockfish/bin');
const to = resolve(root, 'dist/engine');

const files = [
  'stockfish-19-lite.js',
  'stockfish-19-lite.wasm',
  'stockfish-19-lite-single.js',
  'stockfish-19-lite-single.wasm',
];

mkdirSync(to, { recursive: true });
for (const f of files) copyFileSync(resolve(from, f), resolve(to, f));
console.log(`Copied ${files.length} engine files to dist/engine/`);

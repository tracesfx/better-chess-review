// Turns data/openings/*.tsv (lichess-org/chess-openings, CC0) into src/data/openings.json:
// every position on a named line, mapped to the opening's name there (or 0 if only passed through).
// Run with `npm run openings` after updating the TSV files; the output is committed.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Chess } from 'chess.js';

const root = resolve(import.meta.dirname, '..');
const book = {};
let lines = 0;

for (const file of 'abcde') {
  const rows = readFileSync(resolve(root, `data/openings/${file}.tsv`), 'utf8').trim().split(/\r?\n/).slice(1);
  for (const row of rows) {
    const [eco, name, pgn] = row.split('\t');
    const chess = new Chess();
    chess.loadPgn(pgn);
    const history = chess.history({ verbose: true });
    for (const move of history) book[move.after.split(' ').slice(0, 4).join(' ')] ??= 0;
    book[history.at(-1).after.split(' ').slice(0, 4).join(' ')] = `${eco} ${name}`;
    lines++;
  }
}

writeFileSync(resolve(root, 'src/data/openings.json'), JSON.stringify(book));
console.log(`${lines} openings, ${Object.keys(book).length} book positions`);

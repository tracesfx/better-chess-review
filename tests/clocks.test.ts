import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Chess } from 'chess.js';
import { clockAt, formatClock, hasClocks, parseClocks, timeSpent } from '../src/review/clocks.ts';

const PGN = `[TimeControl "180+2"]

1. e4 {[%clk 0:02:59.5]} 1... e5 {[%clk 0:02:58.0]} 2. Nf3 {[%clk 0:02:55.5]} 2... Nc6 {[%clk 0:02:50.0]} *`;

function load(pgn: string) {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const moves = chess.history({ verbose: true });
  return { moves, clocks: parseClocks(moves, chess.getComments(), chess.getHeaders().TimeControl) };
}

test('reads a clock after every move and the time control', () => {
  const { clocks } = load(PGN);
  assert.deepEqual(clocks.after, [179.5, 178, 175.5, 170]);
  assert.equal(clocks.base, 180);
  assert.equal(clocks.increment, 2);
  assert.ok(hasClocks(clocks));
});

test('clockAt starts at the base time and follows each side', () => {
  const { clocks, moves } = load(PGN);
  assert.equal(clockAt(clocks, moves, 0, 'w'), 180);
  assert.equal(clockAt(clocks, moves, 1, 'w'), 179.5);
  assert.equal(clockAt(clocks, moves, 1, 'b'), 180);
  assert.equal(clockAt(clocks, moves, 4, 'b'), 170);
});

test('timeSpent adds the increment back', () => {
  const { clocks, moves } = load(PGN);
  assert.equal(timeSpent(clocks, moves, 0), 2.5); // 180 + 2 - 179.5
  assert.equal(timeSpent(clocks, moves, 2), 6); // 179.5 + 2 - 175.5
});

test('games without clocks report none', () => {
  const { clocks, moves } = load('[TimeControl "1/86400"]\n\n1. e4 e5 *');
  assert.equal(hasClocks(clocks), false);
  assert.equal(clocks.base, null);
  assert.equal(timeSpent(clocks, moves, 0), null);
});

test('formatClock shows tenths under ten seconds', () => {
  assert.equal(formatClock(179.5), '2:59');
  assert.equal(formatClock(7.44), '0:07.4');
  assert.equal(formatClock(3723), '1:02:03');
});

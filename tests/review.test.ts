import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyMove, gameAccuracy, winPercentLoss, MATED_CP } from '../src/lib/analysis.ts';
import { parseGame, uci, uciToSan } from '../src/review/game.ts';

test('classifies by win% loss', () => {
  assert.equal(classifyMove(50, true), 'best');
  assert.deepEqual(
    [0, 3, 7, 15, 30].map((loss) => classifyMove(loss, false)),
    ['excellent', 'good', 'inaccuracy', 'mistake', 'blunder'],
  );
});

test('measures loss for the side that moved', () => {
  assert.equal(winPercentLoss({ cp: 0 }, { mate: -2 }, true), 50);
  assert.equal(winPercentLoss({ cp: 0 }, { mate: -2 }, false), 0);
  assert.equal(gameAccuracy([], []), null);
});

test('parses a PGN and scores the final checkmate', () => {
  const g = parseGame('1. f3 e5 2. g4 Qh4# 0-1');
  assert.equal(g.moves.length, 4);
  assert.equal(g.fens.length, 5);
  assert.deepEqual(g.terminal[4], { cp: -MATED_CP });
  assert.equal(uci(g.moves[3]), 'd8h4');
  assert.equal(uciToSan(g.fens[3], 'd8h4'), 'Qh4#');
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Chess } from 'chess.js';
import { reviewMove, type MoveContext } from '../src/lib/classify.ts';
import { isSacrifice } from '../src/lib/material.ts';
import { findOpening, type OpeningBook } from '../src/lib/openings.ts';
import { gamePhases } from '../src/lib/phases.ts';
import { playedLikeRating, timeClassOf, type RatingInput } from '../src/lib/rating.ts';
import { buildReport } from '../src/lib/report.ts';
import { parseGame } from '../src/review/game.ts';

const book = JSON.parse(readFileSync(new URL('../src/data/openings.json', import.meta.url), 'utf8')) as OpeningBook;
const START = new Chess().fen();
const GREEK_GIFT = 'rnbq1rk1/pppnbppp/4p3/3pP3/3P4/3B1N2/PPP2PPP/RNBQK2R w KQ - 0 7';
const play = (fen: string, san: string) => new Chess(fen).move(san);

/** A move with engine scores (centipawns, White's view) for the best lines before it and after it. */
function context(fen: string, san: string, lines: number[], after: number, playedBest = true): MoveContext {
  const move = play(fen, san);
  return {
    move,
    before: {
      depth: 16,
      bestMove: playedBest ? move.from + move.to : 'a1a1',
      lines: lines.map((cp) => ({ cp, pv: [] })),
    },
    after: { cp: after },
    isBook: false,
  };
}

test('names openings and stops counting book moves at the first novelty', () => {
  const game = parseGame('1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. h3 h5 7. a4 a5 8. Rh2 Ra7');
  const found = findOpening(game.fens, book);
  assert.match(found.name!, /Sicilian/);
  assert.equal(found.book[9], true);
  assert.equal(found.book.at(-1), false);
});

test('spots a sacrifice but not a quiet or defended move', () => {
  assert.equal(isSacrifice(play(GREEK_GIFT, 'Bxh7+')), true);
  assert.equal(isSacrifice(play(GREEK_GIFT, 'O-O')), false);
  const ruyLopez = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
  assert.equal(isSacrifice(play(ruyLopez, 'Bb5')), false);
});

test('labels forced, book, great, brilliant and miss', () => {
  const label = (c: MoveContext) => reviewMove(c).classification;
  assert.equal(label(context('7k/8/8/8/8/8/6q1/7K w - - 0 1', 'Kxg2', [0], 0)), 'forced');
  assert.equal(label({ ...context(START, 'e4', [30, 25], 30), isBook: true }), 'book');
  assert.equal(label(context(START, 'e4', [200, -100], 200)), 'great');
  assert.equal(label(context(GREEK_GIFT, 'Bxh7+', [150, 100], 150)), 'brilliant');
  assert.equal(label(context('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'Ra8#', [100000, 0], 100000)), 'best');
  const letGo = context(START, 'a3', [400, 0], 0, false);
  assert.equal(label({ ...letGo, previous: { to: 'e5', loss: 30 } }), 'miss');
  assert.equal(label(letGo), 'blunder');
});

test('phases only move forward', () => {
  assert.deepEqual(gamePhases([START, '4k3/8/8/8/8/8/4P3/4K3 w - - 0 40', START]), ['opening', 'endgame', 'endgame']);
});

test('played-like rating rises with accuracy and leans on the real rating', () => {
  const input: RatingInput = { accuracy: 80, moves: 30, blunders: 1, timeClass: 'rapid' };
  const base = playedLikeRating(input)!;
  assert.ok(playedLikeRating({ ...input, accuracy: 92 })! > base);
  assert.ok(playedLikeRating({ ...input, blunders: 6 })! < base);
  assert.ok(playedLikeRating({ ...input, timeClass: 'bullet' })! > base);
  assert.ok(playedLikeRating({ ...input, rating: 600 })! < base);
  assert.equal(playedLikeRating({ ...input, moves: 3 }), null);
  assert.deepEqual(['60', '180+2', '600', '1/86400'].map(timeClassOf), ['bullet', 'blitz', 'rapid', 'daily']);
});

test('builds a report from partial results', () => {
  const game = parseGame('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0');
  const results = game.fens.map((_, i) => (i < 3 ? { depth: 1, bestMove: null, lines: [{ cp: 20, pv: [] }] } : null));
  const evals = game.fens.map((_, i) => game.terminal[i] ?? results[i]?.lines[0]);
  const report = buildReport({ ...game, evals, results, book: findOpening(game.fens, book).book });
  assert.equal(report.moves.length, 7);
  assert.equal(report.moves[0]?.classification, 'book');
  assert.equal(report.moves[5], null);
  assert.ok(report.white.accuracy! > 90);
  assert.equal(report.white.playedLike, null);
});

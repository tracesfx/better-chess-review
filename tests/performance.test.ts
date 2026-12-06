import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Chess } from 'chess.js';
import { engineThreads } from '../src/lib/engine.ts';
import { isSacrifice } from '../src/lib/material.ts';
import { buildReport } from '../src/lib/report.ts';
import { analysisKey, loadAnalysis, MAX_SAVED, saveAnalysis, type Store } from '../src/lib/savedAnalysis.ts';
import { parseGame } from '../src/review/game.ts';

test('uses about one engine thread per physical core', () => {
  assert.deepEqual([1, 2, 8, 12, 32].map(engineThreads), [1, 1, 4, 6, 8]);
});

test('sacrifice check respects pins and batteries', () => {
  // The knight on c6 is pinned by the b5 bishop, so it cannot win the queen that lands on d4.
  const pinned = 'r1bqk2r/pppp1ppp/2n5/1B2p3/8/8/PPPP1PPP/RNBQK2R w KQkq - 0 1';
  assert.equal(isSacrifice(new Chess(pinned).move('Qh5')), false);
  assert.equal(isSacrifice(new Chess('4k3/8/2n5/1B6/8/8/8/3QK3 w - - 0 1').move('Qd4')), false);
  assert.equal(isSacrifice(new Chess('4k3/8/2n5/8/8/8/8/3QK3 w - - 0 1').move('Qd4')), true);
  // Rook takes a defended pawn, backed by a second rook behind it: still two points down.
  assert.equal(isSacrifice(new Chess('3r2k1/8/8/3p4/8/8/3R4/3R2K1 w - - 0 1').move('Rxd5')), false);
  assert.equal(isSacrifice(new Chess('3r2k1/8/8/3p4/8/8/3R4/6K1 w - - 0 1').move('Rxd5')), true);
});

test('keeps labels already worked out when the report is rebuilt', () => {
  const game = parseGame('1. e4 e5 2. Nf3 Nc6');
  const results = game.fens.map(() => ({ depth: 1, bestMove: null, lines: [{ cp: 20, pv: [] }] }));
  const input = { ...game, results, evals: results.map((r) => r.lines[0]), book: [] };
  const first = buildReport(input);
  const second = buildReport(input);
  assert.deepEqual(second, first);
  const changed = buildReport({ ...input, evals: [...input.evals.slice(0, 4), { cp: 900 }] });
  assert.notEqual(changed.moves[3]!.loss, first.moves[3]!.loss);
});

function memoryStore() {
  const data = new Map<string, unknown>();
  const store: Store = {
    get: async (key) => (data.has(key) ? { [key]: structuredClone(data.get(key)) } : {}),
    set: async (items) => Object.entries(items).forEach(([k, v]) => data.set(k, v)),
    remove: async (keys) => keys.forEach((k) => data.delete(k)),
  };
  return { store, data };
}

test('saves analyses per game and setting, trimming long lines and old games', async () => {
  const { store, data } = memoryStore();
  const fens = [new Chess().fen()];
  const key = await analysisKey(fens, { depth: 14 }, 2);
  assert.notEqual(key, await analysisKey(fens, { nodes: 300_000 }, 2));
  assert.equal(await loadAnalysis(store, key), null);

  const pv = Array.from({ length: 30 }, () => 'e2e4');
  await saveAnalysis(store, key, [{ depth: 14, bestMove: 'e2e4', lines: [{ cp: 1, pv }] }, null]);
  const loaded = await loadAnalysis(store, key);
  assert.equal(loaded![0]!.lines[0].pv.length, 10);
  assert.equal(loaded![1], null);

  for (let i = 0; i < MAX_SAVED; i++) await saveAnalysis(store, `analysis:${i}`, []);
  assert.equal(await loadAnalysis(store, key), null);
  assert.equal(data.size, MAX_SAVED + 1); // plus the index
});

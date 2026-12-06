import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGameOverTracker } from '../src/lib/gameOver.ts';

test('reports once while the game-over state stays up', () => {
  const report = createGameOverTracker();
  assert.equal(report(false, '/play'), false);
  assert.equal(report(true, '/play'), true);
  assert.equal(report(true, '/play'), false);
});

test('reports a second game finishing at the same URL', () => {
  const report = createGameOverTracker();
  assert.equal(report(true, '/play'), true);
  assert.equal(report(false, '/play'), false);
  assert.equal(report(true, '/play'), true);
});

test('reports again when the key changes', () => {
  const report = createGameOverTracker();
  assert.equal(report(true, '1'), true);
  assert.equal(report(true, '2'), true);
});

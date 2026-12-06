import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAutoReviewer, type AutoReviewDeps } from '../src/lib/autoReview.ts';
import { findFinishedGame, type ArchivedGame } from '../src/lib/chesscom.ts';

const side = { username: 'x', rating: 1000, result: 'win' };
const finished: ArchivedGame = {
  url: 'https://www.chess.com/game/live/9',
  pgn: '1. e4 e5',
  end_time: 10_000,
  time_class: 'blitz',
  rules: 'chess',
  white: side,
  black: side,
};

function setup(overrides: Partial<AutoReviewDeps> = {}) {
  const opened = new Set<string>();
  const tabs: string[] = [];
  const deps: AutoReviewDeps = {
    waitForGame: async (_user, gameId, since, ids) => findFinishedGame([finished], gameId, since, ids),
    openedIds: async () => new Set(opened),
    markOpened: async (id) => void opened.add(id),
    openReview: async (g) => void tabs.push(g.url),
    now: () => 10_010,
    ...overrides,
  };
  return { review: createAutoReviewer(deps), opened, tabs };
}

test('opens one tab per game, with or without an id', async () => {
  const { review, tabs } = setup();
  await review('x', '9');
  await review('x', '9');
  await assert.rejects(review('x', null), /not found/);
  assert.equal(tabs.length, 1);
});

test('opens one tab for simultaneous reports', async () => {
  const { review, tabs } = setup();
  await Promise.all([review('x', '9'), review('x', null)]);
  assert.equal(tabs.length, 1);
});

test('does nothing for an old game', async () => {
  const { review, tabs } = setup({ now: () => 99_999 });
  await review('x', '9');
  assert.equal(tabs.length, 0);
});

test('can retry after a failure', async () => {
  let fail = true;
  const { review, opened } = setup({
    openReview: async () => {
      if (fail) throw new Error('tab failed');
    },
  });
  await assert.rejects(review('x', '9'), /tab failed/);
  assert.equal(opened.size, 0);
  fail = false;
  await review('x', '9');
  assert.deepEqual([...opened], ['9']);
});

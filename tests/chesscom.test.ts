import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { findFinishedGame, gameIdFromUrl, waitForGame, type ArchivedGame } from '../src/lib/chesscom.ts';

function game(id: string, endTime: number): ArchivedGame {
  const side = { username: 'x', rating: 1000, result: 'win' };
  return {
    url: `https://www.chess.com/game/live/${id}`,
    pgn: '1. e4 e5',
    end_time: endTime,
    time_class: 'blitz',
    rules: 'chess',
    white: side,
    black: side,
  };
}

const games = [game('3', 2000), game('2', 1990), game('1', 100)];
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

test('reads the game id from a url', () => {
  assert.equal(gameIdFromUrl('https://www.chess.com/game/daily/42'), '42');
});

test('matches a recent game by exact id', () => {
  assert.equal(findFinishedGame(games, '2', 1000), games[1]);
  assert.equal(findFinishedGame([game('12', 2000)], '2', 1000), null);
});

test('skips an old or already reviewed game matched by id', () => {
  assert.equal(findFinishedGame(games, '1', 1000), 'skip');
  assert.equal(findFinishedGame(games, '3', 1000, new Set(['3'])), 'skip');
});

test('without an id, takes the newest recent unreviewed game', () => {
  assert.equal(findFinishedGame(games, null, 1000), games[0]);
  assert.equal(findFinishedGame(games, null, 1000, new Set(['3'])), games[1]);
  assert.equal(findFinishedGame(games, null, 1000, new Set(['3', '2'])), null);
});

test('polls until the game reaches the archive', async () => {
  let calls = 0;
  globalThis.fetch = async () => Response.json({ games: ++calls < 3 ? [] : [game('7', 5000)] });
  const found = await waitForGame('someone', '7', 1000, new Set(), { attempts: 5, delayMs: 0 });
  assert.ok(found && found !== 'skip');
  assert.equal(gameIdFromUrl(found.url), '7');
});

test('gives up after the last attempt', async () => {
  globalThis.fetch = async () => Response.json({ games: [] });
  assert.equal(await waitForGame('someone', '7', 0, new Set(), { attempts: 2, delayMs: 0 }), null);
});

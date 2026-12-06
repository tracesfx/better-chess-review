import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { fetchArchive, fetchArchiveUrls, type ArchivedGame } from '../src/lib/chesscom.ts';
import { describeTimeControl, openingFromPgn, summarizeGame } from '../src/lib/gameSummary.ts';

const PGN = `[Event "Live Chess"]
[TimeControl "180+2"]
[ECOUrl "https://www.chess.com/openings/Queens-Pawn-Opening-Zukertort-Variation-2...d5-3.Bf4"]

1. d4 d5 2. Nf3 Nf6 1-0`;

function game(overrides: Partial<ArchivedGame> = {}): ArchivedGame {
  return {
    url: 'https://www.chess.com/game/live/123',
    pgn: PGN,
    end_time: 1_700_000_000,
    time_class: 'blitz',
    rules: 'chess',
    white: { username: 'Me', rating: 1500, result: 'win' },
    black: { username: 'Them', rating: 1480, result: 'resigned' },
    accuracies: { white: 91.2, black: 77.5 },
    ...overrides,
  };
}

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

test('reads the opening name from the PGN tag', () => {
  assert.equal(openingFromPgn(PGN), 'Queens Pawn Opening Zukertort Variation');
  assert.equal(openingFromPgn('[Event "x"]\n\n1. e4'), null);
});

test('summarises a win from white, with the reason taken from the loser', () => {
  const s = summarizeGame(game(), 'me')!;
  assert.deepEqual([s.id, s.userColor, s.outcome, s.reason], ['123', 'white', 'win', 'resignation']);
  assert.deepEqual(s.opponent, { name: 'Them', rating: 1480 });
  assert.deepEqual(s.accuracy, { user: 91.2, opponent: 77.5 });
});

test('summarises a loss and a draw from black', () => {
  const lost = summarizeGame(game({ white: { username: 'Them', rating: 1, result: 'win' }, black: { username: 'Me', rating: 2, result: 'timeout' } }), 'ME')!;
  assert.deepEqual([lost.userColor, lost.outcome, lost.reason, lost.accuracy?.user], ['black', 'loss', 'timeout', 77.5]);
  const drew = summarizeGame(game({ white: { username: 'Them', rating: 1, result: 'agreed' }, black: { username: 'Me', rating: 2, result: 'agreed' }, accuracies: undefined }), 'me')!;
  assert.deepEqual([drew.outcome, drew.reason, drew.accuracy], ['draw', 'agreement', null]);
});

test('skips games without a PGN', () => {
  assert.equal(summarizeGame(game({ pgn: undefined }), 'me'), null);
});

test('describes time controls', () => {
  assert.deepEqual(['60', '180+2', '600', '1/86400', '1/259200'].map(describeTimeControl), ['1 min', '3 min + 2 s', '10 min', '1 day', '3 days']);
});

test('reads archives and refuses other addresses', async () => {
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes('/nobody/')) return new Response('', { status: 404 });
    if (url.endsWith('/games/archives')) return Response.json({ archives: ['https://api.chess.com/pub/player/me/games/2026/11'] });
    return Response.json({ games: [game()] });
  };
  assert.deepEqual(await fetchArchiveUrls('Me'), ['https://api.chess.com/pub/player/me/games/2026/11']);
  assert.equal((await fetchArchive('https://api.chess.com/pub/player/me/games/2026/11')).length, 1);
  await assert.rejects(fetchArchiveUrls('nobody'), /No chess.com player/);
  await assert.rejects(fetchArchive('https://example.com/pub/player/x'), /Not a chess.com archive/);
});

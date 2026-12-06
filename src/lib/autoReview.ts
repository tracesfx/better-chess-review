// What happens when the content script reports a finished game. Browser APIs are passed in
// so this can be tested outside the extension.

import { gameIdFromUrl, type ArchivedGame, type FoundGame } from './chesscom.ts';

/** How long before the report a game may have ended and still count as "just finished". */
export const RECENT_SECONDS = 300;

export interface AutoReviewDeps {
  waitForGame(username: string, gameId: string | null, since: number, opened: Set<string>): Promise<FoundGame>;
  /** Ids of games that already got a review tab. */
  openedIds(): Promise<Set<string>>;
  markOpened(id: string): Promise<void>;
  openReview(game: ArchivedGame & { pgn: string }): Promise<void>;
  /** Unix time in seconds. */
  now(): number;
}

export function createAutoReviewer(deps: AutoReviewDeps) {
  /** Games whose tab is being opened right now (the content script can report more than once). */
  const opening = new Set<string>();

  return async function autoReview(username: string, gameId: string | null): Promise<void> {
    const since = deps.now() - RECENT_SECONDS;
    const opened = await deps.openedIds();
    if (gameId && opened.has(gameId)) return;

    const game = await deps.waitForGame(username, gameId, since, opened);
    if (game === 'skip') return;
    if (!game?.pgn) throw new Error('Finished game not found in the chess.com archive yet.');

    const id = gameIdFromUrl(game.url);
    if (opening.has(id)) return;
    opening.add(id);
    try {
      if ((await deps.openedIds()).has(id)) return;
      await deps.openReview({ ...game, pgn: game.pgn });
      // Only after success, so a failed attempt can be retried.
      await deps.markOpened(id);
    } finally {
      opening.delete(id);
    }
  };
}

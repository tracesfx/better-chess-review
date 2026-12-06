/** Messages sent to the background service worker. */
export type Message =
  /** Content script saw a finished game on chess.com. `gameId` is null if the URL didn't contain one. */
  | { type: 'GAME_OVER'; gameId: string | null }
  /** Popup: review the user's most recent finished game. */
  | { type: 'REVIEW_LATEST' }
  /** Popup or games list: review a PGN, with the game's address if it has one. */
  | { type: 'REVIEW_PGN'; pgn: string; url?: string };

export type MessageResponse = { ok: true } | { ok: false; error: string };

export interface StoredReview {
  pgn: string;
  /** chess.com username of the reviewing player, used to orient the board. */
  username?: string;
  url?: string;
}

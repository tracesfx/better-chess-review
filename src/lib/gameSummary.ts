// What the games list shows about one archived game.

import type { ArchivedGame } from './chesscom';
import { gameIdFromUrl } from './chesscom.ts';

export type Outcome = 'win' | 'loss' | 'draw';

export interface GameSummary {
  id: string;
  url: string;
  pgn: string;
  endTime: number;
  timeClass: string;
  timeControl: string;
  /** Which side the searched player had; null if they were neither (never expected). */
  userColor: 'white' | 'black' | null;
  user: { name: string; rating: number };
  opponent: { name: string; rating: number };
  outcome: Outcome;
  /** How it ended, e.g. "checkmate" or "timeout". */
  reason: string;
  opening: string | null;
  /** chess.com's accuracy for each side, if it has reviewed the game. */
  accuracy: { user: number; opponent: number } | null;
}

/** chess.com's per-player result codes, mapped to a plain description. */
const REASON: Record<string, string> = {
  win: '',
  checkmated: 'checkmate',
  resigned: 'resignation',
  timeout: 'timeout',
  abandoned: 'abandonment',
  agreed: 'agreement',
  repetition: 'repetition',
  stalemate: 'stalemate',
  insufficient: 'insufficient material',
  timevsinsufficient: 'timeout vs insufficient material',
  '50move': '50-move rule',
  lose: '',
};
const LOSSES = new Set(['checkmated', 'resigned', 'timeout', 'abandoned', 'lose']);

/** Opening name from the PGN's ECOUrl tag, which chess.com writes as a page address. */
export function openingFromPgn(pgn: string): string | null {
  const slug = pgn.match(/\[ECOUrl "[^"]*\/openings\/([^"/]+)"\]/)?.[1];
  if (!slug) return null;
  const words = slug.split('-');
  const end = words.findIndex((w) => /^\d/.test(w)); // trailing move list, e.g. "3.Bf4"
  return words.slice(0, end === -1 ? words.length : end).join(' ') || null;
}

export function summarizeGame(game: ArchivedGame, username: string): GameSummary | null {
  if (!game.pgn) return null;
  const name = username.toLowerCase();
  const color = game.white.username.toLowerCase() === name ? 'white' : game.black.username.toLowerCase() === name ? 'black' : null;
  const mine = game[color ?? 'white'];
  const theirs = game[color === 'black' ? 'white' : 'black'];
  const outcome: Outcome = mine.result === 'win' ? 'win' : LOSSES.has(mine.result) ? 'loss' : 'draw';
  const cause = outcome === 'win' ? theirs.result : mine.result;
  const accuracies = game.accuracies;
  return {
    id: gameIdFromUrl(game.url),
    url: game.url,
    pgn: game.pgn,
    endTime: game.end_time,
    timeClass: game.time_class,
    timeControl: game.pgn.match(/\[TimeControl "([^"]+)"\]/)?.[1] ?? '',
    userColor: color,
    user: { name: mine.username, rating: mine.rating },
    opponent: { name: theirs.username, rating: theirs.rating },
    outcome,
    reason: REASON[cause] ?? cause,
    opening: openingFromPgn(game.pgn),
    accuracy: accuracies
      ? { user: accuracies[color === 'black' ? 'black' : 'white'], opponent: accuracies[color === 'black' ? 'white' : 'black'] }
      : null,
  };
}

/** "3 min", "1 min + 2 s", "1 day" from a PGN time control. */
export function describeTimeControl(timeControl: string): string {
  if (timeControl.includes('/')) {
    const days = Number(timeControl.split('/')[1]) / 86400;
    return `${days} day${days === 1 ? '' : 's'}`;
  }
  const [base, increment] = timeControl.split('+').map(Number);
  if (!base) return timeControl;
  const start = base % 60 === 0 ? `${base / 60} min` : `${base} s`;
  return increment ? `${start} + ${increment} s` : start;
}

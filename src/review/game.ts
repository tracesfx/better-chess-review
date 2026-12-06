import { Chess, type Move } from 'chess.js';
import { MATED_CP } from '../lib/analysis.ts';
import type { Evaluation } from '../lib/engine';
import { parseClocks, type Clocks } from './clocks.ts';

export interface ParsedGame {
  headers: Record<string, string | null>;
  moves: Move[];
  /** fens[0] is the start position; fens[i + 1] is the position after moves[i]. */
  fens: string[];
  /** Known evaluation for positions where the game is over (no engine needed), else null. */
  terminal: (Evaluation | null)[];
  /** Time left after each move, when the PGN records it. */
  clocks: Clocks;
}

export function parseGame(pgn: string): ParsedGame {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const moves = chess.history({ verbose: true });
  const headers = chess.getHeaders();
  const fens = moves.length ? [moves[0].before, ...moves.map((m) => m.after)] : [chess.fen()];
  return {
    headers,
    moves,
    fens,
    terminal: fens.map(terminalEval),
    clocks: parseClocks(moves, chess.getComments(), headers.TimeControl),
  };
}

export function terminalEval(fen: string): Evaluation | null {
  const c = new Chess(fen);
  if (c.isCheckmate()) return { cp: c.turn() === 'w' ? -MATED_CP : MATED_CP };
  if (c.isDraw() || c.isStalemate()) return { cp: 0 };
  return null;
}

export function uci(m: Move): string {
  return m.from + m.to + (m.promotion ?? '');
}

/** Converts a UCI move to SAN in the given position, or returns the UCI string if illegal. */
export function uciToSan(fen: string, move: string): string {
  try {
    return new Chess(fen).move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] }).san;
  } catch {
    return move;
  }
}

import { Chess, type Move, type Square } from 'chess.js';

export const PIECE_VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** Material the side to move can win by capturing on `square`, assuming both sides may stop. */
function exchangeGain(chess: Chess, square: Square): number {
  const captures = chess.moves({ verbose: true }).filter((m) => m.to === square && m.captured);
  if (captures.length === 0) return 0;
  // Recapture with the least valuable piece; the king last.
  const cost = (m: Move) => (m.piece === 'k' ? 100 : PIECE_VALUE[m.piece]);
  const move = captures.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  chess.move(move);
  const gain = PIECE_VALUE[move.captured!] - exchangeGain(chess, square);
  chess.undo();
  return Math.max(0, gain);
}

/** Pieces (not pawns or kings) of the side NOT to move that can be won, with the material at stake. */
function hanging(fen: string): Map<Square, number> {
  const chess = new Chess(fen);
  const them = chess.turn() === 'w' ? 'b' : 'w';
  const out = new Map<Square, number>();
  for (const piece of chess.board().flat()) {
    if (!piece || piece.color !== them || piece.type === 'p' || piece.type === 'k') continue;
    const gain = exchangeGain(chess, piece.square);
    if (gain > 0) out.set(piece.square, gain);
  }
  return out;
}

/** The same position with the other side to move, or null if that isn't legal (side to move in check). */
function passTurn(fen: string): string | null {
  if (new Chess(fen).inCheck()) return null;
  const parts = fen.split(' ');
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  parts[3] = '-';
  return parts.join(' ');
}

/**
 * True if the move offers material: afterwards the opponent can win at least two points more than
 * the move captured, on the piece that moved or on one that was safe before.
 */
export function isSacrifice(move: Pick<Move, 'before' | 'after' | 'to' | 'captured' | 'promotion'>): boolean {
  if (move.promotion) return false;
  const passed = passTurn(move.before);
  const already = passed ? hanging(passed) : new Map<Square, number>();
  const captured = move.captured ? PIECE_VALUE[move.captured] : 0;
  for (const [square, gain] of hanging(move.after)) {
    if (square !== move.to && (!passed || already.has(square))) continue;
    if (gain - captured >= 2) return true;
  }
  return false;
}

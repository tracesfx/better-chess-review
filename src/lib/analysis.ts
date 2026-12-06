// Move classification and accuracy. Formulas follow Lichess's published approach
// (win% from centipawns, accuracy from win% loss); thresholds approximate chess.com's labels.

import type { Evaluation } from './engine';

export type Classification =
  | 'brilliant'
  | 'great'
  | 'book'
  | 'best'
  | 'excellent'
  | 'good'
  | 'forced'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

export const CLASSIFICATION_LABEL: Record<Classification, string> = {
  brilliant: 'Brilliant',
  great: 'Great',
  book: 'Book',
  best: 'Best',
  excellent: 'Excellent',
  good: 'Good',
  forced: 'Forced',
  inaccuracy: 'Inaccuracy',
  mistake: 'Mistake',
  miss: 'Miss',
  blunder: 'Blunder',
};

/** Completes "<move> is …", the way chess.com words its labels. */
export const CLASSIFICATION_PHRASE: Record<Classification, string> = {
  brilliant: 'brilliant',
  great: 'a great move',
  book: 'a book move',
  best: 'best',
  excellent: 'excellent',
  good: 'good',
  forced: 'forced',
  inaccuracy: 'an inaccuracy',
  mistake: 'a mistake',
  miss: 'a miss',
  blunder: 'a blunder',
};

export const CLASSIFICATION_COLOR: Record<Classification, string> = {
  brilliant: '#26c2a3',
  great: '#749bbf',
  book: '#d5a47d',
  best: '#81b64c',
  excellent: '#81b64c',
  good: '#95b776',
  forced: '#81b64c',
  inaccuracy: '#f7c631',
  mistake: '#ffa459',
  miss: '#ff7769',
  blunder: '#fa412d',
};

/** Win probability for White, 0–100. */
export function whiteWinPercent(e: Evaluation): number {
  if (e.mate !== undefined) {
    if (e.mate === 0) return 50; // shouldn't happen once normalised; treat as unknown
    return e.mate > 0 ? 100 : 0;
  }
  if (e.cp !== undefined && Math.abs(e.cp) >= MATED_CP) return e.cp > 0 ? 100 : 0;
  const cp = Math.max(-1000, Math.min(1000, e.cp ?? 0));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/** Win% lost by the side that moved, between the position before and after its move (≥ 0). */
export function winPercentLoss(before: Evaluation, after: Evaluation, moverIsWhite: boolean): number {
  const b = whiteWinPercent(before);
  const a = whiteWinPercent(after);
  return Math.max(0, moverIsWhite ? b - a : a - b);
}

export function classifyMove(loss: number, playedBest: boolean): Classification {
  if (playedBest) return 'best';
  if (loss < 2) return 'excellent';
  if (loss < 5) return 'good';
  if (loss < 10) return 'inaccuracy';
  if (loss < 20) return 'mistake';
  return 'blunder';
}

/** Lichess per-move accuracy from win% loss. */
export function moveAccuracy(loss: number): number {
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669 + 1));
}

/**
 * How much the evaluation was swinging around move `index` (standard deviation of White's win%
 * over a sliding window). Moves in sharp stretches count for more.
 */
function volatility(index: number, winPercents: (number | undefined)[]): number {
  const size = Math.max(2, Math.min(8, Math.floor((winPercents.length - 1) / 10)));
  const start = Math.max(0, Math.min(winPercents.length - size, index + 2 - size));
  const window = winPercents.slice(start, start + size).filter((w): w is number => w !== undefined);
  if (window.length === 0) return 0.5;
  const mean = window.reduce((a, b) => a + b, 0) / window.length;
  const deviation = Math.sqrt(window.reduce((a, w) => a + (w - mean) ** 2, 0) / window.length);
  return Math.max(0.5, Math.min(12, deviation));
}

/**
 * Lichess-style game accuracy: the average of a volatility-weighted mean and a harmonic mean of
 * the per-move accuracies, so that a few bad moves are not drowned out by many easy ones.
 */
export function gameAccuracy(
  moves: { loss: number; index: number }[],
  winPercents: (number | undefined)[],
): number | null {
  if (moves.length === 0) return null;
  let weighted = 0;
  let weights = 0;
  let reciprocals = 0;
  for (const m of moves) {
    const accuracy = moveAccuracy(m.loss);
    const weight = volatility(m.index, winPercents);
    weighted += accuracy * weight;
    weights += weight;
    reciprocals += 1 / Math.max(accuracy, 1);
  }
  return (weighted / weights + moves.length / reciprocals) / 2;
}

/** Centipawn stand-in for a position where the game has ended in checkmate. */
export const MATED_CP = 100_000;

export function formatEval(e: Evaluation | undefined): string {
  if (!e) return '…';
  if (e.cp !== undefined && Math.abs(e.cp) >= MATED_CP) return e.cp > 0 ? '1-0' : '0-1';
  if (e.mate !== undefined) return e.mate === 0 ? '#' : `${e.mate > 0 ? '' : '-'}M${Math.abs(e.mate)}`;
  const pawns = (e.cp ?? 0) / 100;
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

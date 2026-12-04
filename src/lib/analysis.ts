// Move classification and accuracy. Formulas follow Lichess's published approach
// (win% from centipawns, accuracy from win% loss); thresholds approximate chess.com's labels.

import type { Evaluation } from './engine';

export type Classification =
  | 'brilliant' // TODO: sacrifice heuristics
  | 'great' // TODO: "only move" detection via MultiPV gap
  | 'book' // TODO: opening database (lichess-org/chess-openings, CC0)
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'miss' // TODO: failed to punish opponent's error
  | 'blunder';

export const CLASSIFICATION_LABEL: Record<Classification, string> = {
  brilliant: 'Brilliant',
  great: 'Great',
  book: 'Book',
  best: 'Best',
  excellent: 'Excellent',
  good: 'Good',
  inaccuracy: 'Inaccuracy',
  mistake: 'Mistake',
  miss: 'Miss',
  blunder: 'Blunder',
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
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
}

/** Simple mean of per-move accuracies. TODO: volatility weighting + harmonic mean like Lichess. */
export function gameAccuracy(losses: number[]): number | null {
  if (losses.length === 0) return null;
  return losses.reduce((sum, l) => sum + moveAccuracy(l), 0) / losses.length;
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

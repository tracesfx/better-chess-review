// Labels one move. The thresholds approximate chess.com's labels; their real rules are not public.

import { Chess, type Move } from 'chess.js';
import { classifyMove, whiteWinPercent, type Classification } from './analysis.ts';
import type { AnalysisResult, Evaluation } from './engine';
import { isSacrifice } from './material.ts';

export interface MoveContext {
  move: Move;
  /** Engine result for the position before the move. */
  before: AnalysisResult;
  /** Evaluation after the move. */
  after: Evaluation;
  isBook: boolean;
  /** The opponent's previous move: what it captured where, and the win% it gave away. */
  previous?: { to: string; captured?: string; loss: number };
}

export function reviewMove({ move, before, after, isBook, previous }: MoveContext): {
  classification: Classification;
  loss: number;
} {
  const white = move.color === 'w';
  const mover = (e: Evaluation) => (white ? whiteWinPercent(e) : 100 - whiteWinPercent(e));
  const best = before.lines[0];
  const second = before.lines[1];
  const playedBest = before.bestMove === move.from + move.to + (move.promotion ?? '');
  const winAfter = mover(after);
  // The engine's own move loses nothing, whatever the deeper search of the next position says.
  const loss = playedBest ? 0 : Math.max(0, mover(best) - winAfter);
  const result = (classification: Classification) => ({ classification, loss });

  if (new Chess(move.before).moves().length === 1) return { classification: 'forced', loss: 0 };
  if (isBook) return { classification: 'book', loss: 0 };

  const nearBest = playedBest || loss < 2;
  const alreadyWon = second !== undefined && mover(second) >= 95;
  if (nearBest && winAfter >= 45 && !alreadyWon && isSacrifice(move)) return result('brilliant');

  const recapture = !!move.captured && !!previous?.captured && previous.to === move.to;
  const mates = move.san.endsWith('#');
  if (playedBest && second && !mates && !recapture && !alreadyWon && winAfter >= 35 && mover(best) - mover(second) >= 15) {
    return result('great');
  }

  // Miss: the opponent slipped, or a forced mate was on the board, and the chance was let go
  // without ending up worse than before the opportunity arose.
  const missedMate = best.mate !== undefined && best.mate > 0 === white && after.mate === undefined && winAfter < 99;
  const missedChance = previous !== undefined && previous.loss >= 10 && loss >= 10;
  if (missedChance && winAfter >= mover(best) - previous.loss - 5) return result('miss');
  if (missedMate && loss >= 5 && winAfter >= 45) return result('miss');

  return result(classifyMove(loss, playedBest));
}

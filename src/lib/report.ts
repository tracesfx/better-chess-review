// Everything the review page shows about a game, derived from engine results as they arrive.

import type { Move } from 'chess.js';
import { gameAccuracy, whiteWinPercent, type Classification } from './analysis.ts';
import { reviewMove, type MoveContext } from './classify.ts';
import type { AnalysisResult, Evaluation } from './engine';
import { gamePhases, PHASES, type Phase } from './phases.ts';
import { playedLikeRating, timeClassOf } from './rating.ts';

export interface MoveReview {
  classification: Classification;
  loss: number;
  moverIsWhite: boolean;
  phase: Phase;
}

export interface SideReport {
  accuracy: number | null;
  playedLike: number | null;
  counts: Partial<Record<Classification, number>>;
  phases: Record<Phase, number | null>;
}

export interface Report {
  moves: (MoveReview | null)[];
  white: SideReport;
  black: SideReport;
  /** Indices of moves worth stopping at. */
  keyMoments: number[];
}

export interface ReportInput {
  moves: Move[];
  fens: string[];
  evals: (Evaluation | undefined)[];
  results: (AnalysisResult | null)[];
  book: boolean[];
  headers: Record<string, string | null>;
}

type Reviewed = ReturnType<typeof reviewMove>;

/**
 * Labels already worked out. The report is rebuilt after every analysed position, and labelling
 * is too slow to repeat for the whole game each time.
 */
const memo = new WeakMap<AnalysisResult, { inputs: unknown[]; reviewed: Reviewed }>();

function reviewOnce(context: MoveContext): Reviewed {
  const { move, before, after, isBook, previous } = context;
  const inputs = [move, after, isBook, previous?.loss];
  const hit = memo.get(before);
  if (hit && hit.inputs.every((value, i) => value === inputs[i])) return hit.reviewed;
  const reviewed = reviewMove(context);
  memo.set(before, { inputs, reviewed });
  return reviewed;
}

const KEY: Classification[] = ['brilliant', 'great', 'miss', 'mistake', 'blunder'];

export function buildReport({ moves, fens, evals, results, book, headers }: ReportInput): Report {
  const phases = gamePhases(fens);
  const reviews: (MoveReview | null)[] = [];
  moves.forEach((move, i) => {
    const before = results[i];
    const after = evals[i + 1];
    if (!before?.lines[0] || !after) return reviews.push(null);
    const last = moves[i - 1];
    const lastReview = reviews[i - 1];
    const previous = last && lastReview ? { to: last.to, captured: last.captured, loss: lastReview.loss } : undefined;
    reviews.push({
      ...reviewOnce({ move, before, after, isBook: book[i] ?? false, previous }),
      moverIsWhite: move.color === 'w',
      phase: phases[i],
    });
  });

  const winPercents = evals.map((e) => (e ? whiteWinPercent(e) : undefined));
  const timeClass = timeClassOf(headers.TimeControl);

  const side = (white: boolean): SideReport => {
    const own = reviews.flatMap((r, i) => (r && r.moverIsWhite === white ? [{ ...r, index: i }] : []));
    const accuracyOf = (list: typeof own) => gameAccuracy(list.map((r) => ({ loss: r.loss, index: r.index })), winPercents);
    const counts: SideReport['counts'] = {};
    for (const r of own) counts[r.classification] = (counts[r.classification] ?? 0) + 1;
    const accuracy = accuracyOf(own);
    const choices = own.filter((r) => r.classification !== 'book' && r.classification !== 'forced');
    const choiceAccuracy = accuracyOf(choices);
    const rating = Number(headers[white ? 'WhiteElo' : 'BlackElo']) || undefined;
    return {
      accuracy,
      playedLike:
        choiceAccuracy === null
          ? null
          : playedLikeRating({
              accuracy: choiceAccuracy,
              moves: choices.length,
              blunders: counts.blunder ?? 0,
              timeClass,
              rating,
            }),
      counts,
      phases: Object.fromEntries(
        PHASES.map((p) => [p, accuracyOf(own.filter((r) => r.phase === p))]),
      ) as SideReport['phases'],
    };
  };

  return {
    moves: reviews,
    white: side(true),
    black: side(false),
    keyMoments: reviews.flatMap((r, i) => (r && KEY.includes(r.classification) ? [i] : [])),
  };
}

/** The label that stands for a phase's accuracy. */
export function phaseGrade(accuracy: number): Classification {
  if (accuracy >= 90) return 'best';
  if (accuracy >= 80) return 'excellent';
  if (accuracy >= 70) return 'good';
  if (accuracy >= 60) return 'inaccuracy';
  if (accuracy >= 50) return 'mistake';
  return 'blunder';
}

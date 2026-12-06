// "Played like": an estimate of the rating this single game looked like. It is a heuristic of our
// own, not chess.com's method, and it has not been fitted to rated game data.

export type TimeClass = 'bullet' | 'blitz' | 'rapid' | 'daily';

export interface RatingInput {
  /** Game accuracy, 0–100. */
  accuracy: number;
  /** Moves that involved a choice (not book, not forced). */
  moves: number;
  /** Of those, how many were blunders. */
  blunders: number;
  timeClass: TimeClass;
  /** The player's actual rating, if known. */
  rating?: number;
}

/** Accuracy -> rating at rapid pace with a typical blunder rate. Linear between the points. */
const CURVE: [number, number][] = [
  [30, 100], [50, 400], [60, 650], [70, 1050], [75, 1300],
  [80, 1550], [85, 1850], [90, 2250], [95, 2700], [100, 3200],
];

/** Faster games are less accurate at the same strength. */
const PACE_BONUS: Record<TimeClass, number> = { bullet: 250, blitz: 100, rapid: 0, daily: -100 };

/** How many moves of evidence the player's actual rating is worth. */
const PRIOR_WEIGHT = 20;
const MIN_MOVES = 5;
/** Assumed share of blunders in the curve above. */
const TYPICAL_BLUNDER_RATE = 0.05;

function fromAccuracy(accuracy: number): number {
  if (accuracy <= CURVE[0][0]) return CURVE[0][1];
  for (let i = 1; i < CURVE.length; i++) {
    const [a1, r1] = CURVE[i];
    const [a0, r0] = CURVE[i - 1];
    if (accuracy <= a1) return r0 + ((accuracy - a0) / (a1 - a0)) * (r1 - r0);
  }
  return CURVE[CURVE.length - 1][1];
}

export function playedLikeRating({ accuracy, moves, blunders, timeClass, rating }: RatingInput): number | null {
  if (moves < MIN_MOVES) return null;
  const blunderPenalty = Math.max(-100, Math.min(300, (blunders / moves - TYPICAL_BLUNDER_RATE) * 1500));
  let estimate = fromAccuracy(accuracy) + PACE_BONUS[timeClass] - blunderPenalty;
  // A short game says little on its own, so lean on the actual rating.
  if (rating) estimate = (estimate * moves + rating * PRIOR_WEIGHT) / (moves + PRIOR_WEIGHT);
  return Math.round(Math.max(100, Math.min(3200, estimate)) / 50) * 50;
}

/** Time class from a PGN TimeControl tag such as "60", "180+2" or "1/86400". */
export function timeClassOf(timeControl: string | null | undefined): TimeClass {
  if (!timeControl || timeControl === '-') return 'rapid';
  if (timeControl.includes('/')) return 'daily';
  const [base, increment = 0] = timeControl.split('+').map(Number);
  const seconds = base + 40 * increment;
  return seconds < 180 ? 'bullet' : seconds < 600 ? 'blitz' : 'rapid';
}

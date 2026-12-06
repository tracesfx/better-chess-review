// Player clocks, read from the "[%clk h:mm:ss]" comments chess.com puts after each move.

import type { Move } from 'chess.js';

export interface Clocks {
  /** Seconds left for the mover after each move; null where the PGN has no clock. */
  after: (number | null)[];
  /** Starting time and per-move increment in seconds, if the time control is known. */
  base: number | null;
  increment: number;
}

const CLK = /\[%clk (\d+):(\d+):(\d+(?:\.\d+)?)\]/;

export function parseClocks(
  moves: Move[],
  comments: { fen: string; comment: string }[],
  timeControl: string | null | undefined,
): Clocks {
  const byFen = new Map<string, number>();
  for (const { fen, comment } of comments) {
    const m = comment.match(CLK);
    if (m) byFen.set(fen, Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]));
  }
  // "180+2" is three minutes with a two-second increment; "1/86400" (daily) has no clock.
  const match = timeControl?.match(/^(\d+)(?:\+(\d+))?$/);
  return {
    after: moves.map((m) => byFen.get(m.after) ?? null),
    base: match ? Number(match[1]) : null,
    increment: match?.[2] ? Number(match[2]) : 0,
  };
}

/** True if the game carries any clock information worth showing. */
export function hasClocks(clocks: Clocks): boolean {
  return clocks.after.some((c) => c !== null);
}

/** Time left for `color` once `ply` moves have been played, or null if unknown. */
export function clockAt(clocks: Clocks, moves: Move[], ply: number, color: 'w' | 'b'): number | null {
  for (let i = Math.min(ply, moves.length) - 1; i >= 0; i--) {
    if (moves[i].color === color) return clocks.after[i];
  }
  return clocks.base;
}

/** Seconds the mover spent on move `index`, or null if it can't be worked out. */
export function timeSpent(clocks: Clocks, moves: Move[], index: number): number | null {
  const now = clocks.after[index];
  if (now === null || now === undefined) return null;
  let before: number | null = clocks.base;
  for (let i = index - 1; i >= 0; i--) {
    if (moves[i].color === moves[index].color) {
      before = clocks.after[i];
      break;
    }
  }
  if (before === null) return null;
  return Math.max(0, before + clocks.increment - now);
}

/** "2:59", "1:02:03", or with tenths under ten seconds: "0:07.4". */
export function formatClock(seconds: number): string {
  if (seconds < 10) return `0:0${seconds.toFixed(1)}`;
  const whole = Math.floor(seconds);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

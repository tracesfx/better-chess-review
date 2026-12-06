export type Phase = 'opening' | 'middlegame' | 'endgame';
export const PHASES: Phase[] = ['opening', 'middlegame', 'endgame'];

/** Phase of each position. A game never goes back to an earlier phase. */
export function gamePhases(fens: string[]): Phase[] {
  let reached = 0;
  return fens.map((fen) => {
    const [placement, , , , , fullmove] = fen.split(' ');
    const ranks = placement.split('/');
    const pieces = placement.match(/[nbrq]/gi)?.length ?? 0;
    const developed = [ranks[0], ranks[7]].some((r) => r.replace(/\d/g, '').length < 4);
    const phase = pieces <= 6 ? 2 : pieces <= 10 || developed || Number(fullmove) > 15 ? 1 : 0;
    reached = Math.max(reached, phase);
    return PHASES[reached];
  });
}

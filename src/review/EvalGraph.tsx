import { whiteWinPercent } from '../lib/analysis';
import type { Evaluation } from '../lib/engine';

interface Props {
  evals: (Evaluation | undefined)[];
  current: number;
  onSelect: (ply: number) => void;
}

/** White's win% over the game; white area from the bottom. Click to jump to a position. */
export function EvalGraph({ evals, current, onSelect }: Props) {
  const n = Math.max(evals.length - 1, 1);
  // Positions still being analysed reuse the previous value so the graph doesn't spike.
  let last = 50;
  const points = evals.map((e, i) => {
    if (e) last = whiteWinPercent(e);
    return `${(i / n) * 100},${100 - last}`;
  });
  const area = `M0,100 L${points.join(' L')} L100,100 Z`;

  return (
    <svg
      className="eval-graph"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      onClick={(ev) => {
        const rect = ev.currentTarget.getBoundingClientRect();
        onSelect(Math.round(((ev.clientX - rect.left) / rect.width) * n));
      }}
    >
      <rect width="100" height="100" className="eval-graph-bg" />
      <path d={area} className="eval-graph-area" />
      <line x1="0" x2="100" y1="50" y2="50" className="eval-graph-mid" />
      <line x1={(current / n) * 100} x2={(current / n) * 100} y1="0" y2="100" className="eval-graph-cursor" />
    </svg>
  );
}

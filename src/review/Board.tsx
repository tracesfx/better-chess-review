import { Chess } from 'chess.js';

// Placeholder board: unicode pieces on a CSS grid. Swap for a proper board library
// (and our own piece set) once the review flow is solid.

const GLYPH: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const FILES = 'abcdefgh';

interface Props {
  fen: string;
  flipped: boolean;
  /** Squares of the move that led to this position. */
  lastMove?: { from: string; to: string };
  /** Arrow to draw, e.g. the engine's preferred move (UCI). */
  arrow?: string | null;
}

function squareXY(square: string, flipped: boolean): [number, number] {
  const file = FILES.indexOf(square[0]);
  const rank = Number(square[1]) - 1;
  return flipped ? [7 - file, rank] : [file, 7 - rank];
}

export function Board({ fen, flipped, lastMove, arrow }: Props) {
  const board = new Chess(fen).board(); // board[0] is rank 8
  const rows = flipped ? [...board].reverse().map((r) => [...r].reverse()) : board;

  return (
    <div className="board">
      {rows.flatMap((row, y) =>
        row.map((piece, x) => {
          const file = flipped ? 7 - x : x;
          const rank = flipped ? y + 1 : 8 - y;
          const square = `${FILES[file]}${rank}`;
          const dark = (file + rank) % 2 === 1 ? ' dark' : ''; // a1 (0 + 1) is dark
          const hl = lastMove && (lastMove.from === square || lastMove.to === square) ? ' highlight' : '';
          return (
            <div key={square} className={`square${dark}${hl}`}>
              {piece && <span className={`piece ${piece.color}`}>{GLYPH[piece.type]}</span>}
              {x === 0 && <span className="coord rank">{rank}</span>}
              {y === 7 && <span className="coord file">{FILES[file]}</span>}
            </div>
          );
        }),
      )}
      {arrow && <Arrow move={arrow} flipped={flipped} />}
    </div>
  );
}

function Arrow({ move, flipped }: { move: string; flipped: boolean }) {
  const [x1, y1] = squareXY(move.slice(0, 2), flipped);
  const [x2, y2] = squareXY(move.slice(2, 4), flipped);
  return (
    <svg className="arrow-layer" viewBox="0 0 8 8">
      <defs>
        <marker id="head" markerWidth="3" markerHeight="3" refX="1.5" refY="1.5" orient="auto">
          <path d="M0,0 L3,1.5 L0,3 z" fill="rgba(40,160,80,0.85)" />
        </marker>
      </defs>
      <line
        x1={x1 + 0.5}
        y1={y1 + 0.5}
        x2={x2 + 0.5}
        y2={y2 + 0.5}
        stroke="rgba(40,160,80,0.85)"
        strokeWidth="0.18"
        markerEnd="url(#head)"
      />
    </svg>
  );
}

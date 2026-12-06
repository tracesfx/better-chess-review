import { Chess, type Square } from 'chess.js';
import { useEffect, useState } from 'react';
import { CLASSIFICATION_COLOR, type Classification } from '../lib/analysis';
import { Badge } from './Badge';
import { Piece } from './Pieces';

const FILES = 'abcdefgh';

interface Props {
  fen: string;
  flipped: boolean;
  /** Squares of the move that led to this position. */
  lastMove?: { from: string; to: string };
  /** Label for that move, shown on its destination. */
  badge?: Classification;
  /** Arrow to draw, e.g. the engine's preferred move (UCI). */
  arrow?: string | null;
  /** Called with a legal move the user made. */
  onMove?: (from: string, to: string, promotion?: string) => void;
}

function squareXY(square: string, flipped: boolean): [number, number] {
  const file = FILES.indexOf(square[0]);
  const rank = Number(square[1]) - 1;
  return flipped ? [7 - file, rank] : [file, 7 - rank];
}

export function Board({ fen, flipped, lastMove, badge, arrow, onMove }: Props) {
  const chess = new Chess(fen);
  const board = chess.board(); // board[0] is rank 8
  const rows = flipped ? [...board].reverse().map((r) => [...r].reverse()) : board;
  const [selected, setSelected] = useState<Square | null>(null);
  const [promotion, setPromotion] = useState<{ from: string; to: string } | null>(null);

  useEffect(() => {
    setSelected(null);
    setPromotion(null);
  }, [fen]);

  const targets = selected ? chess.moves({ square: selected, verbose: true }) : [];

  /** Plays the selected piece to `to` if that is legal. */
  const tryMove = (to: string): boolean => {
    const move = targets.find((m) => m.to === to);
    if (!move || !selected) return false;
    if (move.promotion) setPromotion({ from: selected, to });
    else onMove?.(selected, to);
    setSelected(null);
    return true;
  };

  const press = (square: Square) => {
    if (!onMove || tryMove(square)) return;
    setPromotion(null);
    setSelected(chess.get(square)?.color === chess.turn() && square !== selected ? square : null);
  };

  return (
    <div className="board">
      {rows.flatMap((row, y) =>
        row.map((piece, x) => {
          const file = flipped ? 7 - x : x;
          const rank = flipped ? y + 1 : 8 - y;
          const square = `${FILES[file]}${rank}` as Square;
          const dark = (file + rank) % 2 === 1 ? ' dark' : ''; // a1 (0 + 1) is dark
          const moved = lastMove && (lastMove.from === square || lastMove.to === square);
          return (
            <div
              key={square}
              data-square={square}
              className={`square${dark}${selected === square ? ' selected' : ''}`}
              onPointerDown={(e) => {
                e.preventDefault();
                (e.target as Element).releasePointerCapture?.(e.pointerId); // so touch drags can end elsewhere
                press(square);
              }}
              onPointerUp={() => {
                if (selected && selected !== square) tryMove(square);
              }}
            >
              {moved && <span className="highlight" style={badge ? { background: CLASSIFICATION_COLOR[badge] } : undefined} />}
              {piece && <Piece type={piece.type} color={piece.color} />}
              {targets.some((m) => m.to === square) && <span className={`target${piece ? ' capture' : ''}`} />}
              {x === 0 && <span className="coord rank">{rank}</span>}
              {y === 7 && <span className="coord file">{FILES[file]}</span>}
              {badge && lastMove?.to === square && <Badge type={badge} className="square-badge" />}
            </div>
          );
        }),
      )}
      {arrow && <Arrow move={arrow} flipped={flipped} />}
      {promotion && (
        <div className="promotion">
          {['q', 'r', 'b', 'n'].map((type) => (
            <button
              key={type}
              onClick={() => {
                onMove?.(promotion.from, promotion.to, type);
                setPromotion(null);
              }}
            >
              <Piece type={type} color={chess.turn()} />
            </button>
          ))}
        </div>
      )}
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
          <path d="M0,0 L3,1.5 L0,3 z" fill="#f08c28" />
        </marker>
      </defs>
      <line
        x1={x1 + 0.5}
        y1={y1 + 0.5}
        x2={x2 + 0.5}
        y2={y2 + 0.5}
        stroke="#f08c28"
        strokeOpacity="0.9"
        strokeWidth="0.18"
        markerEnd="url(#head)"
      />
    </svg>
  );
}

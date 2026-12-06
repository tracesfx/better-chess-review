import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { useEffect, useMemo, useRef, useState } from 'react';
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

type Placement = Map<Square, { type: PieceSymbol; color: Color }>;

function placementOf(fen: string): Placement {
  const map: Placement = new Map();
  for (const piece of new Chess(fen).board().flat()) if (piece) map.set(piece.square, piece);
  return map;
}

interface Motion {
  /** Pieces that slid: destination square -> where they came from. */
  slides: Map<Square, Square>;
  /** Pieces that were taken: where they stood. */
  captured: Map<Square, { type: PieceSymbol; color: Color }>;
}

/**
 * Works out which pieces moved between two positions. Only single moves are animated (a move,
 * a castle, or stepping back through one); a jump across many moves has nothing to follow.
 */
function motionBetween(from: Placement, to: Placement): Motion | null {
  const arrived = [...to].filter(([sq, p]) => from.get(sq)?.type !== p.type || from.get(sq)?.color !== p.color);
  const left = [...from].filter(([sq, p]) => to.get(sq)?.type !== p.type || to.get(sq)?.color !== p.color);
  if (arrived.length === 0 || arrived.length > 2) return null;
  const slides = new Map<Square, Square>();
  const used = new Set<Square>();
  for (const [dest, piece] of arrived) {
    // A promotion arrives as a different piece than the pawn that left.
    const source = left.find(([sq, p]) => !used.has(sq) && p.color === piece.color && p.type === piece.type)
      ?? left.find(([sq, p]) => !used.has(sq) && p.color === piece.color && p.type === 'p');
    if (!source) continue;
    used.add(source[0]);
    slides.set(dest, source[0]);
  }
  const captured = new Map(left.filter(([sq]) => !used.has(sq) && !to.has(sq)));
  // A capture lands on an occupied square: the taken piece left it, the capturer arrived.
  for (const [sq, p] of left) if (!used.has(sq) && to.has(sq)) captured.set(sq, p);
  return slides.size ? { slides, captured } : null;
}

function squareXY(square: string, flipped: boolean): [number, number] {
  const file = FILES.indexOf(square[0]);
  const rank = Number(square[1]) - 1;
  return flipped ? [7 - file, rank] : [file, 7 - rank];
}

interface Drag {
  square: Square;
  piece: { type: PieceSymbol; color: Color };
  /** Pointer position inside the board, in pixels. */
  x: number;
  y: number;
  moved: boolean;
}

export function Board({ fen, flipped, lastMove, badge, arrow, onMove }: Props) {
  const chess = useMemo(() => new Chess(fen), [fen]);
  const placement = useMemo(() => placementOf(fen), [fen]);
  const [selected, setSelected] = useState<Square | null>(null);
  const [promotion, setPromotion] = useState<{ from: string; to: string } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  /** The position shown before this one, to see what moved. */
  const previous = useRef<{ fen: string; placement: Placement } | null>(null);
  /** Set when the user dropped a piece: it is already where it belongs, so it must not slide. */
  const dropped = useRef(false);

  const motion = useMemo(() => {
    const before = previous.current;
    if (!before || before.fen === fen || dropped.current) return null;
    return motionBetween(before.placement, placement);
  }, [fen, placement]);

  useEffect(() => {
    previous.current = { fen, placement };
    dropped.current = false;
    setSelected(null);
    setPromotion(null);
    setDrag(null);
  }, [fen, placement]);

  const targets = selected ? chess.moves({ square: selected, verbose: true }) : [];

  /** The square under a pointer, or null outside the board. */
  const squareAt = (clientX: number, clientY: number): Square | null => {
    const rect = boardRef.current!.getBoundingClientRect();
    const col = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const row = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    return `${FILES[flipped ? 7 - col : col]}${flipped ? row + 1 : 8 - row}` as Square;
  };

  /** Plays the selected piece to `to` if that is legal. */
  const tryMove = (to: Square, byDrag: boolean): boolean => {
    const move = targets.find((m) => m.to === to);
    if (!move || !selected) return false;
    dropped.current = byDrag;
    if (move.promotion) setPromotion({ from: selected, to });
    else onMove?.(selected, to);
    setSelected(null);
    return true;
  };

  const inside = (e: React.PointerEvent) => {
    const rect = boardRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!onMove || e.button !== 0 || promotion) return;
    const square = squareAt(e.clientX, e.clientY);
    if (!square) return;
    if (tryMove(square, false)) return;
    const piece = chess.get(square);
    if (piece && piece.color === chess.turn()) {
      setSelected(square);
      setDrag({ square, piece, ...inside(e), moved: false });
      boardRef.current!.setPointerCapture(e.pointerId);
    } else {
      setSelected(null);
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const { x, y } = inside(e);
    // A click that wobbles a little is still a click.
    const moved = drag.moved || Math.hypot(x - drag.x, y - drag.y) > 4;
    setDrag({ ...drag, x, y, moved });
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!drag) return;
    const to = squareAt(e.clientX, e.clientY);
    const wasDrag = drag.moved;
    setDrag(null);
    if (!wasDrag) return; // a click: leave the piece selected
    if (!to || to === drag.square || !tryMove(to, true)) setSelected(to === drag.square ? drag.square : null);
  };

  const size = boardRef.current ? boardRef.current.getBoundingClientRect().width / 8 : 0;
  const board = chess.board(); // board[0] is rank 8
  const rows = flipped ? [...board].reverse().map((r) => [...r].reverse()) : board;

  return (
    <div
      ref={boardRef}
      className="board"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setDrag(null)}
    >
      {rows.flatMap((row, y) =>
        row.map((piece, x) => {
          const file = flipped ? 7 - x : x;
          const rank = flipped ? y + 1 : 8 - y;
          const square = `${FILES[file]}${rank}` as Square;
          const dark = (file + rank) % 2 === 1 ? ' dark' : ''; // a1 (0 + 1) is dark
          const moved = lastMove && (lastMove.from === square || lastMove.to === square);
          const from = motion?.slides.get(square);
          const slide = from
            ? {
                '--dx': `${(squareXY(from, flipped)[0] - x) * 100}%`,
                '--dy': `${(squareXY(from, flipped)[1] - y) * 100}%`,
              }
            : undefined;
          const ghost = motion?.captured.get(square);
          const dragging = drag?.moved && drag.square === square;
          return (
            <div key={square} data-square={square} className={`square${dark}${selected === square ? ' selected' : ''}`}>
              {moved && <span className="highlight" style={badge ? { background: CLASSIFICATION_COLOR[badge] } : undefined} />}
              {ghost && <Piece key={`${fen}:ghost`} type={ghost.type} color={ghost.color} className="piece captured" />}
              {piece && (
                <Piece
                  key={from ? `${fen}:${square}` : square}
                  type={piece.type}
                  color={piece.color}
                  className={`piece${from ? ' slide' : ''}${dragging ? ' lifted' : ''}`}
                  style={slide as React.CSSProperties | undefined}
                />
              )}
              {targets.some((m) => m.to === square) && <span className={`target${piece ? ' capture' : ''}`} />}
              {x === 0 && <span className="coord rank">{rank}</span>}
              {y === 7 && <span className="coord file">{FILES[file]}</span>}
              {badge && lastMove?.to === square && <Badge type={badge} className="square-badge" />}
            </div>
          );
        }),
      )}
      {arrow && <Arrow move={arrow} flipped={flipped} />}
      {drag?.moved && (
        <div
          className="drag-ghost"
          style={{ width: size, height: size, transform: `translate(${drag.x - size / 2}px, ${drag.y - size / 2}px)` }}
        >
          <Piece type={drag.piece.type} color={drag.piece.color} className="piece" />
        </div>
      )}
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
              <Piece type={type} color={chess.turn()} className="piece" />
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

import { Chess, type Move } from 'chess.js';
import { useEffect, useMemo, useState } from 'react';
import openings from '../data/openings.json';
import { CLASSIFICATION_COLOR, CLASSIFICATION_LABEL, CLASSIFICATION_PHRASE, formatEval, whiteWinPercent, winPercentLoss, type Classification } from '../lib/analysis';
import { reviewMove } from '../lib/classify';
import { describeTimeControl } from '../lib/gameSummary';
import type { AnalysisResult, EngineLine, Evaluation } from '../lib/engine';
import type { StoredReview } from '../lib/messages';
import { findOpening, type OpeningBook } from '../lib/openings';
import { buildReport } from '../lib/report';
import '../theme.css';
import { Badge } from './Badge';
import { Board } from './Board';
import { EvalGraph } from './EvalGraph';
import { clockAt, formatClock, hasClocks, timeSpent } from './clocks';
import { parseGame, terminalEval, uci, uciToSan, type ParsedGame } from './game';
import { Summary } from './Summary';
import { useAnalysis, useViewed } from './useAnalysis';

const BOOK = openings as unknown as OpeningBook;

/** A mistake the user is being asked to improve on. */
interface Retry {
  index: number;
  tried?: Move;
  revealed?: boolean;
}

const RETRYABLE: Classification[] = ['mistake', 'miss', 'blunder'];
/** A retried move counts as solved if it gives away less win% than this. */
const SOLVED_LOSS = 5;

function useStoredReview(): { review?: StoredReview; error?: string } {
  const [state, setState] = useState<{ review?: StoredReview; error?: string }>({});
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('id');
    if (!id) return setState({ error: 'No game to review.' });
    chrome.storage.session.get(`review:${id}`).then((r) => {
      const review = r[`review:${id}`] as StoredReview | undefined;
      setState(review ? { review } : { error: 'This review has expired. Open it again from the extension.' });
    });
  }, []);
  return state;
}

export function App() {
  const { review, error } = useStoredReview();
  const game = useMemo(() => {
    if (!review) return null;
    try {
      return parseGame(review.pgn);
    } catch {
      return null;
    }
  }, [review]);

  if (error) return <div className="message">{error}</div>;
  if (!review) return <div className="message">Loading…</div>;
  if (!game) return <div className="message">Couldn't read this game's PGN.</div>;
  return <Review review={review} game={game} />;
}

function Review({ review, game }: { review: StoredReview; game: ParsedGame }) {
  const { results, engineInfo, engineError, retry: retryAnalysis, getEngine } = useAnalysis(game);
  const h = game.headers;
  const username = review.username?.toLowerCase();
  const userIsWhite = !!username && h.White?.toLowerCase() === username;
  const userIsBlack = !!username && h.Black?.toLowerCase() === username;

  const [ply, setPly] = useState(0);
  const [flip, setFlip] = useState(false);
  /** Moves tried on the board, starting from position `ply`. */
  const [line, setLine] = useState<Move[]>([]);
  const [retry, setRetry] = useState<Retry | null>(null);
  const flipped = userIsBlack !== flip;
  const maxPly = game.fens.length - 1;

  const evals: (Evaluation | undefined)[] = useMemo(
    () => game.fens.map((_, i) => game.terminal[i] ?? results[i]?.lines[0]),
    [game, results],
  );
  const opening = useMemo(() => findOpening(game.fens, BOOK), [game]);
  const report = useMemo(
    () => buildReport({ ...game, evals, results, book: opening.book }),
    [game, evals, results, opening],
  );

  const analysed = results.filter(Boolean).length + game.terminal.filter(Boolean).length;
  const progress = Math.round((analysed / game.fens.length) * 100);

  // The position on the board: off the game's line if the user has moved pieces.
  const offLine = retry ? retry.tried : line.at(-1);
  const basePly = retry ? retry.index : ply;
  const fen = offLine?.after ?? game.fens[basePly];
  // Search the position being looked at: any off the game's line, and for the third engine line,
  // positions on it once they have been analysed.
  const explorer = useViewed(offLine || (!retry && results[basePly]) ? fen : null, getEngine);
  const resultFor = (position: string): AnalysisResult | null => {
    const i = game.fens.indexOf(position);
    return (i >= 0 ? results[i] : null) ?? explorer.cache[position] ?? null;
  };
  const here = offLine ? resultFor(fen) : results[basePly];
  const currentEval: Evaluation | undefined = offLine ? (terminalEval(fen) ?? here?.lines[0]) : evals[basePly];

  const lines = withExtraLine(here?.lines ?? [], explorer.cache[fen]?.lines ?? []);

  const lastMove: Move | undefined = offLine ?? (basePly > 0 ? game.moves[basePly - 1] : undefined);
  const before = lastMove ? resultFor(lastMove.before) : null;
  let label: Classification | undefined;
  if (lastMove && !offLine) label = report.moves[basePly - 1]?.classification;
  else if (lastMove && before?.lines[0] && currentEval) {
    label = reviewMove({ move: lastMove, before, after: currentEval, isBook: false }).classification;
  }

  const retryBest = retry ? results[retry.index]?.bestMove : null;
  let verdict: 'thinking' | 'solved' | 'wrong' | undefined;
  if (retry?.tried) {
    const start = evals[retry.index];
    if (uci(retry.tried) === retryBest) verdict = 'solved';
    else if (!currentEval || !start) verdict = 'thinking';
    else verdict = winPercentLoss(start, currentEval, retry.tried.color === 'w') < SOLVED_LOSS ? 'solved' : 'wrong';
  }
  // While a retry is unanswered, nothing on screen may give the answer away.
  const hideAnswer = !!retry && !retry.tried;
  if (hideAnswer) label = undefined;

  const bestBefore = lastMove && !retry ? before?.bestMove : null;
  const showBest = !!lastMove && !!bestBefore && bestBefore !== uci(lastMove);
  const arrow = retry ? (retry.revealed && !retry.tried ? retryBest : null) : showBest ? bestBefore : null;

  const goTo = (p: number) => {
    setRetry(null);
    setLine([]);
    setPly(Math.max(0, Math.min(maxPly, p)));
  };
  const back = () => (line.length && !retry ? setLine(line.slice(0, -1)) : goTo(basePly - 1));
  const forward = () => {
    if (retry) goTo(retry.index + 1);
    else if (!line.length) goTo(ply + 1);
  };

  const play = (from: string, to: string, promotion?: string) => {
    const move = new Chess(fen).move({ from, to, promotion });
    if (retry) {
      if (!retry.tried) setRetry({ ...retry, tried: move });
      return;
    }
    const next = game.moves[ply];
    if (!line.length && next && uci(next) === uci(move)) setPly(ply + 1);
    else setLine([...line, move]);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') back();
      else if (e.key === 'ArrowRight') forward();
      else if (e.key === 'Home') goTo(0);
      else if (e.key === 'End') goTo(maxPly);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Mistakes to retry: the user's own, or both sides' if we don't know which side they were.
  const mistakes = report.moves.flatMap((r, i) =>
    r && RETRYABLE.includes(r.classification) && !(userIsWhite && !r.moverIsWhite) && !(userIsBlack && r.moverIsWhite)
      ? [i]
      : [],
  );
  const startRetry = (index: number) => {
    setLine([]);
    setPly(index);
    setRetry({ index });
  };
  const nextMistake = retry ? mistakes.find((i) => i > retry.index) : mistakes[0];

  const previousKey = report.keyMoments.filter((i) => i + 1 < basePly).at(-1);
  const nextKey = report.keyMoments.find((i) => i + 1 > basePly);
  const whitePct = currentEval ? whiteWinPercent(currentEval) : 50;

  const score = h.Result?.split('-') ?? [];
  const topSide = flipped ? 'White' : 'Black';
  const bottomSide = flipped ? 'Black' : 'White';
  const showClocks = hasClocks(game.clocks);
  const toMove = fen.split(' ')[1] === 'b' ? 'Black' : 'White';
  const player = (side: 'White' | 'Black') => {
    const seconds = showClocks ? clockAt(game.clocks, game.moves, basePly, side === 'White' ? 'w' : 'b') : null;
    return (
      <PlayerBar
        side={side}
        name={h[side] ?? side}
        rating={h[`${side}Elo`]}
        score={side === 'White' ? score[0] : score[1]}
        clock={seconds === null ? undefined : formatClock(seconds)}
        active={toMove === side && !offLine}
      />
    );
  };
  const spent = !offLine && !retry && basePly > 0 ? timeSpent(game.clocks, game.moves, basePly - 1) : null;
  const leadIsWhite = whitePct >= 50;
  const labelAtBottom = leadIsWhite !== flipped;

  return (
    <div className="layout">
      <div className="board-column">
        {player(topSide)}
        <div className="board-row">
          <div className={`eval-bar${flipped ? ' flipped' : ''}`}>
            <div className="eval-bar-white" style={{ height: `${hideAnswer ? 50 : whitePct}%` }} />
            <span
              className={`eval-bar-label ${leadIsWhite ? 'on-white' : 'on-black'}`}
              style={labelAtBottom ? { bottom: 3 } : { top: 3 }}
            >
              {hideAnswer ? '?' : formatEval(currentEval)}
            </span>
          </div>
          <Board fen={fen} flipped={flipped} lastMove={lastMove} badge={label} arrow={arrow} onMove={play} />
        </div>
        {player(bottomSide)}
      </div>

      <aside className="sidebar">
        <div className="sidebar-head">
          <LensIcon />
          <h1>Game Review</h1>
        </div>

        <div className="sidebar-body">
          <div className="opening-card">
            <div className="opening-name">{opening.name ? opening.name.slice(4) : 'Opening not in the book'}</div>
            <div className="opening-meta">
              {opening.name && <span className="eco">{opening.name.slice(0, 3)}</span>}
              {h.TimeControl && <span>{describeTimeControl(h.TimeControl)}</span>}
              {h.Result && <span>{h.Result}</span>}
              {review.url && (
                <a href={review.url} target="_blank" rel="noreferrer">
                  View on chess.com
                </a>
              )}
            </div>
          </div>

          {engineError && (
            <div className="engine-error" role="alert">
              Analysis stopped: {engineError}{' '}
              <button className="secondary" onClick={retryAnalysis}>
                Retry
              </button>
            </div>
          )}
          {!engineError && progress < 100 && (
            <div className="progress">
              <span>{engineInfo.startsWith('Waiting') ? engineInfo : `Analysing… ${progress}%`}</span>
              <progress value={progress} max={100} />
            </div>
          )}

          <Summary
            report={report}
            complete={progress === 100}
            white={h.White ?? 'White'}
            black={h.Black ?? 'Black'}
          />

          <EvalGraph
            evals={evals}
            current={basePly}
            marks={report.keyMoments.map((i) => ({ ply: i + 1, type: report.moves[i]!.classification }))}
            onSelect={goTo}
          />

          <div className="actions">
            <button className="secondary" disabled={previousKey === undefined} onClick={() => goTo(previousKey! + 1)}>
              ‹ Key moment
            </button>
            <button className="secondary" disabled={nextKey === undefined} onClick={() => goTo(nextKey! + 1)}>
              Key moment ›
            </button>
            <button className="primary" disabled={!mistakes.length} onClick={() => startRetry(mistakes[0])}>
              Retry mistakes ({mistakes.length})
            </button>
          </div>

          {retry ? (
            <div className="comment retry">
              <div>
                You played <strong>{game.moves[retry.index].san}</strong>.{' '}
                {!verdict && `Find a better move for ${game.moves[retry.index].color === 'w' ? 'White' : 'Black'}.`}
                {verdict === 'thinking' && `Checking ${retry.tried!.san}…`}
                {verdict === 'solved' &&
                  `${retry.tried!.san} is ${uci(retry.tried!) === retryBest ? 'the best move!' : 'a good answer.'}`}
                {verdict === 'wrong' && `${retry.tried!.san} isn't it.`}
                {retry.revealed && !retry.tried && retryBest && ` Best was ${uciToSan(game.fens[retry.index], retryBest)}.`}
                {explorer.error && ` Engine: ${explorer.error}`}
              </div>
              <div className="actions">
                {retry.tried && (
                  <button className="secondary" onClick={() => setRetry({ index: retry.index })}>
                    Try again
                  </button>
                )}
                <button className="secondary" onClick={() => setRetry({ index: retry.index, revealed: true })}>
                  Show best
                </button>
                <button className="secondary" disabled={nextMistake === undefined} onClick={() => startRetry(nextMistake!)}>
                  Next mistake
                </button>
                <button className="primary" onClick={() => goTo(retry.index + 1)}>
                  Done
                </button>
              </div>
            </div>
          ) : (
            lastMove && (
              <div className="comment" style={label ? { borderLeftColor: CLASSIFICATION_COLOR[label] } : undefined}>
                <div className="comment-line">
                  {label && <Badge type={label} className="badge big" />}
                  <span>
                    <strong>{lastMove.san}</strong> {label ? `is ${CLASSIFICATION_PHRASE[label]}` : '…'}
                  </span>
                  <span className="comment-eval">{formatEval(currentEval)}</span>
                </div>
                {(showBest || spent !== null) && (
                  <div className="best-hint">
                    {showBest && (
                      <span>
                        Best was <strong>{uciToSan(lastMove.before, bestBefore!)}</strong>
                      </span>
                    )}
                    {spent !== null && <span>Time spent {spent < 60 ? `${spent.toFixed(1)} s` : formatClock(spent)}</span>}
                  </div>
                )}
                {line.length > 0 && (
                  <div className="variation">
                    Exploring: {line.map((m) => m.san).join(' ')}{' '}
                    <button className="secondary" onClick={() => setLine([])}>
                      Back to game
                    </button>
                  </div>
                )}
              </div>
            )
          )}

          {!retry && (
            <div className="engine-lines">
              {explorer.error && <div className="engine-error">Engine: {explorer.error}</div>}
              {lines.map((l, i) => (
                <button
                  key={i}
                  title="Play the first move of this line"
                  onClick={() => play(l.pv[0].slice(0, 2), l.pv[0].slice(2, 4), l.pv[0][4])}
                >
                  <strong>{formatEval(l)}</strong> {pvToSan(fen, l.pv.slice(0, 8))}
                </button>
              ))}
            </div>
          )}

          <ol className="moves">
            {Array.from({ length: Math.ceil(game.moves.length / 2) }, (_, row) => (
              <li key={row}>
                <span className="number">{row + 1}.</span>
                {[0, 1].map((side) => {
                  const i = row * 2 + side;
                  const m = game.moves[i];
                  if (!m) return <span key={side} />;
                  const r = report.moves[i];
                  return (
                    <button
                      key={side}
                      className={`move${basePly === i + 1 ? ' current' : ''}`}
                      onClick={() => goTo(i + 1)}
                      title={r ? CLASSIFICATION_LABEL[r.classification] : undefined}
                    >
                      {r ? <Badge type={r.classification} /> : <span className="badge" />} {m.san}
                    </button>
                  );
                })}
              </li>
            ))}
          </ol>
        </div>

        <div className="sidebar-controls">
          <button onClick={() => goTo(0)} title="Start">⏮</button>
          <button onClick={back} title="Back">◀</button>
          <button onClick={forward} title="Forward">▶</button>
          <button onClick={() => goTo(maxPly)} title="End">⏭</button>
          <button onClick={() => setFlip(!flip)} title="Flip board">⇅</button>
        </div>
      </aside>
    </div>
  );
}

/** A player's name and rating above or below the board. */
function PlayerBar({
  side,
  name,
  rating,
  score,
  clock,
  active,
}: {
  side: 'White' | 'Black';
  name: string;
  rating?: string | null;
  score?: string;
  clock?: string;
  active: boolean;
}) {
  return (
    <div className="player">
      <span className={`avatar ${side.toLowerCase()}`}>{name[0]?.toUpperCase()}</span>
      <strong>{name}</strong>
      {rating && <span className="rating">({rating})</span>}
      {score && <span className="score">{score}</span>}
      {clock && <span className={`clock${active ? ' active' : ''}`}>{clock}</span>}
    </div>
  );
}

/** A magnifying glass over a board square, our own mark for the review header. */
function LensIcon() {
  return (
    <svg className="lens" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <path d="M15 15 L21 21" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M7 10 L9.2 12.2 L13.2 7.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The game analysis keeps two lines per position; adds a third from a closer look at it. */
function withExtraLine(lines: EngineLine[], closer: EngineLine[]): EngineLine[] {
  if (lines.length === 0) return closer;
  const extra = closer.filter((c) => !lines.some((l) => l.pv[0] === c.pv[0]));
  return [...lines, ...extra].slice(0, 3);
}

/** An engine line in SAN. */
function pvToSan(fen: string, pv: string[]): string {
  const chess = new Chess(fen);
  const out: string[] = [];
  for (const m of pv) {
    try {
      out.push(chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }).san);
    } catch {
      break;
    }
  }
  return out.join(' ');
}

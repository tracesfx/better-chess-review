import { useEffect, useMemo, useState } from 'react';
import {
  CLASSIFICATION_LABEL,
  classifyMove,
  formatEval,
  gameAccuracy,
  whiteWinPercent,
  winPercentLoss,
  type Classification,
} from '../lib/analysis';
import { Engine, type AnalysisResult, type Evaluation } from '../lib/engine';
import type { StoredReview } from '../lib/messages';
import { getSettings } from '../lib/settings';
import { Board } from './Board';
import { EvalGraph } from './EvalGraph';
import { parseGame, uci, uciToSan, type ParsedGame } from './game';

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

/** Runs the engine over every position, filling results in as they arrive. */
function useAnalysis(game: ParsedGame | null) {
  const [results, setResults] = useState<(AnalysisResult | null)[]>([]);
  const [engineInfo, setEngineInfo] = useState('');
  const [engineError, setEngineError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!game) return;
    let cancelled = false;
    const engine = new Engine();
    setResults(game.fens.map(() => null));
    setEngineInfo('Starting engine…');
    setEngineError('');

    const run = async () => {
      const { multiThreaded } = await engine.whenReady();
      if (cancelled) return;
      setEngineInfo(`Stockfish 19 lite (${multiThreaded ? 'multi' : 'single'}-threaded)`);
      const { depth } = await getSettings();
      for (let i = 0; i < game.fens.length && !cancelled; i++) {
        if (game.terminal[i]) continue;
        const r = await engine.analyse(game.fens[i], depth, 2);
        if (cancelled) return;
        setResults((prev) => prev.map((p, j) => (j === i ? r : p)));
      }
    };
    run().catch((err: unknown) => {
      if (cancelled) return;
      console.error('[better-chess-review]', err);
      engine.terminate();
      setEngineInfo('');
      setEngineError(err instanceof Error ? err.message : String(err));
    });

    return () => {
      cancelled = true;
      engine.terminate();
    };
  }, [game, attempt]);

  return { results, engineInfo, engineError, retry: () => setAttempt((a) => a + 1) };
}

interface MoveReview {
  classification: Classification;
  loss: number;
  moverIsWhite: boolean;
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
  const { results, engineInfo, engineError, retry } = useAnalysis(game);
  const [ply, setPly] = useState(0);

  const evals: (Evaluation | undefined)[] = useMemo(
    () => game?.fens.map((_, i) => game.terminal[i] ?? results[i]?.lines[0]) ?? [],
    [game, results],
  );

  const moveReviews: (MoveReview | null)[] = useMemo(() => {
    if (!game) return [];
    return game.moves.map((m, i) => {
      const before = evals[i];
      const after = evals[i + 1];
      if (!before || !after) return null;
      const moverIsWhite = m.color === 'w';
      const loss = winPercentLoss(before, after, moverIsWhite);
      return { classification: classifyMove(loss, results[i]?.bestMove === uci(m)), loss, moverIsWhite };
    });
  }, [game, evals, results]);

  const accuracy = useMemo(() => {
    const done = moveReviews.filter((r): r is MoveReview => r !== null);
    return {
      white: gameAccuracy(done.filter((r) => r.moverIsWhite).map((r) => r.loss)),
      black: gameAccuracy(done.filter((r) => !r.moverIsWhite).map((r) => r.loss)),
    };
  }, [moveReviews]);

  const maxPly = game ? game.fens.length - 1 : 0;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') setPly((p) => Math.max(0, p - 1));
      if (e.key === 'ArrowRight') setPly((p) => Math.min(maxPly, p + 1));
      if (e.key === 'Home') setPly(0);
      if (e.key === 'End') setPly(maxPly);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [maxPly]);

  if (error) return <div className="message">{error}</div>;
  if (!review) return <div className="message">Loading…</div>;
  if (!game) return <div className="message">Couldn't read this game's PGN.</div>;

  const h = game.headers;
  const flipped = !!review.username && h.Black?.toLowerCase() === review.username.toLowerCase();
  const analysed = results.filter(Boolean).length + game.terminal.filter(Boolean).length;
  const progress = Math.round((analysed / game.fens.length) * 100);

  const lastMove = ply > 0 ? game.moves[ply - 1] : undefined;
  const lastReview = ply > 0 ? moveReviews[ply - 1] : null;
  const bestBefore = ply > 0 ? results[ply - 1]?.bestMove : null;
  const showBestArrow = lastMove && bestBefore && bestBefore !== uci(lastMove);
  const currentEval = evals[ply];
  const whitePct = currentEval ? whiteWinPercent(currentEval) : 50;

  const topPlayer = flipped ? 'White' : 'Black';
  const bottomPlayer = flipped ? 'Black' : 'White';
  const player = (c: 'White' | 'Black') => `${h[c] ?? c} (${h[`${c}Elo`] ?? '?'})`;

  return (
    <div className="layout">
      <div className="board-column">
        <div className="player">{player(topPlayer)}</div>
        <div className="board-row">
          <div className={`eval-bar${flipped ? ' flipped' : ''}`}>
            <div className="eval-bar-white" style={{ height: `${whitePct}%` }} />
            <span className="eval-bar-label">{formatEval(currentEval)}</span>
          </div>
          <Board
            fen={game.fens[ply]}
            flipped={flipped}
            lastMove={lastMove}
            arrow={showBestArrow ? bestBefore : null}
          />
        </div>
        <div className="player">{player(bottomPlayer)}</div>
        <div className="controls">
          <button onClick={() => setPly(0)}>⏮</button>
          <button onClick={() => setPly(Math.max(0, ply - 1))}>◀</button>
          <button onClick={() => setPly(Math.min(maxPly, ply + 1))}>▶</button>
          <button onClick={() => setPly(maxPly)}>⏭</button>
        </div>
      </div>

      <div className="panel">
        <h1>Game Review</h1>
        <div className="meta">
          {h.White} vs {h.Black} · {h.Result} · {h.TimeControl ?? ''}{' '}
          {review.url && (
            <a href={review.url} target="_blank" rel="noreferrer">
              view on chess.com
            </a>
          )}
        </div>

        {engineError && (
          <div className="engine-error" role="alert">
            Analysis stopped: {engineError} <button onClick={retry}>Retry</button>
          </div>
        )}
        {!engineError && progress < 100 && (
          <div className="progress">
            Analysing… {progress}% <progress value={progress} max={100} />
          </div>
        )}
        <div className="engine-info">{engineInfo}</div>

        <div className="accuracy">
          <div>
            <span className="acc-label">White</span>
            <span className="acc-value">{accuracy.white?.toFixed(1) ?? '–'}</span>
          </div>
          <div>
            <span className="acc-label">Black</span>
            <span className="acc-value">{accuracy.black?.toFixed(1) ?? '–'}</span>
          </div>
        </div>

        <EvalGraph evals={evals} current={ply} onSelect={setPly} />

        {lastMove && (
          <div className={`move-comment ${lastReview?.classification ?? ''}`}>
            <strong>{lastMove.san}</strong>{' '}
            {lastReview ? `is ${CLASSIFICATION_LABEL[lastReview.classification].toLowerCase()}` : '…'}
            {showBestArrow && bestBefore && (
              <span className="best-hint">
                {' '}
                · best was <strong>{uciToSan(game.fens[ply - 1], bestBefore)}</strong>
              </span>
            )}
          </div>
        )}

        <ol className="moves">
          {Array.from({ length: Math.ceil(game.moves.length / 2) }, (_, row) => (
            <li key={row}>
              {[0, 1].map((side) => {
                const i = row * 2 + side;
                const m = game.moves[i];
                if (!m) return null;
                const r = moveReviews[i];
                return (
                  <button
                    key={side}
                    className={`move ${r?.classification ?? ''}${ply === i + 1 ? ' current' : ''}`}
                    onClick={() => setPly(i + 1)}
                    title={r ? CLASSIFICATION_LABEL[r.classification] : undefined}
                  >
                    {m.san}
                  </button>
                );
              })}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

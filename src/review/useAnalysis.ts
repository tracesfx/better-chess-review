import { useCallback, useEffect, useRef, useState } from 'react';
import { Engine, type AnalysisResult, type SearchLimit } from '../lib/engine';
import { analysisKey, loadAnalysis, saveAnalysis, type Results } from '../lib/savedAnalysis';
import { getSettings } from '../lib/settings';
import { terminalEval, type ParsedGame } from './game';

/** Lines per position when analysing the whole game, and for the position being looked at. */
const GAME_LINES = 2;
const VIEW_LINES = 3;
const FAST_NODES = 300_000;
/** About two seconds of search. Ordinary positions reach the chosen depth long before this. */
const DEPTH_MODE_NODES = 5_000_000;
/** Held by the one review tab that is analysing its game. */
const LOCK = 'better-chess-review:analysis';
/** Wait this long before searching a viewed position, so stepping through moves costs nothing. */
const VIEW_DELAY_MS = 300;

async function searchLimit(): Promise<SearchLimit> {
  const { fast, depth } = await getSettings();
  return fast ? { nodes: FAST_NODES } : { depth, nodes: DEPTH_MODE_NODES };
}

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/**
 * Runs the engine over every position, filling results in as they arrive. Review tabs take turns,
 * and finished analyses are saved. `getEngine` shares this tab's engine with `useViewed`.
 */
export function useAnalysis(game: ParsedGame) {
  const [results, setResults] = useState<Results>([]);
  const [engineInfo, setEngineInfo] = useState('');
  const [engineError, setEngineError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const engine = useRef<Engine | null>(null);

  /** The tab's engine, started on first use. `discard` throws a broken one away. */
  const getEngine = useCallback(() => {
    const current = (engine.current ??= new Engine());
    const discard = () => {
      current.terminate();
      if (engine.current === current) engine.current = null;
    };
    return { current, discard };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setResults(game.fens.map(() => null));
    setEngineInfo('');
    setEngineError('');

    const run = async () => {
      const limit = await searchLimit();
      const key = await analysisKey(game.fens, limit, GAME_LINES);
      const showSaved = async () => {
        const saved = await loadAnalysis(chrome.storage.local, key);
        if (!saved || signal.aborted) return false;
        setResults(saved);
        setEngineInfo('Saved analysis');
        return true;
      };
      if (await showSaved()) return;

      setEngineInfo('Waiting for another review to finish…');
      await navigator.locks.request(LOCK, { signal }, async () => {
        if (await showSaved()) return; // another tab may have just analysed this game
        setEngineInfo('Starting engine…');
        const { current, discard } = getEngine();
        try {
          const { multiThreaded } = await current.whenReady();
          setEngineInfo(
            `Stockfish 19 lite (${multiThreaded ? 'multi' : 'single'}-threaded)${'depth' in limit ? '' : ', fast mode'}`,
          );
          const all: Results = game.fens.map(() => null);
          for (let i = 0; i < game.fens.length; i++) {
            if (game.terminal[i]) continue;
            const r = await current.analyse(game.fens[i], limit, GAME_LINES, signal);
            all[i] = r;
            setResults((prev) => prev.map((p, j) => (j === i ? r : p)));
          }
          // Failing to save only costs a re-analysis later.
          await saveAnalysis(chrome.storage.local, key, all).catch(console.warn);
        } catch (err) {
          if (!signal.aborted) discard();
          throw err;
        }
      });
    };
    run().catch((err: unknown) => {
      if (signal.aborted) return;
      console.error('[better-chess-review]', err);
      setEngineInfo('');
      setEngineError(message(err));
    });

    return () => {
      controller.abort();
      engine.current?.terminate();
      engine.current = null;
    };
  }, [game, attempt, getEngine]);

  return { results, engineInfo, engineError, retry: () => setAttempt((a) => a + 1), getEngine };
}

/**
 * Searches the position being looked at, between the positions of the game analysis. Results are
 * cached by FEN.
 */
export function useViewed(fen: string | null, getEngine: ReturnType<typeof useAnalysis>['getEngine']) {
  const [cache, setCache] = useState<Record<string, AnalysisResult>>({});
  const [error, setError] = useState('');
  const known = !!fen && !!cache[fen];

  useEffect(() => {
    setError('');
    if (!fen || known || terminalEval(fen)) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(async () => {
      let discard: (() => void) | undefined;
      try {
        const limit = await searchLimit();
        signal.throwIfAborted();
        const engine = getEngine();
        discard = engine.discard;
        const result = await engine.current.analyse(fen, limit, VIEW_LINES, signal);
        setCache((c) => ({ ...c, [fen]: result }));
      } catch (err) {
        if (signal.aborted) return;
        discard?.(); // a fresh engine for the next position
        setError(message(err));
      }
    }, VIEW_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fen, known, getEngine]);

  return { cache, error };
}

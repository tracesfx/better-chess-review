import { useEffect, useRef, useState } from 'react';
import { Engine, type AnalysisResult } from '../lib/engine';
import { getSettings } from '../lib/settings';
import { terminalEval, type ParsedGame } from './game';

const LINES = 3;

/** Runs the engine over every position, filling results in as they arrive. */
export function useAnalysis(game: ParsedGame | null) {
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
        const r = await engine.analyse(game.fens[i], depth, LINES);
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

/**
 * Analyses positions the user reaches off the game's own line, on a second engine so they don't
 * wait behind the game analysis. Results are cached by FEN.
 */
export function useExplorer(fen: string | null) {
  const [cache, setCache] = useState<Record<string, AnalysisResult>>({});
  const [error, setError] = useState('');
  const engine = useRef<Engine | null>(null);
  const wanted = useRef<string | null>(null);
  const known = !!fen && !!cache[fen];

  useEffect(
    () => () => {
      engine.current?.terminate();
      engine.current = null;
    },
    [],
  );

  useEffect(() => {
    wanted.current = fen;
    if (!fen || known || terminalEval(fen)) return;
    setError('');
    const current = (engine.current ??= new Engine());
    current.stop(); // give up on the position the user has left
    (async () => {
      const { depth } = await getSettings();
      if (wanted.current !== fen) return;
      const result = await current.analyse(fen, depth, LINES);
      // A search that was cut short isn't worth keeping.
      if (wanted.current === fen) setCache((c) => ({ ...c, [fen]: result }));
    })().catch((err: unknown) => {
      if (engine.current !== current) return;
      current.terminate();
      engine.current = null; // a fresh engine for the next position
      setError(err instanceof Error ? err.message : String(err));
    });
  }, [fen, known]);

  return { cache, error };
}

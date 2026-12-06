// Thin UCI wrapper around Stockfish running in a Web Worker.

/** Evaluation from White's point of view. Exactly one of `cp` / `mate` is set. */
export interface Evaluation {
  cp?: number;
  /** Moves to mate; positive = White mates, negative = Black mates. 0 = side to move is mated. */
  mate?: number;
}

export interface EngineLine extends Evaluation {
  /** Principal variation in UCI notation. */
  pv: string[];
}

export interface AnalysisResult {
  depth: number;
  bestMove: string | null;
  /** Lines ordered by MultiPV rank; lines[0] is the best. */
  lines: EngineLine[];
}

const MULTI_THREADED = '/engine/stockfish-19-lite.js';
const SINGLE_THREADED = '/engine/stockfish-19-lite-single.js';
const STARTUP_IDLE_MS = 15_000;
// Generous: deep searches on the single-threaded build can be quiet for a long while.
const SEARCH_IDLE_MS = 120_000;

/**
 * When to end a search: at a depth, or after a number of positions. A depth search may also carry
 * a cap on positions, so that a rare very hard position can't take minutes.
 */
export type SearchLimit = { depth: number; nodes?: number } | { nodes: number };

/**
 * Threads for the multi-threaded build: half the logical cores, which is the number of physical
 * cores on most machines. Using hyper-threads too made searches several times slower.
 */
export function engineThreads(logicalCores: number): number {
  return Math.max(1, Math.min(Math.floor(logicalCores / 2), 8));
}

export class Engine {
  multiThreaded = false;
  private worker!: Worker;
  private ready: Promise<void>;
  private queue: Promise<unknown> = Promise.resolve();
  /** Why the current worker is unusable, if it is. */
  private dead: Error | null = null;
  private readonly pending = new Set<(err: Error) => void>();

  constructor() {
    this.ready = this.start();
  }

  /** Resolves once the engine is ready; reports which build ended up running. */
  async whenReady(): Promise<{ multiThreaded: boolean }> {
    await this.ready;
    return { multiThreaded: this.multiThreaded };
  }

  private async start(): Promise<void> {
    // Multi-threaded WASM needs SharedArrayBuffer, i.e. a cross-origin isolated page
    // (the manifest sets COOP/COEP for extension pages), plus nested workers for its
    // threads. If either is missing, fall back to the single-threaded build.
    if (self.crossOriginIsolated === true) {
      try {
        this.spawn(MULTI_THREADED);
        await this.init(true);
        this.multiThreaded = true;
        return;
      } catch (err) {
        console.warn('[engine] multi-threaded Stockfish failed, using single-threaded build', err);
        this.worker.terminate();
      }
    }
    this.spawn(SINGLE_THREADED);
    await this.init(false);
  }

  private spawn(script: string): void {
    this.dead = null;
    this.worker = new Worker(script);
    this.worker.addEventListener('error', (e) => this.fail(new Error(e.message || 'engine worker error')));
  }

  /** Marks the worker unusable and rejects everything waiting on it. */
  private fail(err: Error): void {
    this.dead ??= err;
    for (const reject of [...this.pending]) reject(this.dead);
  }

  private send(cmd: string): void {
    this.worker.postMessage(cmd);
  }

  /**
   * Resolves with the first line matching `done`; every line is passed to `onLine`. Rejects if the
   * worker errors, is terminated, or stays silent for `idleMs`.
   */
  private until(done: (line: string) => boolean, idleMs: number, onLine?: (line: string) => void): Promise<string> {
    return new Promise((resolve, reject) => {
      if (this.dead) return reject(this.dead);
      const worker = this.worker;
      let timer: ReturnType<typeof setTimeout>;
      const cleanup = () => {
        clearTimeout(timer);
        worker.removeEventListener('message', handler);
        this.pending.delete(abort);
      };
      const abort = (err: Error) => {
        cleanup();
        reject(err);
      };
      const arm = () => {
        clearTimeout(timer);
        timer = setTimeout(() => this.fail(new Error('engine stopped responding')), idleMs);
      };
      const handler = (e: MessageEvent) => {
        arm();
        const line = String(e.data);
        onLine?.(line);
        if (done(line)) {
          cleanup();
          resolve(line);
        }
      };
      this.pending.add(abort);
      worker.addEventListener('message', handler);
      arm();
    });
  }

  private async init(multiThreaded: boolean): Promise<void> {
    const uciOk = this.until((l) => l === 'uciok', STARTUP_IDLE_MS);
    this.send('uci');
    await uciOk;
    if (multiThreaded) {
      const threads = engineThreads(navigator.hardwareConcurrency || 2);
      this.send(`setoption name Threads value ${threads}`);
    }
    this.send('setoption name Hash value 64');
    this.send('ucinewgame');
    const readyOk = this.until((l) => l === 'readyok', STARTUP_IDLE_MS);
    this.send('isready');
    await readyOk;
  }

  /**
   * Analyses one position. Calls are queued, so it's safe to fire many at once. Aborting `signal`
   * drops a waiting search or cuts a running one short; either way the promise rejects.
   */
  analyse(fen: string, limit: SearchLimit, multiPv = 1, signal?: AbortSignal): Promise<AnalysisResult> {
    const run = async (): Promise<AnalysisResult> => {
      await this.ready;
      signal?.throwIfAborted();
      const whiteToMove = fen.split(' ')[1] !== 'b';
      const sign = whiteToMove ? 1 : -1;
      const lines: EngineLine[] = [];
      let reachedDepth = 0;

      this.send(`setoption name MultiPV value ${multiPv}`);
      this.send(`position fen ${fen}`);
      const done = this.until(
        (l) => l.startsWith('bestmove'),
        SEARCH_IDLE_MS,
        (l) => {
          const parsed = parseInfo(l);
          if (!parsed) return;
          reachedDepth = parsed.depth;
          lines[parsed.multipv - 1] = {
            ...(parsed.mate !== undefined ? { mate: parsed.mate * sign } : { cp: (parsed.cp ?? 0) * sign }),
            pv: parsed.pv,
          };
        },
      );
      this.send(
        'depth' in limit
          ? `go depth ${limit.depth}${limit.nodes ? ` nodes ${limit.nodes}` : ''}`
          : `go nodes ${limit.nodes}`,
      );
      const stop = () => this.send('stop');
      signal?.addEventListener('abort', stop, { once: true });
      const bestLine = await done.finally(() => signal?.removeEventListener('abort', stop));
      signal?.throwIfAborted();
      const best = bestLine.split(' ')[1];
      return {
        depth: reachedDepth,
        bestMove: best && best !== '(none)' ? best : null,
        lines: lines.filter(Boolean),
      };
    };
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => undefined);
    return result;
  }

  terminate(): void {
    this.fail(new Error('engine terminated'));
    this.worker.terminate();
  }
}

interface InfoLine {
  depth: number;
  multipv: number;
  cp?: number;
  mate?: number;
  pv: string[];
}

function parseInfo(line: string): InfoLine | null {
  if (!line.startsWith('info ') || !line.includes(' pv ') || line.includes(' bound ')) return null;
  const t = line.split(' ');
  const num = (key: string) => {
    const i = t.indexOf(key);
    return i >= 0 ? Number(t[i + 1]) : undefined;
  };
  const scoreIdx = t.indexOf('score');
  if (scoreIdx < 0) return null;
  const kind = t[scoreIdx + 1];
  const value = Number(t[scoreIdx + 2]);
  return {
    depth: num('depth') ?? 0,
    multipv: num('multipv') ?? 1,
    ...(kind === 'mate' ? { mate: value } : { cp: value }),
    pv: t.slice(t.indexOf('pv') + 1),
  };
}

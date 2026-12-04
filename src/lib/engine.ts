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

export class Engine {
  multiThreaded = false;
  private worker!: Worker;
  private ready: Promise<void>;
  private queue: Promise<unknown> = Promise.resolve();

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
        this.worker = new Worker(MULTI_THREADED);
        await this.init(true);
        this.multiThreaded = true;
        return;
      } catch (err) {
        console.warn('[engine] multi-threaded Stockfish failed, using single-threaded build', err);
        this.worker.terminate();
      }
    }
    this.worker = new Worker(SINGLE_THREADED);
    await this.init(false);
  }

  private send(cmd: string): void {
    this.worker.postMessage(cmd);
  }

  /** Resolves with the first line matching `done`; every line is passed to `onLine`. */
  private until(done: (line: string) => boolean, onLine?: (line: string) => void): Promise<string> {
    return new Promise((resolve) => {
      const handler = (e: MessageEvent) => {
        const line = String(e.data);
        onLine?.(line);
        if (done(line)) {
          this.worker.removeEventListener('message', handler);
          resolve(line);
        }
      };
      this.worker.addEventListener('message', handler);
    });
  }

  private async init(multiThreaded: boolean): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const failed = new Promise<never>((_, reject) => {
      this.worker.addEventListener('error', (e) => reject(new Error(e.message || 'engine worker error')), {
        once: true,
      });
      timer = setTimeout(() => reject(new Error('engine did not start within 15s')), 15_000);
    });
    const uciOk = this.until((l) => l === 'uciok');
    this.send('uci');
    try {
      await Promise.race([uciOk, failed]);
    } finally {
      clearTimeout(timer);
    }
    if (multiThreaded) {
      const threads = Math.max(1, Math.min((navigator.hardwareConcurrency || 2) - 1, 8));
      this.send(`setoption name Threads value ${threads}`);
    }
    this.send('setoption name Hash value 64');
    this.send('ucinewgame');
    const readyOk = this.until((l) => l === 'readyok');
    this.send('isready');
    await readyOk;
  }

  /** Analyses one position. Calls are queued, so it's safe to fire many at once. */
  analyse(fen: string, depth: number, multiPv = 1): Promise<AnalysisResult> {
    const run = async (): Promise<AnalysisResult> => {
      await this.ready;
      const whiteToMove = fen.split(' ')[1] !== 'b';
      const sign = whiteToMove ? 1 : -1;
      const lines: EngineLine[] = [];
      let reachedDepth = 0;

      this.send(`setoption name MultiPV value ${multiPv}`);
      this.send(`position fen ${fen}`);
      const done = this.until(
        (l) => l.startsWith('bestmove'),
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
      this.send(`go depth ${depth}`);
      const bestLine = await done;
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

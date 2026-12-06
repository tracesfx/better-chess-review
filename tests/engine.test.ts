import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Engine } from '../src/lib/engine.ts';

type Mode = 'ok' | 'crash' | 'silent';
let mode: Mode = 'ok';

class FakeWorker extends EventTarget {
  postMessage(cmd: string): void {
    queueMicrotask(() => {
      if (cmd === 'uci') this.say('uciok');
      if (cmd === 'isready') this.say('readyok');
      if (!cmd.startsWith('go ')) return;
      if (mode === 'crash') this.dispatchEvent(new Event('error'));
      if (mode === 'ok') {
        this.say('info depth 5 multipv 1 score cp 30 nodes 1 pv e7e5 g1f3');
        this.say('bestmove e7e5');
      }
    });
  }
  terminate(): void {}
  private say(data: string): void {
    this.dispatchEvent(new MessageEvent('message', { data }));
  }
}

Object.assign(globalThis, { Worker: FakeWorker, self: globalThis });
const FEN = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

test("returns scores from White's point of view", async () => {
  mode = 'ok';
  const r = await new Engine().analyse(FEN, 5);
  assert.equal(r.bestMove, 'e7e5');
  assert.deepEqual(r.lines[0], { cp: -30, pv: ['e7e5', 'g1f3'] });
});

test('rejects this and later searches when the worker crashes', async () => {
  mode = 'crash';
  const engine = new Engine();
  await assert.rejects(engine.analyse(FEN, 5), /worker error/);
  await assert.rejects(engine.analyse(FEN, 5), /worker error/);
});

test('rejects a search when the engine goes silent', async (t) => {
  mode = 'silent';
  const engine = new Engine();
  await engine.whenReady();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const search = assert.rejects(engine.analyse(FEN, 5), /stopped responding/);
  await new Promise((r) => setImmediate(r));
  t.mock.timers.tick(120_000);
  await search;
});

test('terminate rejects a search in progress', async () => {
  mode = 'silent';
  const engine = new Engine();
  await engine.whenReady();
  const search = assert.rejects(engine.analyse(FEN, 5), /terminated/);
  await new Promise((r) => setImmediate(r));
  engine.terminate();
  await search;
});

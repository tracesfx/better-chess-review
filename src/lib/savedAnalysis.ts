// Finished analyses, kept so that reopening a game doesn't run the engine again.

import type { AnalysisResult, SearchLimit } from './engine';

/** The parts of `chrome.storage.local` used here. */
export interface Store {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string[]): Promise<void>;
}

export type Results = (AnalysisResult | null)[];

/** Bump when the engine or the stored shape changes. */
const VERSION = 'sf19-lite-1';
const INDEX = 'analysisIndex';
export const MAX_SAVED = 50;
/** Moves of each principal variation worth keeping. */
const PV_MOVES = 10;

/** Identifies an analysis by the game's positions and how hard they were searched. */
export async function analysisKey(fens: string[], limit: SearchLimit, lines: number): Promise<string> {
  const text = JSON.stringify([VERSION, limit, lines, fens]);
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return `analysis:${Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

export async function loadAnalysis(store: Store, key: string): Promise<Results | null> {
  return ((await store.get(key))[key] as Results | undefined) ?? null;
}

/** Saves one analysis, dropping the oldest beyond `MAX_SAVED`. */
export async function saveAnalysis(store: Store, key: string, results: Results): Promise<void> {
  const trimmed = results.map(
    (r) => r && { ...r, lines: r.lines.map((l) => ({ ...l, pv: l.pv.slice(0, PV_MOVES) })) },
  );
  const saved = ((await store.get(INDEX))[INDEX] as string[] | undefined) ?? [];
  const index = [...saved.filter((k) => k !== key), key];
  const dropped = index.splice(0, Math.max(0, index.length - MAX_SAVED));
  if (dropped.length) await store.remove(dropped);
  await store.set({ [key]: trimmed, [INDEX]: index });
}

// Runs on chess.com. Its only job is to notice that a game has FINISHED and tell the
// background worker. It deliberately never reads moves or positions from the page, so the
// extension can't be used for assistance during a live game (fair play).

import type { Message } from './lib/messages';

// TODO: verify these against the current chess.com DOM; they change over time.
// Anything that only appears once a game is over works here.
const GAME_OVER_SELECTORS = [
  '.game-over-modal-content',
  '.game-over-modal-container',
  '[data-cy="game-over-modal"]',
  '.game-result-component',
];

const GAME_ID_RE = /\/game\/(?:live\/|daily\/)?(\d+)/;

let reportedFor: string | null = null;

function check(): void {
  if (!GAME_OVER_SELECTORS.some((s) => document.querySelector(s))) return;
  const gameId = location.pathname.match(GAME_ID_RE)?.[1] ?? null;
  const key = gameId ?? location.href;
  if (reportedFor === key) return;
  reportedFor = key;
  const msg: Message = { type: 'GAME_OVER', gameId };
  chrome.runtime.sendMessage(msg).catch(() => {
    // Extension reloaded or worker unavailable; nothing to do.
  });
}

let scheduled = false;
new MutationObserver(() => {
  if (scheduled) return;
  scheduled = true;
  setTimeout(() => {
    scheduled = false;
    check();
  }, 500);
}).observe(document.body, { childList: true, subtree: true });

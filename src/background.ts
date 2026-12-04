import { latestGame, waitForGame } from './lib/chesscom';
import type { Message, MessageResponse, StoredReview } from './lib/messages';
import { getSettings } from './lib/settings';

async function openReview(review: StoredReview): Promise<void> {
  const id = crypto.randomUUID();
  await chrome.storage.session.set({ [`review:${id}`]: review });
  await chrome.tabs.create({ url: chrome.runtime.getURL(`review/index.html?id=${id}`) });
}

/** Avoid opening two tabs for the same game (the content script can fire more than once). */
async function alreadyOpened(key: string): Promise<boolean> {
  const storageKey = `opened:${key}`;
  const hit = await chrome.storage.session.get(storageKey);
  if (hit[storageKey]) return true;
  await chrome.storage.session.set({ [storageKey]: true });
  return false;
}

async function handle(msg: Message): Promise<void> {
  const settings = await getSettings();

  switch (msg.type) {
    case 'GAME_OVER': {
      if (!settings.autoOpen || !settings.username) return;
      const since = Math.floor(Date.now() / 1000) - 120;
      if (msg.gameId && (await alreadyOpened(msg.gameId))) return;
      const game = await waitForGame(settings.username, msg.gameId, since);
      if (!game?.pgn) throw new Error('Finished game not found in the chess.com archive yet.');
      if (!msg.gameId && (await alreadyOpened(game.url))) return;
      await openReview({ pgn: game.pgn, username: settings.username, url: game.url });
      return;
    }
    case 'REVIEW_LATEST': {
      if (!settings.username) throw new Error('Set your chess.com username first.');
      const game = await latestGame(settings.username);
      if (!game?.pgn) throw new Error('No finished games found this month.');
      await openReview({ pgn: game.pgn, username: settings.username, url: game.url });
      return;
    }
    case 'REVIEW_PGN':
      await openReview({ pgn: msg.pgn, username: settings.username || undefined });
      return;
  }
}

chrome.runtime.onMessage.addListener((msg: Message, _sender, sendResponse: (r: MessageResponse) => void) => {
  handle(msg)
    .then(() => sendResponse({ ok: true }))
    .catch((err: unknown) => {
      console.error('[better-chess-review]', err);
      sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
    });
  return true; // keep the channel open for the async response
});

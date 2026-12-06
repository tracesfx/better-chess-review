import { createAutoReviewer } from './lib/autoReview';
import { latestGame, waitForGame } from './lib/chesscom';
import type { Message, MessageResponse, StoredReview } from './lib/messages';
import { getSettings } from './lib/settings';

async function openReview(review: StoredReview): Promise<void> {
  const id = crypto.randomUUID();
  await chrome.storage.session.set({ [`review:${id}`]: review });
  await chrome.tabs.create({ url: chrome.runtime.getURL(`review/index.html?id=${id}`) });
}

const OPENED_PREFIX = 'opened:';

const autoReview = createAutoReviewer({
  waitForGame,
  async openedIds() {
    const all = await chrome.storage.session.get(null);
    return new Set(
      Object.keys(all)
        .filter((k) => k.startsWith(OPENED_PREFIX))
        .map((k) => k.slice(OPENED_PREFIX.length)),
    );
  },
  markOpened: (id) => chrome.storage.session.set({ [`${OPENED_PREFIX}${id}`]: true }),
  async openReview(game) {
    const { username } = await getSettings();
    await openReview({ pgn: game.pgn, username, url: game.url });
  },
  now: () => Math.floor(Date.now() / 1000),
});

async function handle(msg: Message): Promise<void> {
  const settings = await getSettings();

  switch (msg.type) {
    case 'GAME_OVER':
      if (settings.autoOpen && settings.username) await autoReview(settings.username, msg.gameId);
      return;
    case 'REVIEW_LATEST': {
      if (!settings.username) throw new Error('Set your chess.com username first.');
      const game = await latestGame(settings.username);
      if (!game?.pgn) throw new Error('No finished games found this month.');
      await openReview({ pgn: game.pgn, username: settings.username, url: game.url });
      return;
    }
    case 'REVIEW_PGN':
      await openReview({ pgn: msg.pgn, username: settings.username || undefined, url: msg.url });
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

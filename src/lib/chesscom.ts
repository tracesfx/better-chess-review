// chess.com Published-Data API (public, no auth): https://www.chess.com/news/view/published-data-api
// Finished games appear in the monthly archive shortly after they end, so callers poll.

export interface ArchivedGame {
  url: string;
  pgn?: string;
  end_time: number;
  time_class: string;
  rules: string;
  white: { username: string; rating: number; result: string };
  black: { username: string; rating: number; result: string };
  /** chess.com's own accuracy, present once the game has been reviewed there. */
  accuracies?: { white: number; black: number };
}

const API = 'https://api.chess.com/pub';

/** Games of one monthly archive, given its URL. Unknown players and months come back empty. */
export async function fetchArchive(url: string): Promise<ArchivedGame[]> {
  if (!url.startsWith(`${API}/player/`)) throw new Error('Not a chess.com archive address');
  const res = await fetch(url);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`chess.com API returned ${res.status}`);
  const data = (await res.json()) as { games?: ArchivedGame[] };
  return data.games ?? [];
}

/** Addresses of a player's monthly archives, oldest first. Throws if the player doesn't exist. */
export async function fetchArchiveUrls(username: string): Promise<string[]> {
  const res = await fetch(`${API}/player/${encodeURIComponent(username.toLowerCase())}/games/archives`);
  if (res.status === 404) throw new Error(`No chess.com player called "${username}".`);
  if (!res.ok) throw new Error(`chess.com API returned ${res.status}`);
  return ((await res.json()) as { archives?: string[] }).archives ?? [];
}

function fetchMonth(username: string, year: number, month: number): Promise<ArchivedGame[]> {
  const mm = String(month).padStart(2, '0');
  return fetchArchive(`${API}/player/${encodeURIComponent(username.toLowerCase())}/games/${year}/${mm}`);
}

/** Games from this month (and last month, early in the month), newest first. */
async function recentGames(username: string): Promise<ArchivedGame[]> {
  const now = new Date();
  const games = await fetchMonth(username, now.getUTCFullYear(), now.getUTCMonth() + 1);
  if (now.getUTCDate() <= 1) {
    const prev = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    games.push(...(await fetchMonth(username, prev.getUTCFullYear(), prev.getUTCMonth() + 1)));
  }
  return games
    .filter((g) => g.rules === 'chess' && g.pgn)
    .sort((a, b) => b.end_time - a.end_time);
}

export async function latestGame(username: string): Promise<ArchivedGame | null> {
  return (await recentGames(username))[0] ?? null;
}

export function gameIdFromUrl(url: string): string {
  return url.slice(url.lastIndexOf('/') + 1);
}

/**
 * A game to review; `'skip'` if the reported game is old or already reviewed, so there is nothing
 * to do; `null` if it isn't in the archive.
 */
export type FoundGame = ArchivedGame | 'skip' | null;

/**
 * Picks the just-finished game out of `games` (newest first). Matches by game id when known,
 * otherwise takes the newest unreviewed game. Either way it must have ended after `since`
 * (unix seconds), so looking at an old game doesn't count as finishing one.
 */
export function findFinishedGame(
  games: ArchivedGame[],
  gameId: string | null,
  since: number,
  opened: Set<string> = new Set(),
): FoundGame {
  const isNew = (g: ArchivedGame) => g.end_time >= since && !opened.has(gameIdFromUrl(g.url));
  if (!gameId) return games.find(isNew) ?? null;
  const match = games.find((g) => gameIdFromUrl(g.url) === gameId);
  if (!match) return null;
  return isNew(match) ? match : 'skip';
}

/** Waits for a just-finished game to show up in the archive. See `findFinishedGame`. */
export async function waitForGame(
  username: string,
  gameId: string | null,
  since: number,
  opened: Set<string> = new Set(),
  { attempts = 8, delayMs = 4000 } = {},
): Promise<FoundGame> {
  for (let i = 0; i < attempts; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, delayMs));
    const found = findFinishedGame(await recentGames(username), gameId, since, opened);
    if (found) return found;
  }
  return null;
}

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
}

const API = 'https://api.chess.com/pub';

async function fetchMonth(username: string, year: number, month: number): Promise<ArchivedGame[]> {
  const mm = String(month).padStart(2, '0');
  const res = await fetch(`${API}/player/${encodeURIComponent(username.toLowerCase())}/games/${year}/${mm}`);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`chess.com API returned ${res.status}`);
  const data = (await res.json()) as { games?: ArchivedGame[] };
  return data.games ?? [];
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

/**
 * Waits for a just-finished game to show up in the archive.
 * Matches by game id when known, otherwise takes a game that ended after `since` (unix seconds).
 */
export async function waitForGame(
  username: string,
  gameId: string | null,
  since: number,
  { attempts = 8, delayMs = 4000 } = {},
): Promise<ArchivedGame | null> {
  for (let i = 0; i < attempts; i++) {
    const games = await recentGames(username);
    const match = gameId
      ? games.find((g) => g.url.endsWith(`/${gameId}`))
      : games.find((g) => g.end_time >= since);
    if (match) return match;
    await new Promise((r) => setTimeout(r, delayMs));
  }
  return null;
}

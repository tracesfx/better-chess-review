import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { fetchArchive, fetchArchiveUrls } from '../lib/chesscom';
import { describeTimeControl, summarizeGame, type GameSummary, type Outcome } from '../lib/gameSummary';
import type { Message, MessageResponse } from '../lib/messages';
import { getSettings, saveSettings } from '../lib/settings';
import '../theme.css';
import './games.css';

const TIME_CLASSES = ['all', 'bullet', 'blitz', 'rapid', 'daily'] as const;
const OUTCOMES: Record<Outcome, string> = { win: '+', loss: '−', draw: '=' };
const MONTHS_PER_LOAD = 1;

interface Month {
  label: string;
  games: GameSummary[];
}

/** "2026/11" from an archive address, shown as "November 2026". */
function monthLabel(url: string): string {
  const [year, month] = url.split('/').slice(-2).map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function useGames(username: string) {
  const [archives, setArchives] = useState<string[] | null>(null);
  const [months, setMonths] = useState<Month[]>([]);
  const [next, setNext] = useState(0); // how many archives, counting from the newest, have been read
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = useRef(0);

  const loadMore = useCallback(
    async (list: string[], from: number, name: string, id: number) => {
      setBusy(true);
      try {
        const urls = list.slice(Math.max(0, list.length - from - MONTHS_PER_LOAD), list.length - from).reverse();
        const loaded = await Promise.all(
          urls.map(async (url): Promise<Month> => {
            const games = await fetchArchive(url);
            return {
              label: monthLabel(url),
              games: games
                .filter((g) => g.rules === 'chess')
                .map((g) => summarizeGame(g, name))
                .filter((g): g is GameSummary => g !== null)
                .sort((a, b) => b.endTime - a.endTime),
            };
          }),
        );
        if (run.current !== id) return;
        setMonths((m) => [...m, ...loaded]);
        setNext(from + urls.length);
      } catch (err) {
        if (run.current === id) setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (run.current === id) setBusy(false);
      }
    },
    [],
  );

  useEffect(() => {
    const id = ++run.current;
    setArchives(null);
    setMonths([]);
    setNext(0);
    setError('');
    if (!username) return;
    setBusy(true);
    fetchArchiveUrls(username)
      .then((list) => {
        if (run.current !== id) return;
        setArchives(list);
        return loadMore(list, 0, username, id);
      })
      .catch((err: unknown) => {
        if (run.current !== id) return;
        setError(err instanceof Error ? err.message : String(err));
        setBusy(false);
      });
  }, [username, loadMore]);

  const hasMore = !!archives && next < archives.length;
  return {
    months,
    busy,
    error,
    hasMore,
    empty: !!archives && archives.length === 0,
    more: () => archives && loadMore(archives, next, username, run.current),
  };
}

function App() {
  const [username, setUsername] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [timeClass, setTimeClass] = useState<(typeof TIME_CLASSES)[number]>('all');
  const [outcome, setOutcome] = useState<'all' | Outcome>('all');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    getSettings().then((s) => {
      setUsername(s.username);
      setDraft(s.username);
    });
  }, []);

  const { months, busy, error, hasMore, empty, more } = useGames(username ?? '');

  const shown = useMemo(
    () =>
      months
        .map((m) => ({
          ...m,
          games: m.games.filter(
            (g) =>
              (timeClass === 'all' || g.timeClass === timeClass) &&
              (outcome === 'all' || g.outcome === outcome) &&
              g.opponent.name.toLowerCase().includes(search.trim().toLowerCase()),
          ),
        }))
        .filter((m) => m.games.length > 0),
    [months, timeClass, outcome, search],
  );

  const review = async (game: GameSummary) => {
    setStatus('Opening…');
    const msg: Message = { type: 'REVIEW_PGN', pgn: game.pgn, url: game.url };
    const res: MessageResponse = await chrome.runtime.sendMessage(msg);
    setStatus(res.ok ? '' : res.error);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = draft.trim();
    setUsername(name);
    saveSettings({ username: name });
  };

  if (username === null) return null;

  return (
    <div className="page">
      <header className="bar">
        <h1>Game History</h1>
        <form onSubmit={submit}>
          <input value={draft} placeholder="chess.com username" onChange={(e) => setDraft(e.target.value)} />
          <button className="primary" disabled={!draft.trim()}>
            Load
          </button>
        </form>
      </header>

      <div className="filters">
        <div className="tabs" role="tablist">
          {TIME_CLASSES.map((t) => (
            <button key={t} role="tab" aria-selected={timeClass === t} onClick={() => setTimeClass(t)}>
              {t}
            </button>
          ))}
        </div>
        <select value={outcome} onChange={(e) => setOutcome(e.target.value as typeof outcome)}>
          <option value="all">All results</option>
          <option value="win">Wins</option>
          <option value="loss">Losses</option>
          <option value="draw">Draws</option>
        </select>
        <input value={search} placeholder="Search opponent" onChange={(e) => setSearch(e.target.value)} />
      </div>

      {!username && <p className="note">Enter your chess.com username to see your games.</p>}
      {error && <p className="note error">{error}</p>}
      {status && <p className="note">{status}</p>}
      {empty && <p className="note">{username} has no games yet.</p>}

      {shown.map((month) => (
        <section key={month.label}>
          <h2>{month.label}</h2>
          <ul className="games">
            {month.games.map((g) => (
              <li key={g.id}>
                <span className={`result ${g.outcome}`} title={g.outcome}>
                  {OUTCOMES[g.outcome]}
                </span>
                <div className="players">
                  <div>
                    <i className="dot white" /> {g.userColor === 'black' ? g.opponent.name : g.user.name}{' '}
                    <span className="rating">({g.userColor === 'black' ? g.opponent.rating : g.user.rating})</span>
                  </div>
                  <div>
                    <i className="dot black" /> {g.userColor === 'black' ? g.user.name : g.opponent.name}{' '}
                    <span className="rating">({g.userColor === 'black' ? g.user.rating : g.opponent.rating})</span>
                  </div>
                </div>
                <div className="how">
                  <div>
                    {g.outcome === 'draw' ? 'Draw' : g.outcome === 'win' ? 'Won' : 'Lost'}
                    {g.reason && ` by ${g.reason}`}
                  </div>
                  <div className="muted">{g.opening ?? ' '}</div>
                </div>
                <div className="control">
                  <div className={`class ${g.timeClass}`}>{g.timeClass}</div>
                  <div className="muted">{describeTimeControl(g.timeControl)}</div>
                </div>
                <div className="accuracy" title="chess.com's accuracy for this game">
                  {g.accuracy ? (
                    <>
                      {g.accuracy.user.toFixed(1)}
                      <span className="muted"> / {g.accuracy.opponent.toFixed(1)}</span>
                    </>
                  ) : (
                    <span className="muted">–</span>
                  )}
                </div>
                <div className="when muted">{new Date(g.endTime * 1000).toLocaleDateString()}</div>
                <button className="primary" onClick={() => review(g)}>
                  Review
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {username && !busy && !error && !empty && shown.length === 0 && <p className="note">No games match.</p>}
      {busy && <p className="note">Loading…</p>}
      {hasMore && !busy && (
        <button className="secondary more" onClick={more}>
          Load an earlier month
        </button>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

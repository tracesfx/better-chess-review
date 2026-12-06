import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Message, MessageResponse } from '../lib/messages';
import { DEFAULT_SETTINGS, getSettings, saveSettings, type Settings } from '../lib/settings';
import '../theme.css';
import './popup.css';

function send(msg: Message): Promise<MessageResponse> {
  return chrome.runtime.sendMessage(msg);
}

function Popup() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [pgn, setPgn] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    getSettings().then(setSettings);
  }, []);

  const update = (patch: Partial<Settings>) => {
    setSettings((s) => ({ ...s, ...patch }));
    saveSettings(patch);
  };

  const run = async (msg: Message) => {
    setStatus('Working…');
    const res = await send(msg);
    if (res.ok) window.close();
    else setStatus(res.error);
  };

  return (
    <div className="popup">
      <div className="title">
        <img src="../icons/icon-48.png" alt="" />
        <h1>Better Chess Review</h1>
      </div>

      <label>
        chess.com username
        <input
          value={settings.username}
          placeholder="your username"
          onChange={(e) => update({ username: e.target.value.trim() })}
        />
      </label>

      <label className="row">
        <input type="checkbox" checked={settings.autoOpen} onChange={(e) => update({ autoOpen: e.target.checked })} />
        Open a review automatically when a game ends
      </label>

      <label className="row">
        <input type="checkbox" checked={settings.fast} onChange={(e) => update({ fast: e.target.checked })} />
        Fast mode (quicker, a little less accurate)
      </label>

      <label>
        Engine depth: {settings.fast ? 'not used in fast mode' : settings.depth}
        <input
          type="range"
          disabled={settings.fast}
          min={10}
          max={24}
          value={settings.depth}
          onChange={(e) => update({ depth: Number(e.target.value) })}
        />
      </label>

      <button className="primary" disabled={!settings.username} onClick={() => run({ type: 'REVIEW_LATEST' })}>
        Review my latest game
      </button>
      <button
        className="secondary"
        onClick={() => {
          chrome.tabs.create({ url: chrome.runtime.getURL('games/index.html') });
          window.close();
        }}
      >
        Browse my games
      </button>

      <div className="divider" />
      <textarea rows={4} placeholder="…or paste a PGN" value={pgn} onChange={(e) => setPgn(e.target.value)} />
      <button className="secondary" disabled={!pgn.trim()} onClick={() => run({ type: 'REVIEW_PGN', pgn })}>
        Review PGN
      </button>

      {status && <div className="status">{status}</div>}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Popup />
  </StrictMode>,
);

# Better Chess Review

A Chrome (Manifest V3) extension that opens a game review in a new tab when a chess.com game
finishes. All analysis runs locally with Stockfish compiled to WebAssembly; nothing is sent
anywhere except requests to chess.com's public API to fetch your game's PGN.

## Install guide

Better Chess Review is not on the Chrome Web Store yet, so you load it by hand. It takes about
five minutes and works in Chrome, Edge, Brave and other Chromium browsers.

![The review page](docs/images/review.png)

### 1. Get the code

Download it from GitHub (**Code → Download ZIP**) and unzip it, or clone it:

```sh
git clone https://github.com/tracesfx/better-chess-review.git
cd better-chess-review
```

### 2. Build it

Install [Node.js](https://nodejs.org) (the current LTS is fine), then run this in the project folder:

```sh
npm install
npm run build
```

This creates a `dist/` folder. That folder is the extension.

### 3. Load it into Chrome

1. Open `chrome://extensions` in the address bar.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `dist/` folder.

![Developer mode and Load unpacked on chrome://extensions](docs/images/step-extensions.svg)

### 4. Pin it and set your username

Pin the extension so it is always one click away, then open it and type your chess.com username.

![Pinning the extension](docs/images/step-pin.svg)

<img src="docs/images/popup.png" alt="The extension popup" width="300">

- **Open a review automatically when a game ends**: leave this on and play as usual. When your
  game finishes, a review tab opens by itself.
- **Fast mode**: quicker, a little less accurate.
- **Engine depth**: higher is more accurate and slower.
- **Review my latest game**, or paste any PGN to review it.

### 5. Browse your past games

Click **Browse my games** in the popup to see your games by month, filter them by time control or
result, and open any of them in the review.

![Game history](docs/images/games.png)

### Updating

Pull or download the new code, run `npm run build` again, then click the reload icon on the
extension's card in `chrome://extensions`.

### Troubleshooting

- **No review opens after a game**: check that your username is set in the popup and that you
  are signed in to chess.com in that browser. The game can take a few seconds to appear in
  chess.com's archive; the extension keeps checking for a short while.
- **Analysis feels slow**: tick **Fast mode** or lower the engine depth. Only one review tab
  analyses at a time; others wait their turn.
- **`npm` is not recognised**: install Node.js and open a new terminal window.

### For developers

```sh
npm test            # unit tests
npm run typecheck
```

`npm run watch` rebuilds the pages but empties `dist/`, so run `npm run build` before loading the
extension.

## How it works

```
chess.com tab ──(content.ts: "game over")──▶ background.ts ──▶ api.chess.com (PGN)
                                                   │
                                                   ▼
                                    review/index.html?id=… (new tab)
                                    └─ Stockfish WASM in a Web Worker
```

- **`src/content.ts`**: only detects that a game has *ended* (game-over DOM) and reports the game
  id. It never reads moves or positions, so the extension can't assist during a live game.
- **`src/background.ts`**: polls the chess.com monthly archive until the finished game shows up,
  stores the PGN in `chrome.storage.session`, and opens the review tab.
- **`src/lib/engine.ts`**: UCI wrapper. Uses the multi-threaded Stockfish 19 lite build when the
  page is cross-origin isolated (COOP/COEP are set in the manifest) and falls back to the
  single-threaded build otherwise.
- **`src/lib/analysis.ts`**: win% and accuracy (Lichess formulas).
- **`src/lib/classify.ts`**, **`rating.ts`**: move labels and the "played like" estimate.
- **`src/review/`**: the review UI (board, eval bar, eval graph, move list, accuracy).
- **`src/popup/`**: settings plus manual "review latest" and "paste PGN".
- **`src/games/`**: game history list, fed by `lib/chesscom.ts` and `lib/gameSummary.ts`.

## Status

Working:
- Auto-detects finished games
- Local Stockfish analysis with progressive results, eval bar and eval graph
- Classifications: brilliant, great, book, best, excellent, good, forced, inaccuracy, mistake,
  miss, blunder, with badges on the board
- Opening names
- Lichess-style weighted accuracy, per-phase grades and a "played like" rating estimate
- Key moments and retry mistakes
- Move pieces on the board (click or drag) to explore other lines; top three engine lines
- Moves slide on the board, and each player's clock and time spent per move are shown when the PGN has them
- Review tabs analyse one at a time, finished analyses are saved, and a fast mode in the popup
  trades a little accuracy for speed
- Our own piece set, badges and icon, in a layout and palette modelled on chess.com's review
- Game history: browse a player's past games by month, filter them and open any in the review

Later:
- [ ] Calibrate classifications and "played like" against more real games
- [ ] Sounds
- [ ] Optional full (about 94 MB) NNUE engine download

Not planned for now: written coach explanations.

Opening names come from [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings)
(CC0).

## License

GPL-3.0, because the bundled Stockfish.js is GPL-3.0. See `LICENSE`.

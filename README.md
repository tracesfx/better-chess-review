# Better Chess Review

A Chrome (Manifest V3) extension that opens a game review in a new tab when a chess.com game
finishes. All analysis runs locally with Stockfish compiled to WebAssembly; nothing is sent
anywhere except requests to chess.com's public API to fetch your game's PGN.

## Install guide

Better Chess Review is not on the Chrome Web Store yet, so you load it by hand. It takes about
five minutes and works in Chrome, Edge, Brave and other Chromium browsers.

![The review page, here for Morphy's Opera Game](docs/images/review.png)

### 1. Download the extension

The quickest way: go to the [latest release](https://github.com/tracesfx/better-chess-review/releases/latest),
download **better-chess-review-0.1.0.zip** and unzip it into a folder you will keep (Chrome reads
the extension from that folder, so don't delete it afterwards).

<details>
<summary>Or build it from source instead</summary>

Install [Node.js](https://nodejs.org) (the current LTS is fine), then:

```sh
git clone https://github.com/tracesfx/better-chess-review.git
cd better-chess-review
npm install
npm run build
```

This creates a `dist/` folder. That folder is the extension; use it in place of the unzipped
folder below.

</details>

### 2. Turn on Developer mode

Open `chrome://extensions` and switch on **Developer mode** (top right). Three buttons appear
under the title.

![chrome://extensions with Developer mode on](docs/images/ext-1-developer-mode.png)

### 3. Load the extension

Click **Load unpacked** and choose the unzipped folder (the one that contains `manifest.json`).
Better Chess Review now shows up in the list.

![Better Chess Review loaded on chrome://extensions](docs/images/ext-2-loaded.png)

### 4. Pin it and set your username

Click the puzzle-piece icon in Chrome's toolbar, then the pin next to Better Chess Review.

![The extensions menu with the pin button](docs/images/pin-1-menu.png)

The pin turns blue and the extension's icon now stays next to the address bar. (Recent versions of
Chrome may have pinned it for you already.)

![Better Chess Review pinned to the toolbar](docs/images/pin-2-pinned.png)

Click the icon, then type your chess.com username.

<img src="docs/images/popup.png" alt="The extension popup" width="420">

- **Open a review automatically when a game ends**: leave this on and play as usual. When your
  game finishes, a review tab opens by itself.
- **Fast mode**: quicker, a little less accurate.
- **Engine depth**: higher is more accurate and slower.
- **Review my latest game**, or paste any PGN to review it.

### 5. Browse your past games

Click **Browse my games** in the popup to see your games by month, filter them by time control or
result, and open any of them in the review.

![Game history, here for a public chess.com account](docs/images/games.png)

### Updating

Download the newest release zip and unzip it over the old folder (or run `npm run build` again if
you built from source), then click the reload icon on the extension's card in
`chrome://extensions`.

### Troubleshooting

- **No review opens after a game**: check that your username is set in the popup and that you
  are signed in to chess.com in that browser. The game can take a few seconds to appear in
  chess.com's archive; the extension keeps checking for a short while.
- **Analysis feels slow**: tick **Fast mode** or lower the engine depth. Only one review tab
  analyses at a time; others wait their turn.
- **`npm` is not recognised** (building from source only): install Node.js and open a new terminal
  window.
- **"Manifest file is missing" when loading**: you picked the wrong folder. Choose the one that
  directly contains `manifest.json`.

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

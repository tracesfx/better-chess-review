# Better Chess Review

A Chrome (Manifest V3) extension that opens a game review in a new tab when a chess.com game
finishes. All analysis runs locally with Stockfish compiled to WebAssembly; nothing is sent
anywhere except requests to chess.com's public API to fetch your game's PGN.

## Build & load

```sh
npm install
npm run build
npm test
```

Then open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and pick the
`dist/` folder. After code changes, run `npm run build` again and click the reload icon on the
extension card.

Open the extension popup and set your chess.com username. You can also review your latest game,
browse your past games, or review a pasted PGN from there.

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

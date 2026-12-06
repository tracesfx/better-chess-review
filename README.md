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

Open the extension popup and set your chess.com username. You can also review your latest game
or a pasted PGN from there.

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
- **`src/lib/analysis.ts`**: win%, move classification, and accuracy (Lichess formulas).
- **`src/review/`**: the review UI (board, eval bar, eval graph, move list, accuracy).
- **`src/popup/`**: settings plus manual "review latest" and "paste PGN".

## Status

Working:
- Auto-detects finished games
- Local Stockfish analysis with progressive results
- Eval bar and eval graph
- Best-move arrow
- Classifications: best, excellent, good, inaccuracy, mistake, blunder
- Accuracy for both players
- Keyboard navigation

TODO (roughly in order):
- [ ] Verify the game-over selectors in `content.ts` against the live chess.com DOM
- [ ] Book moves (opening names) from `lichess-org/chess-openings` (CC0)
- [ ] Great / Brilliant / Miss heuristics (MultiPV 2 is already collected)
- [ ] Lichess-style weighted accuracy
- [ ] Proper board library and our own piece set
- [ ] Tactic explanations (hanging piece, fork, missed mate, …)
- [ ] Retry mistakes, key moments, per-phase accuracy
- [ ] Optional full (≈94 MB) NNUE engine download

## License

GPL-3.0, because the bundled Stockfish.js is GPL-3.0. See `LICENSE`.

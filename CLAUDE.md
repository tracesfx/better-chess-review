# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project

Better Chess Review: a Chrome Manifest V3 extension (Vite + TypeScript + React) that detects a
finished chess.com game, fetches its PGN from the public API and reviews it locally with Stockfish
WASM. **Goal: feature parity with Chess.com's Game Review.**

## Commands

```sh
npm install
npm run build       # typecheck, pages + service worker, content script, copy engine -> dist/
npm run typecheck
npm test            # node:test, files in tests/
npm run watch       # rebuilds pages/background only, and empties dist/ (see below)
```

- `watch` uses only `vite.config.ts`, which has `emptyOutDir: true`. It removes `content.js` and
  `engine/` and does not rebuild them. Use `npm run build` before loading or reloading the extension.
- To try it: `chrome://extensions` → Developer mode → Load unpacked → `dist/`.
- Tests run on Node's built-in type stripping (Node 24). A source file they load must give any
  value import a `.ts` extension. Tests are not typechecked. There is no linter.

## Layout

| Path | Role |
| --- | --- |
| `src/content.ts` | Detects game-over on chess.com, sends `GAME_OVER` |
| `src/background.ts` | Service worker: fetches the PGN, stores it in `chrome.storage.session`, opens the review tab |
| `src/lib/autoReview.ts`, `gameOver.ts` | Auto-open flow and report-once logic, free of browser APIs |
| `src/lib/chesscom.ts` | Published-Data API client, game matching and archive polling |
| `src/lib/engine.ts` | Queued UCI wrapper; scores are normalised to White's point of view |
| `src/lib/analysis.ts` | Win%, classification thresholds, accuracy (pure functions) |
| `src/lib/messages.ts`, `settings.ts` | Message types; `chrome.storage.sync` settings |
| `src/review/` | Review page (`App.tsx` holds the analysis hook and move reviews) |
| `src/popup/` | Settings, "review latest", paste PGN |
| `public/manifest.json` | Manifest, including COOP/COEP needed for multi-threaded WASM |
| `scripts/copy-engine.mjs` | Copies the lite Stockfish builds into `dist/engine/` |

## Rules

- **Fair play:** nothing may assist during a live game. The content script must never read moves
  or positions from the page, and analysis runs only on finished games.
- **Local only:** no analysis servers or telemetry. The only network access is chess.com's public API.
- **License:** GPL-3.0 because Stockfish.js is bundled. New dependencies and assets must be
  GPL-compatible. Do not copy chess.com's piece art, icons, sounds or coach text.
- The content script is built separately as a single IIFE; it cannot load ES module chunks.
- `Evaluation` has exactly one of `cp` / `mate`. Checkmated positions use `±MATED_CP`.
- chess.com's formulas are not public. `analysis.ts` uses Lichess formulas and approximate
  thresholds, so say "approximates" rather than "matches".

## State

Build and tests pass. The review page has run in a Chromium pane with a stubbed `chrome` API,
including multi-threaded Stockfish and retry after an engine failure. There is no record of a run
as a loaded extension: game-over selectors and chess.com archive timing are unverified.

A game is auto-reviewed only if it ended within `RECENT_SECONDS` of the report, and is marked as
reviewed only after its tab opens.

## Roadmap

The ordered TODO list is in `README.md` ("Status"). Parity items not listed there: estimated game
rating, "Forced" classification, exploring alternative moves on the board, engine lines panel,
opening name, classification badges on the board, move sounds, clock times, written coach comments.

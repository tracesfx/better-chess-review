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
npm run openings    # regenerate src/data/openings.json from data/openings/*.tsv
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
| `src/lib/analysis.ts` | Win%, loss thresholds, labels and colours, weighted accuracy |
| `src/lib/classify.ts`, `material.ts` | Per-move label; sacrifice detection by static exchange |
| `src/lib/rating.ts` | "Played like" estimate |
| `src/lib/savedAnalysis.ts` | Finished analyses in `chrome.storage.local` (bump `VERSION` on engine changes) |
| `src/lib/report.ts`, `phases.ts`, `openings.ts` | Per-game summary, game phases, book lookup |
| `data/openings/`, `src/data/openings.json` | lichess-org/chess-openings (CC0) and the generated book |
| `references/` | Untracked chess.com artwork, for visual reference only |
| `src/lib/messages.ts`, `settings.ts` | Message types; `chrome.storage.sync` settings |
| `src/review/` | Review page (`App.tsx` holds the analysis hook and move reviews; `Board.tsx` animates moves and handles dragging; `clocks.ts` reads `[%clk]` comments) |
| `src/popup/` | Settings, "review latest", "browse my games", paste PGN |
| `src/games/`, `src/lib/gameSummary.ts` | Game history page and what it shows per game |
| `src/theme.css` | Shared palette and button styles (page `#302e2b`, panels `#262522`, green `#81b64c`) |
| `public/icons/` | Extension icon PNGs (own design: lens over a pawn on green) |
| `public/manifest.json` | Manifest, including COOP/COEP needed for multi-threaded WASM |
| `scripts/copy-engine.mjs` | Copies the lite Stockfish builds into `dist/engine/` |

## Rules

- **Fair play:** nothing may assist during a live game. The content script must never read moves
  or positions from the page, and analysis runs only on finished games.
- **Local only:** no analysis servers or telemetry. The only network access is chess.com's public API.
- **License:** GPL-3.0 because Stockfish.js is bundled. New dependencies and assets must be
  GPL-compatible. Do not copy chess.com's piece art, icons, sounds or coach text.
  Layout and colours follow chess.com's review as measured on its analysis page (30 px eval bar,
  40 px player rows, side panel on darker background); copy proportions and colours, never assets.
  `references/` stays gitignored; `Pieces.tsx` and `Badge.tsx` are drawn from scratch (same
  colours, similar ideas) and must not be traced from or import those images.
- The content script is built separately as a single IIFE; it cannot load ES module chunks.
- `Evaluation` has exactly one of `cp` / `mate`. Checkmated positions use `±MATED_CP`.
- chess.com's formulas are not public. `analysis.ts` uses Lichess formulas and approximate
  thresholds, so say "approximates" rather than "matches".

## Performance

- Engine threads are half the logical cores. Using all but one made depth-14 searches several
  times slower on the user's 4-core/8-thread laptop.
- Each tab has one engine, shared by the game analysis and the viewed position (`useAnalysis.ts`).
  Tabs take turns through a Web Lock.
- The report is rebuilt after every position, so per-move work must be memoised and cheap. Avoid
  chess.js verbose move generation in per-move code.
- Some positions take far longer than average to reach a fixed depth, so depth mode also caps
  each search at `DEPTH_MODE_NODES` (about two seconds).

## State

Build and tests pass. The user has confirmed that the loaded extension auto-opens a review quickly
after a real bullet game (before the classification and UI features were added). Those features
have run in a Chromium pane with a stubbed `chrome` API.

A game is auto-reviewed only if it ended within `RECENT_SECONDS` of the report, and is marked as
reviewed only after its tab opens.

Classification rules and the "played like" curve are our own heuristics and are not calibrated
against chess.com. Labels can differ slightly between runs with the multi-threaded engine.

## Roadmap

The remaining list is in `README.md` ("Status"). The user has decided to skip written coach
explanations, and to leave polish (sounds, full engine) for later.

<!-- coderabbit-ai-generated:v1 -->

# MAX-CHESS · From Arena to review

The product route is `/max-chess` in Marketplace. Portal’s existing `/hud` receives only a position when the player explicitly shares. This implementation builds on MAX-PORTAL `09f606b7d018ab19eeccba0c1dae72ae16686f45`. No accessible commit or original build for `79ebe7a` or `64cea07` was identified. The additions below are reconstructed work. Phase 2 evidence remains governed by [the separate register](MAX-CHESS-PHASE-2.md).

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:ec1fc65b3190b463feb5fb66f7788b1b63bdc849b9955aedb1002928bf27f46f -->

## WP011 completion requirements

The [premium experience completion spec](MAX-CHESS-WP011-COMPLETION.md) adds the mandatory board and piece collections, the calibrated playing spectrum, Tournament/Analysis/Cinematic modes, and the native rendering and video benchmark. It extends the candidate's completion criteria. Existing analytical contracts and Phase 2 evidence decisions remain in force.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3b99fdde836ee61659fa4ba4ef56cd0640676dc8e9d9778844a4653d03fbd148 -->

### Device save for a local match

The player can explicitly save one local match in this browser's persistent storage, restore it after closing the tab and delete the save. Saving over an existing slot and restoring over the current game require confirmation. The save contains the full PGN and checked final FEN, including any recorded result. Other people using the browser may be able to read it; clearing browser data removes it. This is not a cloud or account save. Automatic drafts remain scoped to the current tab. Studies stay separate, and replay and analysis do not write to the device save. If storage is unavailable, export PGN to keep the game.

## Customer paths and state boundaries

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

1. **Play.** The Arena requests native WebGL2 first. Select a piece and destination or use the keyboard; choose promotion before moving. Camera changes are local. A failed renderer exposes a playable fallback and retry. The separate 2D board works without a GPU. Export PGN for a durable copy; the tab draft is not a cloud save.
2. **Study.** Import one PGN or a FEN, or practice from a replay position. A study has its own rules instance and is discarded on exit or reload. Export it before leaving. Replaying the prefix retains repetition history; a practice branch begins at the displayed FEN without earlier repetition history. Switching sources ends a board share. The flagship demonstration never replaces the local game.
3. **Inspect.** In Battle Studio, seek a move, follow a piece through its role changes, compare pressure or examine a tactical candidate. MAX Render filters moments and traces the current move, recent sequence or piece career. Links to replies and follow-ups are retrospective. Download analysis JSON to inspect the source positions. The playback speed affects presentation only.
4. **Review.** Use the current Arena game or enter a PGN, select the reviewed side, then add it to the batch. Explore development, opt in to opponent labels, compare recorded positions or danger levels, inspect matching and contrary turns, and try a legal alternative without editing a game. Reopen a reviewed line in the Arena as a study. An account save uses the existing explicit revision protocol. A stale save requires loading the remote revision. A review export, raw PGN and the analysis export have different contents. Source PGNs may include player names.

## Analytical contract

`apps/marketplace/src/chess/events.ts` is the producer of `max-chess/analysis/1`. The producer starts at the first pre-move FEN, replays each move with chess.js and rejects a mismatch in SAN or either FEN. A record is identified by `gameId` within its source plus one-based `ply` and the position pair. Arena IDs are local to a mounted source; a reviewed game uses its record ID. Never join two sessions by ply alone. Origins identify pieces relative to the supplied starting board, not previous history. Castling tracks the rook; promotion preserves pawn lineage while `capturedPiece` records the type actually taken. `materialDelta` and `material` are White minus Black with weights 1/3/3/5/9, including promotion gains. No king value or engine search is implied.

| Class | Example and limits |
| --- | --- |
| `fact` | SAN, mover, capture or a recorded reply, traceable to a game and board. |
| `calculation` | Attack geometry, material, pressure change, role differences. Attacks can include pinned pieces. |
| `candidate` | Fork, loose mover, pivot or conversion. Check the counterevidence and next position. No forced line is claimed. |
| `experimental` | Repeated deployment and overlapping archetype rules. Observe opportunities, nonmatches and sparse samples. They do not establish personality. |
| `narrative` | Captions and flagship story. Presentation adds no evidence. |

`director.ts` enriches events for `max-chess/render/1`. Structural phase is heuristic; a change requires two consecutive proposals. Missing future turns stay unknown. `development.ts` uses each game's selected side, distinguishes a zero rate from missing opportunities and withholds longitudinal labels for fewer than three qualifying games. Order is batch order, not a verified calendar. `OpponentStudy.tsx` partitions by side per record; labels are unverified metadata. A practice line compares one legal ply only. No named identity, analysis payload or draft is added to the HUD wire format; `ChessPosition.tsx` computes its single-move summary locally from the validated frame. It cannot infer a full career.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:686ea53d2b9617220487176897a2f7fdb8397fa8922d7d8f8fc744cdd1b5c0e4 -->

## WP-MC-FINAL-001 · interaction and rendering boundaries

The recoverable predecessor is `83878f1a940789c306df338beb327396e73e975f`. Opening scaffolds now enter the same isolated study workflow as imported games. Previously they replaced the local draft with a FEN and discarded the opening sequence. The selected line now retains its moves for analysis and review. Leaving a study requires confirmation. Resetting a played line also requires confirmation. A study is still temporary; use PGN export to keep it.

The displayed position drives the Arena, pressure map, opening telemetry and an explicitly connected HUD. Live play and manual history selections return the analysis source to the Arena after a synthetic demonstration. The review import control takes the **full current line**, not a truncated replay. Exported `max-chess/analysis/1` fields are unchanged. Reconstruction checks mover color, piece, capture and promotion in addition to SAN and both positions. A castling reply can move an attacked rook away while leaving other targets available. A resulting capture is still only a conversion candidate.

- `SquareBoard.tsx` is shared by explicit 2D mode and GPU fallback. Each board has one tab stop; use arrows, Home and End, then Space or Enter. A dot marks a legal landing, a ring marks a capture, and an inset border marks selection. The pressure map and read-only HUD share directional navigation. Replay and terminal positions allow inspection without play.
- `ChessScene.tsx` discards a pointer selection once it has left tap tolerance, even if the pointer returns. Multitouch cancels selection. A failed renderer retry restores keyboard focus to Retry. The capability guard and the separate 2D option remain available. Under reduced motion, native piece transitions and camera rotation settle immediately and CSS transitions are disabled.
- While `/max-chess` is active, the closed Marketplace world uses its existing static background instead of a second WebGL loop. Explicitly opening the world restores its renderer; returning retains the Arena. Gameplay does not own Portal state. The two Vite builds split the UI runtime, Three core and WebGL renderer without changing the chunk warning threshold. This improves cache boundaries; it does not imply fewer total bytes on first load.

For finalization tests, use the commands below and the shared Preview procedure. Omit the `max-chess` filter to run all Marketplace browser regressions. For the separate Portal client tests run `node_modules/.bin/vitest run --config apps/pages/vite.config.ts apps/pages/src/api/__tests__ --maxWorkers=2 --reporter=verbose`. This selects frontend tests without the Worker database plugin. Neither synthetic staff fixtures nor local account routes demonstrate deployed access.

## Reproduce


<!-- /coderabbit-ai-generated:v1 -->

From the repository root with Node 24 and npm 11, use `npm ci --include=dev --no-audit --no-fund`. Run the following checks serially:

```sh
npm run test -w @max/marketplace -- --maxWorkers=2 --reporter=verbose
NODE_ENV=production npm run build -w @max/marketplace -w @portal/pages
```

In separate terminals run `npm run dev:marketplace` and `npm run dev:pages`. Register the cloud Preview for `http://localhost:5174/max-chess` and `http://localhost:5173/hud`. Use an idle, dedicated Preview, no other controller, and a new artifact directory. From the root:

```sh
set -eu
PLAYWRIGHT_SHARED_CDP=$(coderabbit-agent-browser get cdp-url)
export PLAYWRIGHT_SHARED_CDP
: "${PLAYWRIGHT_SHARED_CDP:?Preview required}"
node_modules/.bin/playwright test -c playwright.marketplace.config.ts max-chess --workers=1 --trace=on --output=/tmp/max-chess-evidence
```

The account case intercepts requests. Neither it nor DOM tests exercise a real account or D1. Browser viewports approximate screen sizes. A skipped hardware test is not a pass. No migration or production test is part of these commands.

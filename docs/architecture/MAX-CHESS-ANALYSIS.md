<!-- coderabbit-ai-generated:v1 -->

# MAX-CHESS · From Arena to review

The product route is `/max-chess` in Marketplace. Portal’s existing `/hud` receives only a position when the player explicitly shares. This implementation builds on MAX-PORTAL `09f606b7d018ab19eeccba0c1dae72ae16686f45`. No accessible commit or original build for `79ebe7a` or `64cea07` was identified. The additions below are reconstructed work. Phase 2 evidence remains governed by [the separate register](MAX-CHESS-PHASE-2.md).

## Customer paths and state boundaries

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

## Reproduce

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

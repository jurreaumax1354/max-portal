<!-- coderabbit-ai-generated:v1 -->

# MAX-CHESS Phase 2 · Architecture and implementation status

December 13, 2026 · MAX-PORTAL · baseline `bb9eb63b328873fb26874766025bdcbd3f978f98`

**Status: HUD sharing verified in development. Native Arena acceptance remains open.**

## Ownership and use

1. Run `npm run dev:marketplace` and `npm run dev:pages`. Start at `http://localhost:5174/max-chess`. Select **Share with Spatial HUD** to open `http://localhost:5173/hud#max-chess`. Allow the new tab; production requires Portal staff sign-in. Selecting the node alone displays instructions without a board.
2. Marketplace `MaxChess.tsx` owns the local chess.js game, queen promotion, PGN recovery/export, FEN scaffolds and SAN history. Select a history move to replay up to that ply, or replay from the start. Return to live play to move again. Replay uses a separate game and does not overwrite the draft. The Phase 1 keyboard board remains an explicit option. The local tournament uses its original tab draft keys. Review JSON retains the comparisons map and includes each game's comparison; the account snapshot and Worker schema are unchanged.
3. Portal Pages `main.tsx` gates `/hud` through `GovernorLayout`. `BemaxSpatialHUD` owns panel visibility, `SpatialHUDPage` owns mode and the existing WebGL/Canvas2D renderer, sizing, recovery, peer manager and media panel. The chess node lazily mounts `spatial/ChessPosition.tsx` in that overlay. The board is an interactive CSS perspective grid, independent of GPU availability. No separate HUD, route, renderer service or change to Marketplace's catalog `UnifiedHUD`.
4. Gold marks the last move. Mint and violet encode the sign of weighted control from the same `maxChessDoctrine.ts` used in the lab. A local inspection temporarily overrides shared focus; another update restores Arena focus. Rings and the text list show chess.js destinations. MAX Intelligence here is a descriptive heuristic; there is no search, prediction, engine evaluation or external inference.

## Chess/HUD contract v1

Source: `apps/marketplace/src/chess/spatialContract.ts`, `SharePosition.tsx` and `apps/pages/src/spatial/ChessPosition.tsx`.

| Boundary | Rule |
| --- | --- |
| Consent and identity | One explicit share opens one Window. The HUD requires a Portal actor and session; the development identity is excluded in production. The HUD transfers a fresh reply port to the Arena opener using an exact target origin. The Arena accepts `max-chess/1/ready` only from that popup, the exact Portal origin and exactly one port. Production pair: `https://marketplace.maxjurrreau1350.workers.dev` and `https://portal-os1.pages.dev`. Other origins require an explicit mapping change. |
| Updates | On connection, selection, move, undo, reset, scaffold load and replay, publish a complete `max-chess/1/position` frame: increasing positive safe integer `sequence`, canonical `fen`, `selected` square or null, Boolean `replay`, `last` null or `{before, san}`. Sequence belongs to the port. No review metadata, credentials, PGN headers, player names or draft keys. |
| Provenance and validation | Rebuild a private chess.js game, replay the claimed last SAN from the prior FEN and compare resulting FEN. Check side to move for selection. Reject malformed, inconsistent or stale frames and clear the board. Derive targets and pressure locally. This verifies the last transition, not full history or player identity. |
| Interaction | HUD inspection and pressure toggle are local only. Arena consumes only `detach` on the reply port. No remote move, game write or review operation. Existing peer frames still carry the mode label and cursor only. |
| Lifetime | Two-minute handshake window. Arena sends `pulse` every two seconds; HUD checks a twelve-second deadline. Stop, mode exit, page exit, actor change, lost connection or unmount invalidate the view or close the port. Reopen from the Arena to grant a fresh share. Background tab throttling can time out a share. |

## Limitations

The trust boundary is the two configured application origins and the existing Portal session, not a server-signed game or a customer-to-staff account association. Share only with the staff session in the opened tab. Requires a retained opener and MessageChannel. No cross-device broadcast. Development used the repository's local staff bypass. Production authentication, deployed popup policies, live media, multi-peer connectivity and remote customer storage were not exercised. No deployment, migrations or MAX-CORE, BEEMAX or ICV integration changes.

## Native 3D verification · MAX-CHESS

December 13, 2026 · **Blocked in the shared Chromium browser.** No native frame or premium visual sign-off is claimed.

### Implementation

`ChessScene.tsx` still attempts Three.js WebGL first on each visit. The scene uses a perspective camera, procedural lathed and extruded pieces, ivory and dark polished materials, brass trim, maple/walnut tiles, hemisphere and directional lighting and a 1024-pixel PCF shadow map. No external model fetch is required. Piece models and tile geometry are shared. Selection changes materials in place; placement changes rebuild instances without replacing the renderer. Rendering is requested for changes, resize and camera motion. Piece hits resolve to the occupying square. Right drag or touch orbit, rotation buttons, zoom, flip and reset control the camera. Context loss or creation failure exposes a labeled playable board and retry.

### Browser evidence

Shared Preview Chromium 158 on Linux, launched with GPU rendering disabled. Both `document.createElement("canvas").getContext("webgl2")` and the WebGL 1 probe returned null. The Arena rendered 64 fallback buttons; Portal reported 2D fallback. The native-only Playwright test skipped. Neither the Arena fallback nor the HUD perspective grid constitutes WebGL evidence. No GPU timing, shadow quality, camera accuracy or native picking result is available.

### Remaining acceptance run

Use a WebGL2-enabled browser with both applications running. Run `npm run test:e2e:marketplace -- max-chess-spatial` and require the native case to execute. Capture a screenshot of the actual canvas and renderer identity; check a nonblank board, correct piece silhouettes, contrast, shadows, edge framing and responsive resizing. Verify e2–e4, capture, promotion, undo and replay with native picking; orbit, zoom, flip and reset between moves. Verify the same canvas survives moves, then lose the context, confirm the fallback retains the position and retry on a fresh context. Check sustained interaction and idle rendering before visual approval.

## MAX-CHESS verification results · December 13, 2026

### Automated checks

| Check | Observed |
| --- | --- |
| `npm run test -w @max/marketplace` | 27 passed, including four new contract cases: isolation and metadata exclusion, stale/invalid frames, promotion, en passant and castling. |
| `npx vitest run apps/worker/test/chess-reviews.test.ts` | 2 passed with local Worker fixtures. |
| `npx vitest run apps/worker/test/spatial.test.ts` | 3 passed for the existing peer protocol. |
| `npm run build -w @portal/pages -w @max/marketplace` | Both TypeScript and Vite builds passed. Vite warned about chunks over 500 kB. |
| `npm run test:e2e:marketplace -- max-chess --timeout=20000` | 8 passed, 1 skipped on the shared Chromium CDP fixture. All six original tests passed unchanged. Two new tests passed for cross-tab isolation and fallback promotion. The native-only case skipped because WebGL2 was unavailable. |

Initial browser testing exposed a sticky heading intercepting clicks and mobile HUD overflow. Both were corrected. The first Phase 1 run also exposed missing bracket controls, review deep linking and account labels. Restored the original bracket and review interactions from repository history, retaining current scaffolds and account persistence. No test expectations were relaxed.

### Runtime observations

Shared Chromium 158 via `coderabbit-agent-browser`, local Vite servers 5174/5173, synthetic local positions. Confirmed e2 → e3/e4 targets in HUD, independent d2 inspection with e2 still selected in Arena, 1. e4 d5 2. exd5, matching capture trail, replay to e4, stop sharing, reload to the live three plies and undo. A forced fallback fixture promoted a7 to a8=Q+, recovered from PGN and undid it. A 390 × 844 HUD fit horizontally and detached on PATH-B selection. Desktop and mobile screenshots show the HUD overlay and fallback only. The media panel returned 502 without the local API; chess sharing used the private browser channel. Review account browser calls used a fixture; Worker tests were separate. No live account or deployment was used.

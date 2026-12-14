<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5a50d63a3df298cc7754bfa23bdf4a1deab323bc6433ec4cf91b8bb5b85efb20 -->

# MAX-CHESS Phase 2 · Architecture and implementation status

## Blocker investigation · December 13, 2026 · BLOCKED

Branch `coderabbit/phase-2-acceptance-verification/6764de0a`, clean starting HEAD `5b3d904df9ec50dbb3e8fd8773b20792df235d59`. `git diff --stat ecad943 HEAD` showed only the earlier architecture report relative to `ecad943bf82c8b388a5301a37bb41d00b040869e` (implementation `443c09084a556751c09c44bfcbd2fe515b3f7de6`). No application, fixture, schema, test or deployment change. The current decision supersedes prior status. See the original reports in the evidence archive.

| Gate | Decision | Evidence still required |
|---|---|---|
| Native WebGL2 | BLOCKED | Hardware renderer, executed test, native captures and recovery |
| Staff access | BLOCKED | Confirm deployment and verify guest denial and two staff identities |
| Review Worker | BLOCKED | Isolated provisioned binding and permitted rollback guard exercise |
| Account timeout | BLOCKED | Evidence identifying the original stall or a traced reproduction |

**0/4 closed. Do not accept Phase 2.**

### 1 · Hardware WebGL2 — BLOCKED

The authorized shared Preview browser was Chromium 158.0.8127.107 on Linux. Both new canvas contexts returned null; CDP reported `webgl: disabled_off`, no separate WebGL2 status and a blank device string. Both runs reached the existing native case and skipped on its capability guard. No authorized hardware alternative was attached. No native frame, screenshot, appearance, shadow, camera, picking, performance, reuse, context loss or restoration result. The earlier fallback capture remains fallback evidence only. Require a hardware-backed Preview and a non-skipped native case, then complete the visual and recovery checks below.

### 2 · Deployed staff authorization — BLOCKED

The configured Portal URL returned HTTP 200 in a fresh guest context with empty cookies and origins. It displayed Governor workspace navigation without a password field, Spatial HUD, chess node or board. The normal Preview tab showed the same result. Module `/assets/index-CmBfqDQX.js` was observed; its source revision is unconfirmed. This differs from the earlier local build’s sign-in gate. A rendered shell establishes neither protected data access nor successful denial. No credentials were submitted and no private actions were attempted.

Confirm the deployed revision and intended guest behavior with the deployment owner. A sanctioned staff test session and second actor are required to check authorized access, denial, expiry, actor transitions, the deployed Marketplace popup and disconnect/cleanup. No development identity was used as production evidence.

### 3 · Customer review Worker — BLOCKED before execution

`npx vitest run apps/worker/test/chess-reviews.test.ts` was withheld. No pre-provisioned test DB was supplied. `vitest.config.ts` disables remote bindings and loads all 52 Worker migration files through 0052. The suite calls `applyD1Migrations` unconditionally in `beforeAll`. The installed helper issues CREATE TABLE IF NOT EXISTS for `d1_migrations` and applies any names missing from its ledger. A schema without a complete ledger is insufficient.

`0006_ecosystem.sql` defines customer_accounts (id, identity_subject, name, created_at) and customer_sessions (token_hash, customer_id, expires_at). `0041_chess_reviews.sql` adds chess_reviews (customer_id primary key referencing accounts with cascade delete, revision, payload, updated_at). The first case also executes `0041_chess_reviews.down.sql`: it creates/clears `_rollback_guard` and expects a CHECK rejection with a saved row before DROP statements. The second covers invalid and oversized bodies. A provisioned schema alone does not remove that rollback attempt. Require an isolated, fully provisioned test binding with verified ledger and an authorized way to exercise the guard. Neither test ran; no SQL applied.

### 4 · Account timeout — TESTED, cause BLOCKED

The preserved failure was a whole-test 20 s timeout at `max-chess.spec.ts:136` waiting for Save after reload, not evidence of a 20 s API call. The earlier isolated pass took 6.7 s. At intake only `.last-run.json` remained under test-results; the original trace and error context referenced by the log were absent. The case intercepts all review requests. Live review API latency is excluded. `main.tsx` lazy-loads MaxChess; `useTabDraft` restores games synchronously on mount and ValidationLab disables Save while busy or empty. The original log cannot distinguish late rendering, state loss or browser scheduling.

Both new runs kept the 20 s limit and unchanged assertions. First: account passed in 5.2 s; 7 passed, 1 skipped and a separate PGN file read failed with ENOENT. A second CDP client connected during that run; Playwright configures a context download path, so interference is plausible but unproven. Serial traced run: 8 passed, native skipped, account 5.4 s. Reload 1,370 ms, subsequent Save click 981 ms, conflict assertion 88 ms. Mock responses: save 200, stale save 409, load 200, delete 200. No reproduced application defect. Keep the gate open pending the original trace or a captured recurrence. Use separate output directories and one CDP client during tests; retain trace, actionability log and draft presence on failure.

### Reproduction and evidence

Ubuntu 26.04, Node 24.21.0, Playwright 1.65.2, Vite 8.3.5; repository root, two separate Vite processes, shared cloud Preview. Run the probe separately from Playwright to avoid competing CDP clients. The first repeat overlapped the probe. Trace timings are from the second run only.

```bash
npm run dev:marketplace
npm run dev:pages
coderabbit-agent-browser open http://localhost:5174/max-chess
coderabbit-agent-browser eval '({ua:navigator.userAgent,gl2:!!document.createElement("canvas").getContext("webgl2"),gl:!!document.createElement("canvas").getContext("webgl")})'
coderabbit-agent-browser open 'https://portal-os1.pages.dev/hud#max-chess'
export NODE_PATH="$PWD/node_modules" PLAYWRIGHT_SHARED_CDP="$(coderabbit-agent-browser get cdp-url)"
node "$WORKSPACE_ROOT/output/blockers/probe.cjs"
npm run test:e2e:marketplace -- max-chess --timeout=20000 --output=/tmp/chess-suite
npm run test:e2e:marketplace -- max-chess --trace=on --timeout=20000 --output=/tmp/chess-serial
python "$WORKSPACE_ROOT/output/blockers/timing.py" /tmp/chess-serial/*explicitly*/trace.zip
```

## Prior acceptance record · retained verbatim below

<!-- /coderabbit-ai-generated:v1 -->

December 13, 2026 · MAX-PORTAL · baseline `bb9eb63b328873fb26874766025bdcbd3f978f98`

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a63d3d3a705002e1333c7085c61611263fdabd2fa3420c94e66f03362b53a2a5 -->

December 13, 2026 · MAX-PORTAL · `coderabbit/phase-2-acceptance-verification/6764de0a`

Tested PR #33 merge `ecad943bf82c8b388a5301a37bb41d00b040869e`. Its tree equals implementation `443c09084a556751c09c44bfcbd2fe515b3f7de6`. First parent `bb9eb63b328873fb26874766025bdcbd3f978f98` is the pre-Phase 2 baseline.

**Decision: keep Phase 2 open.** Hardware WebGL2 and deployed staff authorization lack runtime evidence. The local HUD and playable fallback passed their observed flows.

| Workstream | Classification | Evidence and limit |
|---|---|---|
| Implementation integrity | ACCEPTED | All 17 merge paths present and in scope. Initial tree clean. Three standalone reports absent at intake, supplied with this run. |
| Arena native 3D | IMPLEMENTED · BLOCKED | No WebGL2 context; native test skipped. No native screenshot. |
| Fallback and retry | RUNTIME VERIFIED | Mobile e4 persisted after another failed context request. Successful return to native remains open. |
| Marketplace rules and review UI | TESTED · RUNTIME VERIFIED | All six original browser cases passed across runs, one after timeout. Account API mocked. |
| Customer review Worker | BLOCKED | Existing suite requires D1 migrations in setup. |
| Existing Spatial HUD | RUNTIME VERIFIED (development) | Explicit local sharing, live capture, replay, inspection, pressure, disconnect and fresh share. |
| Production authentication and authorization | BLOCKED | Local built guest gate observed. No deployed staff or role checks. |

`git status -sb`, `git log -- apps/marketplace/src/chess`, `git diff --name-status HEAD^1 HEAD` and `git diff --stat 443c090 HEAD` established scope. Earlier anchors include `a1f7e7d` (game/drafts), `bd3b631` (3D), `a725ca8` (rules), `bfb3d78` (doctrine), `5476902` (review scaffolds), `0cee1c0` (FEN) and `283acfe` (board). The merge touched eight Marketplace chess paths, five Pages paths including chess.js, the lockfile, Playwright configuration, spatial spec and architecture note. Original regression specs and Worker files were unchanged. No unrelated project changes found in the merge or this verification.

**Rollback:** This run changes documentation only. For an implementation rollback, stop active shares and export local PGNs and reviews first. Review a coordinated reversal of PR #33 against its first parent, including both frontends, dependency and test configuration. Recheck drafts, brackets and review compatibility before release; mixed versions may leave a share waiting. No database rollback is indicated. No migration, deployment or rollback was performed.

### Current verification run

From the repository root on Ubuntu 26.04, Node 24.21.0, npm 11.19.0, Vitest 5.0.5, Vite 8.3.5 and Playwright 1.65.2. `npm ci --no-audit --no-fund` installed locked dependencies. Start `npm run dev:marketplace` and `npm run dev:pages` separately. Both returned HTTP 200. Preview entry points were opened with `coderabbit-agent-browser open http://localhost:5174/max-chess` and `coderabbit-agent-browser open http://localhost:5173/hud`.

```bash
export PLAYWRIGHT_SHARED_CDP="$(coderabbit-agent-browser get cdp-url)"
export NODE_PATH="$PWD/node_modules"
```

| Command | Result |
|---|---|
| `npm run test -w @max/marketplace` | 27 passed: rules, illegal moves, special captures, promotion, PGN/FEN, doctrine, frame validation and SAN replay. |
| `npx vitest run apps/worker/test/spatial.test.ts` | 3 passed, protocol only. |
| `npm run build -w @portal/pages -w @max/marketplace` | Both passed, chunk warnings over 500 kB. |
| `npm run test:e2e:marketplace -- max-chess --timeout=20000` | 7 passed, 1 skipped, 1 failed. Native unavailable. Account save after reload timed out at line 136. |
| `npm run test:e2e:marketplace -- max-chess.spec.ts:108` | 1 passed in 6.7 s at configured default. Timeout cause unresolved. No expectations changed. |
| `npx vitest run apps/worker/test/chess-reviews.test.ts` | Not run: beforeAll invokes applyD1Migrations. Prior results are historical only. |
| `node_modules/.bin/vite preview apps/pages --host 0.0.0.0 --port 4173 --strictPort` | Local build served guest gate. |
| `node /tmp/hud.cjs` and `node /tmp/boundary.cjs` | Both exited 0. For reproduction copy HUD probe and boundary probe to /tmp. HUD log · Boundary log. |

Browser coverage included legal moves, reload recovery, undo, PGN download, bracket persistence, invalid PGN rejection, hidden metadata, scoring, JSON export, mocked save/conflict/load/source export/delete, replay and forced fallback promotion with recovery. No live customer storage exercised.

At 1440 × 1000, explicit sharing showed e2 with e3/e4 destinations. HUD d2 inspection left Arena e2 selected. Initial pressure classes covered 22 white and 22 black squares; disabling cleared both. After 1. e4 d5 2. exd5 the gold 2 px inset marked e4 and d5. Replay at ply one showed e4 and Black to move, with the live PGN byte-identical during and after replay. The 390 × 844 overlay measured 390 px for both content and client width. These are viewport checks, not physical touch-device tests.

Stop removed the board. A new explicit share restored exd5, followed undo to d5 and left the old view empty. Closing the popup ended sharing; switching to PATH-B detached in Playwright. Direct navigation showed instructions only. A non-Arena localhost:4173 opener timed out without a board. Exact sender, origin and single-port checks were also inspected in source. No port leak profiling or exhaustive negative handshake matrix was performed.

Development used GovernorLayout’s development identity. The local production build at :4173 showed staff sign-in and no board as a guest. SpatialHUDPage checks actor and session and excludes the development token outside DEV; there is no separate chess role test there. Deployed sign-in, role decisions, expiry, actor replacement, popup headers and production origin pairing remain unverified. The media panel showed API 502 and entity connecting without the Worker; chess updates used the browser channel.

Shared cloud Preview, Linux x86_64, Chromium 158.0.8127.107. CDP SystemInfo reported WebGL `disabled_off`, an empty device string and no separate WebGL2 status. Fresh canvas requests returned false for both WebGL2 and WebGL before instrumentation. No hardware renderer identity or frame could be obtained.

At 390 × 844 the Arena exposed 64 fallback squares. Played e2–e4 and clicked Retry 3D. A pass-through counter observed two WebGL2 requests. The fallback returned with e4 occupied and byte-identical saved PGN. New game restored e2 and cleared history. Fallback screenshot only · Runtime log · Skipped native case.

**Open:** actual Three.js initialization, mesh and material appearance, lighting and shadows, camera framing, orbit, zoom, rotation, flip/reset, raycast moves and replay, frame time and idle work, geometry/renderer reuse, loss and recovery. Visible camera buttons do not establish camera behavior.

The original implementation notes and historical test results follow. The current run above governs acceptance.


<!-- /coderabbit-ai-generated:v1 -->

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

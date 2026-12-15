<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:59bc521694642daf8f1646fe3e2ce3844a6e752dca361bedab30a2aa9f80f971 -->

# MAX-CHESS Phase 2 · Architecture and implementation status

## Authoritative Phase 2 evidence register · December 13, 2026

**BLOCKED — 0 of 4 gates closed.** This section governs acceptance. The dated reports below and the investigation branch remain historical records, including their failures and narrower uses of “accepted”. No independent gate approval is recorded. This reconciliation used Git, source and task reports only; no browser, Worker, SQL, authentication or deployment procedure ran.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:888e53d4ad7c156586c9388002441734d139764c72427e4d4f7b2bfe0c9a12bc -->

### Product verification addendum · December 14, 2026

**BLOCKED — 0 of 4 gates closed.** The [product implementation](MAX-CHESS-ANALYSIS.md) is based on `09f606b7d018ab19eeccba0c1dae72ae16686f45`. These later product observations do not replace the baseline or any historical run below. No independent reviewer or formal acceptance decision was supplied.

| Gate | New evidence | Remaining owner action |
| --- | --- | --- |
| 1 | Cloud Chromium 158 returned no WebGL2 context. Native case skipped. Fallback workflows passed at 1440 and 390 CSS pixels. | Hardware QA: attest desktop GPU and mobile target, preserve driver and browser diagnostics, non-skipped native results and interaction recordings. |
| 2 | Local position-sharing and teardown passed. Source review did not establish deployed identity. | Deployment owner: confirm release, routes, bundle and configuration, authorize guest and two staff actors. Independent QA must verify the complete production lifecycle. |
| 3 | Offline inspection reconciled the expected 52 names; no historical ledger or runner log recovered. No SQL or Worker suite executed. | DB/CI owner: attest the isolated test binding, schema and actual ledger; separately authorize setup and rollback guard. QA must verify both original tests. |
| 4 | Original cause inconclusive. On a new shared Preview tab the unchanged synthetic account case passed in 7.3 s at 20 s. The trace has 43 local frames and intercepted 200/409/200/200 responses on one main frame. The dedicated fresh-profile preflight did not pass. | QA and acceptance owner: inspect the new trace, request a dedicated rerun if required and explicitly adjudicate replacement evidence, or supply and independently verify the historical originals. |

### Which revision governs?


<!-- /coderabbit-ai-generated:v1 -->

**Canonical acceptance target: `ecad943bf82c8b388a5301a37bb41d00b040869e`** (PR #33). Its tree `6a9b2a4bd7351adce9e47c86079d1aec3a64762a` is identical to the implementation. The latest committed investigation is D below. The later recovery claim is a task report, not part of D.

| Key | MAX-PORTAL revision | Parentage and provenance |
|---|---|---|
| A | `443c09084a556751c09c44bfcbd2fe515b3f7de6` | Implementation, remote `coderabbit/chess-spatial-hud-integration/b6c41fec`; parent `bb9eb63b328873fb26874766025bdcbd3f978f98`. |
| B | `ecad943bf82c8b388a5301a37bb41d00b040869e` | Main merge, first parent the same `bb9eb63`, second parent A. Verification reports clean intake at B. |
| C | `5b3d904df9ec50dbb3e8fd8773b20792df235d59` | Parent B; initial verification report. PR #35 included C as second parent of `6f02616e8232706e605ed0570e0e2588cca42350`. |
| D | `43612186944bf4475901b3b80b85197fd8e695a5` | Parent C; remote `coderabbit/phase-2-acceptance-verification/6764de0a`. Reports clean start at C. D is outside the inspected main ancestry. |

Exact pairwise Git differences (insertions/deletions): A→B empty; A→C and B→C **+62/−1**; C→D **+60/−0**; A→D and B→D **+122/−1**. Every nonempty comparison modifies only `docs/architecture/MAX-CHESS-PHASE-2.md`. No test, timeout, fixture, application or schema delta among these four.

**One Git lineage, separate task workspaces.** The [verification task](/code/tasks/6764de0a-143f-450b-b4b3-90d76422937d) reported recovery in message 218 at D, with further documentation edits. The [readiness task](/code/tasks/3421c6b4-bd2e-48da-be3b-bc5d9118ffca) reported a checkout based on C without D or the evidence files (message 103). Those working states are reported, not recoverable from commit trees. Here `coderabbit/phase-two-evidence-reconciliation/4e429a43` started clean at local and remote main `df874e223ddfcd827ac09bc2fc10dbfdf07be22d`, containing C's register verbatim before this insertion. This later main is the documentation host, not the tested build. Task output paths do not establish transfer between workspaces.

### Gate 4 · Account review timeout — BLOCKED, diagnosis unverified

C records a **20 s whole-test timeout** at `tests/playwright/marketplace/max-chess.spec.ts:136`, after reload at 135. The test starting at 108 intercepts review requests at 110. Waiting for the second Save click does not measure backend latency or establish what document was active. D reports only `.last-run.json` at intake, with the original packaged trace and error context missing. Message 218 later claims surviving raw files, 27 archived files and eight verified trace-file checksums. Missing packaging and later raw recovery are compatible; neither the archive contents nor the hashes could be checked here.

**Artifact inventory.** All paths below are historical references under the originating task's `outputs/`. None was available in this checkout, staged inputs, current outputs or local scratch search. No corresponding evidence bundle was found in inspected Git history. Absence here does not establish deletion elsewhere.

| Requested material | Reported result or gap |
|---|---|
| `readiness/intake.zip`, `readiness.sha256` | Archive and manifest reported; no bytes or verified member list here. |
| Original `trace.zip`, error context, raw browser events and network recordings | Original package missing by report; no original event streams, network files, resource mapping or independently verified filenames here. |
| `readiness/timeout-timeline.log`, `readiness/recover.py`, `readiness/traces.sha256` | Derived timeline, extractor and raw checksums unavailable. No extraction or reconstruction performed. |
| `e2e.log`, `account.log` | C: 7 passed, 1 native skip, 1 timeout; isolated `max-chess.spec.ts:108` passed in 6.7 s at configured default. |
| `blockers/chess-suite.log` | D: 20 s repeat, account passed in 5.2 s; 7 passed, 1 native skip, separate PGN read `ENOENT` failure. Its cause remains unknown. |
| `blockers/chess-serial.log`, `blockers/timing.log`, `blockers/timing.py`, serial trace | D: 20 s traced run, 8 passed, 1 native skip; account 5.4 s, mocked save/conflict/load/delete 200/409/200/200. A successful run cannot identify the original failure. |

**Independent assessment of message 218:** shared Preview navigation interference is a hypothesis. Each finding below is **unverified**.

| Claim | What QA must establish from the original run |
|---|---|
| Same page and main frame | Match stable page and main-frame IDs across reload, navigation and failed action. No IDs available for comparison. |
| Portal sign-in replaced Marketplace | Correlate committed document URL and sign-in snapshot with those IDs; a separate guest observation is insufficient. |
| Marketplace module aborted | Match module URL, request ID, frame and cancellation event to that navigation. |
| Navigation prevented Save | Align document replacement, locator wait, document contents and teardown; the timeout alone cannot distinguish absence, disabled state or delayed rendering. |
| No second review request | Inspect complete request and route/mock events from first save through teardown, including intercepted calls. Missing logs cannot prove absence. |

**Required decision:** originating task owner to supply originals, run identifiers, archive, manifests, extractor and rerun evidence. Independent QA must verify hashes and coverage, reproduce the extraction, assess all five links and unchanged assertions/limits, and record acceptance. If originals cannot be supplied, capture a recurrence under the existing criterion with one controller, separate guest checks, distinct output directories, trace, network, actionability and draft evidence. A new run cannot retroactively authenticate the historical events.

### Gate 3 · Customer review Worker — BLOCKED

A reports `npx vitest run apps/worker/test/chess-reviews.test.ts` **2 passed with local fixtures**. A–D contain exactly the same two cases under `customer chess review storage`. There is no separate fixture-only variant in that file. The reported count maps to these cases by source, without a per-case runner log:

1. `requires authentication and isolates, protects, and deletes account records` — synthetic accounts and sessions, authentication, origin, isolation, revision conflicts, update and deletion. With a saved row, it calls `DB.exec` on `0041_chess_reviews.down.sql` and expects `_rollback_guard` to reject with `CHECK` before table removal. This is not a successful rollback.
2. `rejects invalid snapshots and unbounded bodies` — expects 400 for invalid and oversized payloads.

At A–D `vitest.config.ts` disables remote bindings and uses `wrangler.toml`; the suite uses Cloudflare test `env.DB` (`bindings.DB`, local D1), not `OTHER_DB` or the Playwright mock. Later main explicitly lists both Miniflare databases (introduced by `f33a809`); that line was absent at A–D. No historical database instance or ledger is attested.

An unchanged full pass requires `beforeAll` to invoke `applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS)` and case 1 to exercise the guard. Invocation does not tell which migrations, if any, were newly applied. **Historical execution, actual database state, applied migrations and guard outcome cannot be independently confirmed.** C and D withheld the suite; neither supplies a new pass. The three spatial protocol passes and mocked browser results are separate.

**Required decision:** DB/CI owner to provide a disposable isolated binding, attest all 52 Worker migration names through 0052 in `d1_migrations` and the 0006 account/session and 0041 review schema, and explicitly authorize both migration setup and the rollback-guard procedure. Even provisioned setup can issue SQL. Independent QA must review binding identity, ledger, setup output, both unchanged test results and expected guard rejection.

### Gates 1 and 2 · Existing blockers retained

- **1 — BLOCKED.** Reported Chromium 158 returned null contexts, `disabled_off`, no GPU identity and a native skip. Fallback and retry do not verify native rendering. Infrastructure must provide authorized hardware WebGL2. Independent visual/runtime review requires the existing native case to execute and pass, GPU/renderer identity, native captures, geometry, materials, lighting, shadows, framing, camera controls, picking, moves and replay isolation, performance, reuse, context loss, fallback and successful native recovery.
- **2 — BLOCKED.** Reported local build `index-DR-do-_3.js` showed sign-in; deployed `index-CmBfqDQX.js` showed guest workspace navigation without a board. Neither shell proves authorization or denial. Release owner must attest revision, build, release history, host/route and bundle mapping, auth configuration, intended guest behavior and server enforcement. Identity owner must sanction two distinct staff actors and a fresh guest. Independent verification must cover access, guest denial, roles, renewal, expiry, revocation, actor changes, spatial presence authentication, cross-origin popup sharing, disconnect and cleanup on that deployment.

## Historical reports · preserved as recorded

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

<!-- coderabbit-ai-generated:v1 -->

# Phase 2 gates · 15 December 2026

**BLOCKED — 0 of 4 closed.** The governing register is `docs/architecture/MAX-CHESS-PHASE-2.md`, acceptance baseline `ecad943`. PR #59 and the follow-up tests are product evidence only. No recorded independent QA or acceptance-owner disposition was located.

## 1 · Native WebGL2 — BLOCKED

`ChessScene.tsx` creates a Three renderer, uses ray picking, animated movement, capture shrink, camera and resize controls, reduced motion and a context-loss handler. The cloud browser returned no WebGL2 context at all three widths. The original guarded native test skipped. HTML board, simulated loss of capability and retry coverage do not attest native recovery. Hardware QA must supply an authorized physical desktop GPU, browser/driver and renderer diagnostics and a separate physical mobile target. Run `node_modules/.bin/playwright test -c playwright.marketplace.config.ts max-chess-spatial.spec.ts -g 'native WebGL2' --workers=1 --trace=on` on authorized hardware and retain the non-skipped result, frames, camera/animation, touch, orientation and restored-context evidence. Prior runner instructions: closure/gate1 package.

## 2 · Production authorization — BLOCKED

Marketplace owns the customer route. `SharePosition` sends only selected position fields; `spatialContract` reconstructs move provenance and legal destinations. `SpatialHUDPage` and `ChessPosition` own inspection and detach. The local dev session and synthetic guest smoke establish neither production role enforcement nor cross-origin deployment identity. The release owner must identify the intended deployed revision, bundle, hostname and route mapping, confirm guest policy, authorize scope and name two sanctioned staff actors plus a fresh guest. Independent QA must record guest denial, roles, renewal, expiry, revocation, switching, presence, approved/rejected origins and cleanup; the owner must explicitly authorize release. No credentials were used. See closure/gate2 for the earlier matrix.

## 3 · Worker/D1 — BLOCKED, new hosted evidence

The PR verify run 49437401815 and merge run 49437726600 each show **two passing Worker integration tests** in `apps/worker/test/chess-reviews.test.ts`, distinct from route mocks. The test uses Cloudflare's Vitest environment, `bindings.DB` and `applyD1Migrations` before both cases. One covers authentication, two-account isolation, revision conflicts, 0041 rollback-guard CHECK rejection while a review exists, retrieval and deletion. The other rejects invalid and oversized input. The jobs report suite success, not ledger contents or a signed DB identity. The separate Marketplace API group passed 22 tests. These are historical CI readings, not locally executed SQL. They do not authenticate the original historical run.

The controlling baseline requires all 52 names through 0052, account/session schema 0006, review schema 0041, `d1_migrations` and `_rollback_guard`. Current `vitest.config.ts` reads the whole directory: 57 files through 0057. Obtain an attested disposable DB, independently reconcile all current entries including the 52 baseline rows, and obtain explicit migration and rollback-guard authorization before running the existing suite. Preserve ledger, binding identity, setup log, both test outcomes and guard evidence. Staging authorization error 7403 is separate from test isolation and requires the Cloudflare owner. No local migration, SQL, rollback or staging retry was performed.

## 4 · Historical review timeout — BLOCKED

Rechecked accessible workspace files, investigation bundle, recovery manifest and controlled replacement material. No original `readiness/intake.zip`, raw original page/network recordings or original trace manifest surfaced. Original page and frame continuity, sign-in navigation, module abort, resulting missing Save and absence of a second request all remain **unverified**. Preserve the historical 20-second timeout, successful isolated/serial retries, separate PGN ENOENT and unsuccessful fresh-profile attempt as distinct events. The shared navigation explanation remains inconclusive.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8323c0e93aea1df56dbdb16090340592608a4316302a23767f69a904d968f9c3 -->

The replacement manifest verified. Re-extracting the preserved December 14 trace into a fresh directory yielded 43 frames and four intercepted requests on one local page: POST save 200, POST stale save 409, GET 200, POST delete 200. The current December 15 account browser test also passed (9.2 s under the existing suite configuration). Test and Playwright limits were not raised. The new 15 s application request deadline concerns network waits, not the historical locator timeout. The evidence owner must supply the originals or independent QA and the acceptance owner must formally accept controlled replacement evidence. Neither action can retrospectively prove the original cause.

## Remediation integration verification

**Still BLOCKED (0/4).** The FEN rerun exercises the browser fallback only. No authorized hardware run, staff/guest verification, attested isolated D1 test or independent Gate 4 disposition occurred. The previous controlled trace remains candidate evidence and does not prove the original timeout cause.

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

# MAX-COGNITIVE-RUNTIME-INTEGRATION-001 · Local test plan

15 December 2026 UTC · [Readiness contract](MAX-COGNITIVE-RUNTIME-INTEGRATION-001.md) · [Results and revisions](MAX-COGNITIVE-RECONCILE-002.md)

Use only existing test fixtures. **Existing** means assertions located in suites covered by the prior 001 ledger, **fresh** means run for 002, **planned** means a proposed additional challenge without a pass claim. No live endpoint, hosted inference, real staff data or activation. Test cases overlap; rows are not test counts.

## Fixtures and evidence

G = `apps/worker/test/gateway.test.ts:114–275`; S = `apps/worker/test/max-core-storage.test.ts:45–95`; C = `max-core/test/{provenance,recovery}.test.ts`; O = `tests/integration/project-orchestration.spec.ts`; X = `tests/integration/project-icv-gateway.spec.ts`; U = `apps/pages/src/api/__tests__/runtime-readiness.test.ts`; H = `tests/playwright/bemax-hud.spec.ts:86,111`.

Use G's local D1 Governor session, project, workflow, active analysis ICV and real in-process kernel. Use S's two sum events and fresh storage objects under one isolated namespace. Keep the digest outside the store; initialize/execute must fail the test if called. Use O/X synthetic executor counters and H route interception. Reset fixtures between cases. Capture revision, synthetic scope, event order, expected/actual state, authorization outcome, HTTP classification, accepted results and dispatch counts. Do not log tokens or event payloads.

| ID | Fixture and action | Required observation | Evidence |
|---|---|---|---|
| 01 | G: attach matching host and read selected ICV and history | Only selected unit and visible events; start denied | Existing |
| 02 | G/H: omit host, then return malformed state, then valid data | Unconfigured service distinct from unknown 503; malformed data hidden; retry can recover without implying execution | Existing + fresh H |
| 03 | G: vary actor, issuing session, project and ICV one at a time | No cross-scope reads, scoped refusal 404; no work starts | Existing |
| 04 | G/O/X: suspend before read, before claim and in flight; withdraw capability after claim | Read denied, invalid assignment not executed, stale output not adopted | Existing |
| 05 | G: revoke between comparisons; set expiry to past before restore in separate fixture | Revocation blocks subsequent comparison/access. Expired session must deny before store access | Existing revocation; planned expiry with storage spy |
| 06 | O: interrupt provider with ambiguous 503 and reclaim expired lease | Escalate unknown outcome; old claimant cannot commit; no blind redispatch | Existing |
| 07 | S/C: close local storage instance and recover with known receipt and factories | Same journal, kernel not running, ICV STOPPED, no initialize or execute | Existing |
| 08 | S: independently sum ordered inputs and compare recorded result; deliberately offset comparator | Match restores; mismatch fails. Also compare independently computed terminal state to a stateful restored fixture | Existing event comparison; planned terminal comparison |
| 09 | S: alter persisted bytes under retained address | Reject before restoration; never approve a new hash from altered content | Existing |
| 10 | S/G: change project, insert foreign event and dependent reference | Wrong key rejected, mixed save rejected, no hidden predecessor leaked | Existing |
| 11 | S/C: omit dependency, break predecessor, delay first comparator rejection | No valid checkpoint or successful replay; later events not visited after failure | Existing |
| 12 | O/X: concurrent starts, claims and repeat operation | One execution; stored result replayed without second provider call | Existing |
| 13 | G/S: recover stopped with read-only service; repeat twice from fresh instances | No dispatch, unchanged journal, lifecycle calls denied. Compare operation ledger before and after repeated restores | Existing stopped reads; planned cross-restore ledger assertion |
| 14 | U/H: display failure, invalid status, corrected status and pending approvals | No false live, replay, durability, learning or independent acceptance claim; queue failure distinct from empty | Existing validators + fresh H |
| 15 | G/S: revoke during factory construction and substitute a mismatched ICV factory | No usable read returned; identity mismatch fails; no dispatch | Existing mismatch; planned factory-time revocation |

## Reproduction selections

From the repository root with the locked dependencies. First two lines are focused rerun instructions, not new suite totals. The third is the actual 002 selection with the registered local Pages server and shared Preview browser. Playwright supplies local Worker setup from `playwright.config.ts`; the fixture connects through `tests/playwright/fixtures.ts`.

```sh
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/gateway.test.ts apps/worker/test/max-core-storage.test.ts tests/integration/project-orchestration.spec.ts tests/integration/project-icv-gateway.spec.ts apps/pages/src/api/__tests__/runtime-readiness.test.ts
npm run test -w max-core
PLAYWRIGHT_SHARED_CDP="$(coderabbit-agent-browser get cdp-url)" npm run test:e2e -- tests/playwright/bemax-hud.spec.ts -g 'separates unconfigured|keeps Governor queue'
```

Fail the local readiness review on unexpected exposure, dispatch, duplicate result, unverifiable restoration or misleading status. Keep planned assertions open until executed. Even a complete local pass cannot authorize host connection or replace an independent operational witness.

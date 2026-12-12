<!-- coderabbit-ai-generated:v1 -->

# WP003 · Local verification and release gates

**Baseline:** `3da74d7bcc8151843d8121768300cd891030ade0` (merged WP001/WP002 on main). Tests use the repository's Vitest/Miniflare configuration, disposable D1 migrations and deterministic test credentials/providers. The factory alarm runs only on a local test Durable Object. No deployed timer, cloud D1, hosted executor, hosted inference or customer transaction was exercised.

## Scenario-to-evidence register

Abbreviations: **S** = `tests/integration/staff-auth.spec.ts`; **R** = `tests/integration/research-runtime.spec.ts`; **J** = `tests/integration/research-startup.spec.ts`; **P** = `tests/integration/project-orchestration.spec.ts`; **F** = `tests/integration/factory-recovery.spec.ts`; **C** = `tests/unit/capability-resolver.spec.ts`; **B** = `apps/worker/test/workers-ai-chat.test.ts`. Each row identifies the boundary that was actually exercised.

| # | Scenario | Deterministic observation |
|---:|---|---|
| 1 | Valid session | S: issued JWT gets 200 on protected session endpoint. |
| 2 | Revoked session | S: the old bearer is rejected on protected requests. R: revoked authority cannot persist a successful provider reply. |
| 3 | Expiry | S: expired signed token fails; expired refresh token cannot renew. |
| 4 | Logout | S: the revoke request used by Portal logout invalidates that session. This is an HTTP test, not a browser sign-out rehearsal. |
| 5 | Governor revocation | S: individual and all-owned-session revocations are idempotent; scoped revocation leaves the other session active. |
| 6 | Concurrency | S: parallel protected reads after the revoke commits all return 401. B/R: revoke while provider is responding; input or call accounting may remain, but no late assistant/research result is accepted. |
| 7 | Inactive ICV | C rejects inactive/suspended/archived registrations; J/P deny inactive work; P rejects a result after the ICV is suspended mid-call. |
| 8 | Unregistered ICV | C supplies an empty registry: resolution fails before any executor is selected. This is resolver coverage, not a deployed ICV test. |
| 9 | Unauthorized capability | C rejects unknown capability and wrong registration role; R denies non-Governor execution; P denies start without Governor authority. |
| 10 | Expired execution lease | R: only the current unexpired owner can heartbeat; expiry and old-owner writes are checked. |
| 11 | Stale worker | P: stale result after new claim is discarded; the second owner's result survives. |
| 12 | Interruption | R: abandoned execution recovered locally from persisted state; J: resume after previously completed resolution. |
| 13 | Recovery authority | J: revoked session before resolution produces AUTH_004 and no resolution. R: due retries and parallel recovery reread original issuer. |
| 14 | Revoked execution | R: both in-flight and pending-retry cases end failed, without a second provider invocation or result. F: revoked factory grant cannot commit evidence or redispatch. |
| 15 | Duplicate delivery | R: concurrent recovery and duplicate result submissions do not create duplicate results. F: verified operation replay reuses saved evidence and exhausted activation cannot restart the actor. |
| 16 | Exhaustion | R: five persistence failures produce failure and alert. J/P: claim exhaustion is terminal. F: exhausted stage preserves journal and stops scheduling. |
| 17 | Governor cancellation | P: cancellation during execution prevents a late result; cancelled child workflow is not overwritten. |
| 18 | Partial persistence | J: interrupted resolution resumes without repeating the durable stage; failed startup creation rolls back its workflow. F: exhaustion retains an unprojected journal for intervention. No claim that an external adapter can reverse unknown side effects. |
| 19 | Failure visibility | R: Governor detail API exposes the persisted AUTH_004 reason and failure event. F: blocked run and Governor message read back from D1. Browser shell/error state was checked separately. |
| 20 | Audit sequence | R: joins the actual session in the grant to the revocation record; confirms the lease fingerprint and failure event; replays the three facts with MAX-CORE. The result is a local lineage check, not a signed attestation. |
| + | Ownership | S: second Governor cannot see or revoke first owner's session; fresh same-owner login sees the revoked row. P: other Governor cannot list or read the project's execution. R: other Governor cannot read the research workflow detail. B: another owner's message is excluded from the prompt. |

## Commands and outcomes

Run from the repository root. No dependency or migration file changed.

| Command | Result and interpretation |
|---|---|
| `npx --no-install vitest run --maxWorkers=3` | 502 tests across 90 files passed in the full local suite. Includes Worker, ICV, migration, RBAC and API contract fixtures. Excludes standalone browser suites by repository configuration. |
| `npx --no-install vitest run tests/integration/research-runtime.spec.ts tests/integration/research-startup.spec.ts tests/integration/project-orchestration.spec.ts tests/integration/factory-recovery.spec.ts tests/integration/staff-auth.spec.ts --maxWorkers=2` | 76 passed across five files after the lease-time and provenance changes. Counts overlap the full suite. |
| `npx --no-install vitest run tests/integration/factory-recovery.spec.ts tests/integration/project-factory-handoff.spec.ts --maxWorkers=1` | 5 passed; includes stored factory success replay and discarded late receipt. |
| `npx --no-install vitest run tests/integration/research-runtime.spec.ts tests/integration/research-startup.spec.ts --maxWorkers=2` | 42 passed after adding the configured-issuer check to scheduled recovery. |
| `npm run typecheck`; `npm run typecheck -w @portal/worker` | Workspace typechecks passed; affected Worker typecheck repeated after final edits. |
| `npm run build -w @portal/pages` | Portal typecheck and production frontend build passed. Vite reported a bundle-size warning. |
| `npx --no-install wrangler deploy --dry-run --config wrangler.toml` | Worker bundle passed; no upload. |
| `npm run openapi:runtime` | Runtime OpenAPI artifact bundled and validated. Contract source and migration SQL unchanged. Earlier WP001 `npm run openapi:lint` and `npm run openapi:test-rules` results reused on unchanged inputs (15 lint warnings, no errors). |
| MAX-CORE package | Core implementation, tests and lockfile unchanged. WP001's 66 core test passes reused; WP003 additionally exercises the recorder in R. |
| `coderabbit-agent-browser open http://localhost:5173/governor/security`; `coderabbit-agent-browser snapshot` | Shared Chromium rendered the local Security command center and My staff sessions section, including its unavailable-data state. The API success/revocation assertions above run through the Worker, not through an authenticated browser. |

**Development checks that initially failed:** adding the grant to an opaque demonstration changed its event sequence; limiting issuance to session-backed research preserved the existing fixture. The research migration rollback test also required its already-established first-test position before data creation; new scenarios were moved to the end. An initial build command used the nonexistent workspace `@max/pages`; `@portal/pages` is the configured name.

**Release limits and decisions.** Source implemented, integrated into the local Worker/Portal, and locally exercised at the boundaries above. Hosted and production verification: **not performed**. A stopped execution can leave a queued assignment stranded; the retry-phase assertion records this explicitly. See the [recovery model](MAX-EXECUTION-RECOVERY-MODEL.md) for the exact trigger conflict and proposed approval. Provider-side deduplication, crash recovery on deployed storage, and every historical unbound product require separate evidence. Keep schedules paused. No staging rehearsal or next customer release package is authorized by a passing local test.

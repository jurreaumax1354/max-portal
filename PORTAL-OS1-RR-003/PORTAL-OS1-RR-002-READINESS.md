<!-- coderabbit-ai-generated:v1 -->

# PORTAL-OS1-RR-002 — Operational integration readiness

**Recommendation: NOT READY for a trial that includes writes or host/provider execution.** RR-001 is a sound, reconstructable UI candidate for a separately authorized read-only rehearsal with synthetic records. Legacy decision provenance, coverage of consequential write paths, and the trusted host evidence chain are still open.

## A. Candidate integrity

Source task: `c6b60741-7656-4d69-bd45-7e216188371f`. Repository: `jurreaumax1354/max-portal`.

| Item | Exact value |
| --- | --- |
| RR-001 base | `ebaa0804175500ae469d98808a70b91e2c0dad38` |
| Candidate | `1970db6a1f998efeacb840b665ec42d8a24921af` |
| Candidate tree | `3b30febead4cd443e9b1175280ff4f0c7328fddf` |
| Patch SHA-256 | `f998dc9ff760c279df38eabf14338b22c3914ed199e81d5b18ffd7f8a177ef32` |
| Fetched published tip | `a2d8773cfdbab80fa1320a1b368d7e85eac1b23d`; acknowledged `2f5dc0e94c03a52b0eee2c6a654eed62cd6e7e8b` is an ancestor |
| Assigned branch | Already contains the fetched tip; restored local checkout at `065e65211bcbbf7d65339e561ee58749fb71dd96` without advancing its ref |
| Recovery | `recovery/c6b60741-rr001` preserves exact RR-001; tests use a detached worktree at that tip |

The supplied patch matched the binary/full-index commit diff byte-for-byte and reproduced the expected tree via `git read-tree`, `git apply --cached --whitespace=error`, and `git write-tree` on a temporary index. The supplied file inventory matched Git. No undisclosed source change was identified. The unrelated runtime 008 and RR-001 tips are siblings; combining them would create an unrequested candidate and invalidate exact-tree evidence.

The classified changed-file inventory is appended below. The [supplied RR-001 patch](./PORTAL-OS1-RR-001.patch) and [its verification ledger](./PORTAL-OS1-RR-001-VERIFICATION.md) are the handoff for an authorized publisher to verify from the exact base on a separate branch.

## B. BEEMAX continuity

| Check | Evidence and boundary |
| --- | --- |
| History and recovery | Fresh Chromium `bemax-history.spec.ts`: restores saved messages and citations; transient 503 reuses the same turn key and produces one displayed turn; conversation switch and reload recover the correct saved turn, unsent message and tool draft. The provider response and durable history API are mocked in Chromium. Root conversation/turn tests separately exercise local Worker storage. |
| Navigation | Fresh synthetic Chromium moved the mounted draft through MAX-SIM and MAX-GAMES, with no write before the separate approval scenario. Reused RR-001 `portal-shell.spec.ts` covers same conversation ID across views, MAX-MEDIA scope, selected project and opt-in label only. |
| Session interruption | Fresh synthetic 401 removes the companion and shows staff sign-in. `api/client.ts` only automatically retries read or keyed operations after refresh; chat retry key is an in-memory ref, so retry continuity after a full reload following an uncertain turn is **unverified**. Ordinary conversation creation is deliberately not automatically retried. |
| Knowledge, proposal, completion | `BemaxHud.tsx` routes evidence questions separately and displays citations/exclusions; `BemaxCommandOperations.tsx` uses preview and separate confirmation/receipt, and project confirmation queues work without starting it. Covered by `bemax-commands.test.ts`, `bemax-evidence.test.ts`, and the unchanged RR-001 browser evidence. Confidence and saved history do not demonstrate learning or background awareness. |

## C. ICV identity, assignment and execution

| Layer | Authority and negative check |
| --- | --- |
| Declared identity/capability | `routes/ecosystem-routing.ts` projects the registry; `ICVStatusPanel.tsx` exposes ID and declared permissions without inferring execution. RR-001 named ICV browser case covers missing declaration details. |
| Administrative lifecycle | `routes/icv-registry.ts` enforces Governor rights and status transitions and rejects invalid supervision/metadata. `icv-foundation.test.ts` covers lifecycle, validation and authorization. A declared record never activates a runtime. |
| Project assignment and consent | `routes/projects.ts` checks Governor and owner; steps carry independent ICV IDs/capabilities; review, start and retry are separate. `gateway.test.ts`, project-related root specs and the earlier project Chromium cases cover foreign scope, explicit start and blocked executors. |
| Eligibility and recovery | `gateway.ts` and `host-checkpoint.ts` recheck session and capability; fixtures cover revoked/expired access, changed capability, missing provenance/storage, inconsistent reconstructed state and repeat stopped recovery without redispatch. `runtime-readiness.test.ts` covers conflicting or stale evidence and witnesses. |
| Recorded outcomes | D1/project fixtures verify evidence and recovery within scope. Registry status, an assignment or a health result does not establish runtime execution. No externally witnessed lifecycle or executor was exercised. |

## D. Governor decisions

`Approvals.tsx` is the sole product-approval decision UI, including the legacy alias, with Governor overview linking to it. Project reviews, BEEMAX command confirmation and Institute decisions remain separate aggregates. RR-001's exact-tree role probe verified unauthenticated access and Operator UI restrictions; fresh Worker tests cover denial and fresh Chromium injected a 409 to verify that one request led to queue refresh and removal of the stale control.

The product decision endpoint branches in `apps/worker/src/routes/api.ts`. Factory-linked records go through `factory.ts` and `factory-authority.ts` (actor, session/expiry, authority checks, persisted evidence and separate execution). Legacy records use an atomic pending-only update; they persist status, timestamp and optional override note. The legacy path has no actor/session binding on the decision record and no pending-row age cutoff. The fresh in-memory Worker probe confirmed that old pending rows could be approved or rejected by two fixture Governors; subsequent conflicting submission returned 409 and neither successful decision added an event to the security or authorization audit tables. The product stayed at Ready. The evidence does not establish a policy-required maximum age; define one explicitly before exposing consequential legacy decisions in a trial. `/api/decisions` reports a decision rather than an execution receipt.

## E. Specialist write-path inventory

`FE` paths are relative to `apps/pages/src`; `BE` paths are relative to `apps/worker/src` unless qualified. Rows group actions with a shared boundary; coverage is local and does not certify all error, retry, and audit permutations. The [direct call-site index](./PORTAL-OS1-RR-002-WRITE-SOURCE-INDEX.tsv) includes line numbers, helper definitions and disconnected modules. Static import tracing covers 152 source modules from `main.tsx`; reachability of a module alone does not prove that a particular helper is invoked.

| Workspace/action and FE handler | Endpoint, authority and validation/persistence | Failure, replay and coverage |
| --- | --- | --- |
| Staff login, refresh and sign-out (`GovernorLayout`, `api/client.ts`); session revoke (`SecurityOperations`) | `/api/auth/{login,refresh,revoke}`, `routes/staff-auth.ts`: issued staff session/refresh hashes in D1, scope and expiry, security audit. | Refresh/revoke keyed, invalid or revoked requests fail; fresh built-in Worker checks and synthetic 401. |
| BEEMAX create/switch conversation, chat and evidence (`BemaxHud`, `api/bemax.ts`) | `/api/bemax/conversations`, `/api/bemax/chat`; staff actor scope, turn and evidence validation, D1 history and receipts. Switch reads; typed drafts are tab-only. | Chat replays keyed turns; creation is not auto-retried; evidence prompts use a distinct path in the chat handler. History/turn/evidence coverage above; interrupted reload limitation. |
| BEEMAX command preview/confirm (`BemaxCommandOperations`, `BemaxHud`, `api/bemax-commands.ts`) | `/api/bemax/commands/{preview,execute}`; Governor, proposal scope/lifetime and confirmation, stored operation result/audit. | Local command tests cover unauthorized request, confirmation and replay; no external action. |
| Legacy scouting preview and create draft (`WorkflowRoutePreview`, `api/workflows.ts`) | `/api/router` classifies a staff request with no dispatch, then Governor draft creation `/api/workflows/create`; persisted workflow event. | Explicit separate create; no retry guarantee on unkeyed create. RR-001 fixture verified preview before create; Worker workflow history tests. |
| Research task create/start/complete, ICV register/activate (`BemaxHud`, `ResearchRuntimePanel`, `api/workflows.ts`) | `POST /api/workflows`, `/api/runtime/workflows/:id/{start,complete}`, `/api/registry/icvs[/research-icv/activate]`; scoped workflow permissions, Governor lifecycle controls, history and assignment/evidence records. | Keyed runtime operations and registration re-read after failure; local research workflow and ICV suites. Standalone resolve/assign/accept/execute wrappers have no current Portal control; Worker capability is separate. |
| Historical workflow queue, requeue, cancel, archive (`HistoricalWorkflowDetailView`) | `/api/workflows/{queue,requeue,cancel,archive}/:id`; role, existing state and reason checks, D1 history. | Invalid transitions rejected, local workflow tests; no proof of hosted effects. |
| Project create (Games, Media, investigation, general), start, cancel, retry (`ProjectPanel`, `BemaxHud`, `BemaxProjectTracker`, `api/projects.ts`) | `POST /api/projects` and `/:id/{start,cancel}`, `/:id/steps/:step/retry`; Governor, owner, key, graph/eligibility checks, transition and operation records. | Tests exercise withheld dispatch, failed/uncertain execution and recovery. Uncertain operations need reconciliation; no live retries. |
| Project/step review and factory handoff (same controls) | `/:id/review`, `/:id/steps/:step/review`, `/:id/factory-handoff`; review reason, scope/state gates, linked event and idempotent handoff. | Local project/factory suites and previously verified browser fixture; downstream build/publish not established. |
| Product approve, reject, override (`Approvals`, `api/approvals.ts`) | `/api/approvals/:id/{approve,reject,override}`; Governor; override reason validation; factory decision evidence or legacy status/time. | Duplicate legacy response 409; stale UI refetch verified. Legacy audit/age gap above. |
| Alert lifecycle (`SecurityOperations`) | `/api/security/alerts/:id/:operation`; Governor security policy, transition and reason checks; D1/signed actor audit read model. | Local workflow-history alert and denial tests; UI reload/error handling; no outbound escalation exercised. |
| Division creation (`Settings`, `api/operations.ts`) | `POST /api/divisions`; Governor, 2–80 chars, unique name persisted; no specific actor-attributed event observed in this handler. | Conflict 409; no fresh UI mutation; verify audit expectation and retry before enabling. Factory intake/run endpoints exist but are not invoked directly by this Settings control. |
| Institute register/revise and review/vote/approve/reject/override/replay/execute (`Institute`); simulation registration (`SimulationRegistration`) | `/api/uss/records[/:id[/action]]`; staff scopes by action; schema/version and evidence checks; D1 revisions/events, simulation content via MAX-CORE. | `substrate.test.ts` local coverage; rejected inputs and pending/failed states; not every UI branch or downstream execution tested. |
| Institute request recovery/review/decision/execute (`SubstrateRecovery`) | `/api/uss/records/:id/recover?version=...`, `/api/uss/recoveries/:id/{review,approve,reject,override,execute}`; authority, prior revision and reason, persisted recovery/replay. | Local substrate suite and previous draft fixture; no external recovery. |
| Institute probe provider (`Institute`) | `POST /api/uss/providers/:id/health`; Governor authorization via substrate router; configured gateway may be called and health observations persisted. | No live probe; local/provider fixture evidence only. Portal BEEMAX refresh is a status GET and cannot certify execution. |
| Staff owner upload (`OwnerUpload`) and approve/reject/withdraw submissions (`SellerReview`) | `/api/marketplace/owner-submissions`, `/api/marketplace/{owner-,}submissions/:id/:action`; staff Governor, rights/file/name checks, separate submission/file state and review attribution. | Keyed upload; errors surfaced, withdrawal can remove file; tests/fixtures support local boundaries and draft retention. Hosted storage/writes remain untested. |
| MAX-GAMES create/update Proof World and guide (`ProofWorldPanel`) | `/api/proof-worlds`, `PATCH /:id`, `POST /:id/agent` under same prefix; Governor/actor scope, validation and version checks; D1 snapshot. | Keyed creation; stale version conflict; local proof-world and prior browser tests; guide output is not provider inference evidence. |
| MAX-SPORTS create game from BEEMAX and register result observation (`SportsGameForm`, `SportsObservations`) | `/api/sports/games`, `/api/sports/observations`; staff write guards; game input or source/scores validation and persisted scoped records. | Keyed observations; game form has no client idempotency key; local observation tests, previous browser create/reload. |
| MAX-SPORTS prediction, simulation and saved research state (`PredictionStudio`, `SimulationStudio`, `Research`) | `/api/sports/{predict,simulate,research/save}`; sports write/policy or constrained research access, bounded run/seed/game/state inputs and recorded report/run/view state. | Local Sports test families; full direct UI retry and audit permutations not verified. Local assumption sliders are not persistent writes. |
| Spatial HUD position/state stream (`SpatialWSManager`) | `/api/space/ws` upgrade and actor auth message; position shared with room runtime. | Socket error/reconnect and fallback are handled; no independent host, reconnect or durability certification. Unmounted `useInstantSpace` and QAL client are not active writes. |
| Archived Sports studio controls (`TwinStudio`, broadcast Monitor/Notebook/Room) | Source contains `/session`, investigation, and room submits. Not reachable from active router graph. Existing server endpoints and public Sports proxies have separate tests. | Excluded from active staff write certification until a route mounts them. |

The Spatial HUD also requests `GET /api/stream/token` through `stream/PortalVideoPanel.tsx`. This staff-only route can ask the configured Stream service for a token and records access. Treat it as an externally effectful integration in the rehearsal allowlist even though the request is a GET. There was no live token minting.

## F. Provider and host readiness

| Integration and source | Status | Requirements / evidence |
| --- | --- | --- |
| Local reasoning/simulation and deterministic replay (MAX-CORE, `providers/local.ts`, MAX-SIM) | 1. Implemented and locally verified | Local execution and replay test fixtures. No claim about genuine learning or independent operation. |
| Workers AI reasoning/embedding; owned BEEMAX model, configured intelligence gateway; OpenAI, Anthropic and MAX-LLM router adapters | 2. Implemented but externally unverified; 5 where bindings are absent | `providers.ts`, `bemax/providers/`, `bemax/embeddings/`, model gateway: provider/model policy, budget, trusted binding/credentials and lineage. Workers AI tests mock the API; adapter source/config does not demonstrate that every adapter is selected by the ordinary Portal Worker. |
| EXA web search and browser domain reader | 2; 5 for missing credentials/allowance | `wrangler.exa-search.toml`, `wrangler.beemax-web.toml`: explicit web action, trusted binding, reader, quota and authorization. Local gateway tests; no live search/read. |
| Research source and project ICV executor | 2/5 | Dedicated Worker entry points and authorization in `routes/research-runtime.ts`, `project-icv-gateway.ts`; source research flags disabled in checked-in config; execution needs approved scoped service, project assignment and independently verified receipts. |
| Sports data adapters (NBA/NHL/MLB/NFL), streaming, Marketplace seller storage/downloads and identity/payment services | 2/5 | `services/sports-data/providers` and Marketplace/customer Wrangler configs; payload and separation fixtures only. Need approved environment, service identities, datasource/entitlement evidence, and test tenants. |
| Host kernel, provenance recorder and durable checkpoints | 3. Partial operational composition; 5 for trial | `gateway.ts` supports optional host composition. `services/api-gateway/src/services/{kernel,provenance,host-checkpoint}.ts` and local fixtures verify stopped replay. Ordinary Worker composition does not establish external bindings. Need named principals, independent storage custody, issuer, revocation and witnessed cold restart. |
| Trusted operational readiness issuer and independent MAX-VIRTUAL / MAX-REALITY hosts | 4. Missing from ordinary operational composition | `runtime-readiness.ts` qualifies a current run with scope, expiry, matching replay and independent receipts. It does not issue them. RR-001 keeps conceptual/verified-representation boundaries visible; it does not add executors or admit a simulation as real evidence. |

## G. Architecture and security

Scope check: the RR-001 diff contains presentation, docs and tests only. The MAX-CORE shared foundation, Worker authorization, API contracts, database schemas, Marketplace customer shell and distinct project records are unchanged. Frontend role checks reflect governance; authoritative checks remain in the Worker. Root evidence and the exact-tree RR-001 role probe cover Governor/Operator denial, project/ICV scope, staff/customer isolation, stale/revoked evidence and separate approval/execution. This is not an exhaustive role × endpoint × state matrix. No invented credential or trusted host evidence was supplied.

## Prioritized blockers and next gate

| Priority | Blocker | Exit evidence |
| --- | --- | --- |
| High | Legacy product decision actor/session attribution absent; age handling unspecified | Agree atomic actor-attributed decision records and expiry policy, or exclude this branch from the approved trial. Verify stale/unauthorized/duplicate behavior and separately reconcile execution receipts. |
| High | Trusted host issuer and independently witnessed recovery unavailable | Name owners and independent witness; approve scoped nonproduction host, evidence custody and one explicitly authorized recovery trial. |
| High | Per-action specialist permissions and retries incomplete | Cover configured Governor/Operator/Read Only/customer denial and accepted paths, expired session, stale versions, failed writes, uncertain retry, and durable audit checks for the proposed trial allowlist. |
| Medium | Recovery after a full reload during uncertain BEEMAX turn remains unverified | Exercise interrupted response after commit and reload; prove no duplicate effect or give a clear reconciliation action. |
| Medium | Division creation and selected historical Sports actions have narrower observed audit/retry guarantees | Document intended guarantees; verify denied writes, no hidden effects, replay/retry and attribution before inclusion. |

No product correction was made. Restrict any proposed rehearsal to named synthetic read-only scenarios until the write and host gates above are resolved separately.

## Verification ledger

| Command or evidence | Observed result |
| --- | --- |
| `node_modules/.bin/vitest run --maxWorkers=2` | Fresh 996 passed / 128 files; exit 0. Root Worker, contract, ICV, workflow, Marketplace and readiness tests. Checked-in Miniflare fixtures construct isolated in-memory databases from schema fixtures. Generic AI-binding declaration warnings appeared; the test config sets `remoteBindings: false`. |
| `node_modules/.bin/vitest run apps/worker/test/rr002-approval.audit.test.ts --maxWorkers=1` | Fresh 1 pass; temporary probe using the actual Worker and fixture SQL, removed after run. Confirms both transitions and characterises the audit gap; the pass is not a readiness endorsement. |
| `npm run openapi:test-rules` | Fresh pass, negative RBAC policy checks. |
| `PLAYWRIGHT_SHARED_CDP="$(coderabbit-agent-browser get cdp-url)" node_modules/.bin/playwright test -c .wrangler/rr002-playwright.config.ts tests/playwright/bemax-history.spec.ts --output /tmp/rr002-history` | Fresh 1 pass using Vite plus synthetic responses, no Worker started. |
| `PLAYWRIGHT_SHARED_CDP="$(coderabbit-agent-browser get cdp-url)" node .wrangler/rr002-browser.mjs` | Fresh scripted checks passed for navigation, stale approval response and staff-session interruption. All API traffic intercepted and external origins blocked by this harness. |
| [RR-001 verification ledger](./PORTAL-OS1-RR-001-VERIFICATION.md) | Reused on identical committed candidate: 101 core tests, 78 Portal browser cases, 44 phone-width checks, five typechecks, application builds and the built Operator probe. Earlier browser harness failures and reruns remain recorded there. |
| External providers, hosted cold restart, real permission provisioning and Marketplace browser project | Not executed; no production access, persistent database migrations, activation, publication or deployment. |

Tools: Ubuntu 26.04.1, Node 24.21.0, npm 11.19.0. Commands ran in the isolated RR-001 worktree. Candidate and restored assigned worktree were clean at conclusion. Patch preparation did not change any publish target.

## RR-001 classified changed-file inventory

| Git status | Path | Class |
| --- | --- | --- |
| M | `apps/pages/src/api/__tests__/workspace-context.test.ts` | Test coverage |
| M | `apps/pages/src/components/Header.tsx` | Shell / navigation / accessibility |
| M | `apps/pages/src/components/Sidebar.tsx` | Shell / navigation / accessibility |
| R064 | `apps/pages/src/pages/mission-control/components/CommandBar.tsx` → `apps/pages/src/components/bemax/WorkflowRoutePreview.tsx` | Scoped workflow consolidation |
| M | `apps/pages/src/layouts/MainLayout.tsx` | Shell / navigation / accessibility |
| M | `apps/pages/src/main.tsx` | Shell / navigation / accessibility |
| M | `apps/pages/src/pages/Approvals.tsx` | Specialist workflow and evidence presentation |
| M | `apps/pages/src/pages/Architect.tsx` | Specialist workflow and evidence presentation |
| D | `apps/pages/src/pages/BEEMAXHome.tsx` | Component retirement |
| M | `apps/pages/src/pages/BemaxConsole.tsx` | Specialist workflow and evidence presentation |
| D | `apps/pages/src/pages/BemaxHome.tsx` | Component retirement |
| M | `apps/pages/src/pages/Governance.tsx` | Specialist workflow and evidence presentation |
| M | `apps/pages/src/pages/GovernorHome.tsx` | Specialist workflow and evidence presentation |
| M | `apps/pages/src/pages/SpatialHUDPage.tsx` | Shell / navigation / accessibility |
| M | `apps/pages/src/pages/UniverseMax.tsx` | Specialist workflow and evidence presentation |
| M | `apps/pages/src/pages/mission-control/MissionControlPage.tsx` | Specialist workflow and evidence presentation |
| M | `apps/pages/src/pages/mission-control/components/ICVStatusPanel.tsx` | Specialist workflow and evidence presentation |
| M | `apps/pages/src/pages/mission-control/mission-control.css` | Specialist workflow and evidence presentation |
| M | `apps/pages/src/pages/mission-control/types.ts` | Specialist workflow and evidence presentation |
| M | `apps/pages/src/routes/workspaces.ts` | Shell / navigation / accessibility |
| M | `apps/pages/src/styles/portal-shell.css` | Shell / navigation / accessibility |
| A | `docs/architecture/design/PORTAL-OS1-RR-001-ROUTES.md` | Architecture / route evidence |
| A | `docs/architecture/design/PORTAL-OS1-RR-001.md` | Architecture / route evidence |
| M | `tests/playwright/max-games-navigation.spec.ts` | Test coverage |
| M | `tests/playwright/mission-sports-navigation.spec.ts` | Test coverage |
| A | `tests/playwright/portal-workspaces.spec.ts` | Test coverage |

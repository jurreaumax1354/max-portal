<!-- coderabbit-ai-generated:v1 -->

# PORTAL-OS1-RR-003 | Local qualification

**NO-GO for operational writes or provider/host integration. Conditional GO for a separately approved synthetic viewing rehearsal only.** This is a test enclosure, not a production filter or deployment configuration. A real Worker must never be substituted for it.

## Scope and decision

Source task c6b60741-7656-4d69-bd45-7e216188371f, jurreaumax1354/max-portal. Separate local/portal-os1-rr-003 on RR-001 1970db6a1f998efeacb840b665ec42d8a24921af (tree 3b30febead4cd443e9b1175280ff4f0c7328fddf). RR-002 verified this tree and documented missing legacy attribution. No integration of the independent runtime-008 branch. No live data, migrations against existing databases, hosting, external actions or publication.

## A / B / E — Product decision map, attribution and evidence

Authority: docs/PORTAL_OS1_ARCHITECTURE_AUTHORITY.md, Governance and automation. Preserve immutable history, separate compensation and explicit override reasons. Paths below are relative to apps/worker/src unless specified.

| Entry / starting condition | Check and transition | Evidence or effect |
|---|---|---|
| Existing pending rows (d1/migrations/0002, 0003, 0005); factory creates and links requests | GET /api/approvals reads pending; /api/governor/approvals, overview and universe projections are reads | Presentation/order confers no authority. A superseded row can still appear pending. |
| apps/pages/src/main.tsx /portal/approvals and /approvals → pages/Approvals.tsx → api/approvals.ts | GovernorLayout obtains session; api/client.ts manages refresh. POST /api/approvals/:id/{approve,reject,override}. UI pending guard and refresh after conflict. | No separate decision store in the page. No browser actor value is used as issuer. |
| BEEMAX alternative | routes/bemax-console.ts → routes/bemax-commands.ts preview parses approve/reject approval ID or override with reason. Proposal tied to actor, input hash, queue digest and five-minute expiry. Explicit confirmation → recheck and claim → same in-process route with Authorization. | Pending → expired or executing → completed/failed. Stale target requires new preview. Old ID/status-only previews no longer match. Completed replay returns saved result, not a new decision. An interrupted executing proposal needs reconciliation. |
| Both entries | index.ts protectPortal → routes/api.ts → operations.authorize and access.staffIdentity → staff-jwt.verifyStaffJwt, signed token + configured identity + D1 user, role, session, expiry and revocation. No decision delegation from the browser. | Missing, invalid, withdrawn or non-Governor authority denied. Opaque-only fallback can still read per existing policy but cannot decide; installations without staff JWT issuance need configuration before decisions. |
| Legacy pending, no workflow link | Conditional update requires live matching Governor at write time, no decided_at, product no newer than request and no future request. Approve → approved; reject → rejected; override → overridden with trimmed reason (minimum 10, raw maximum 1000). | Same D1 batch inserts legacy_approval_decided only for the winning update. No run, publication, product change or inferred execution. Missing target 404; existing but ineligible 409, no second decision. |
| Factory-linked | routes/api.ts → FACTORY_ACTOR by product → factory.ts /decision, factory-authority.ts. Checks run/request and existing decision, execution authority, issuer and v2 package for positive decisions. | Rejection → Archived; approve/override → Ready. v2 may schedule an alarm, then requires publisher binding, lease and validated receipt before Published. Thus the decision can initiate downstream work and is excluded even with local authority checks. Projection and grants separate from legacy audit. |
| Reversal | No terminal row reset or overwrite. execution.ts compensation requires target and matching evidence. | No compensation or new grant issued here. |

Other aggregates (project review, tool approvals, Institute decisions/recovery, seller submissions, alert disposition and governance policy evaluation) are not legacy product transitions. No changes to their authority; all are excluded. BEEMAX command execute can also fan out to sports, projects, workflows and ICV lifecycle operations; the enclosing POST is denied. GET access alone is not safe: index.ts can issue a Stream token and some real reads write telemetry.

### Audit custody

Legacy decision row retains status, decision time and note. Its stable ID joins to security_audit.resource and event ID legacy-decision-<id>; issuer/role on the event, sessionId, productId, request, requestedAt, action, previous and outcome in details, identical created_at and decided_at. The row alone contains no actor columns. Atomic failure rolls back both writes. security-audit.ts limits these session-bearing events to the issuer in existing staff feeds. Denial telemetry and authorization_audit are separate from authoritative successful decisions. No historical attribution is invented. Preserve both records, proposal outcomes, grants, transition receipts and compensation links together through the Governor-defined retention and review period; no retention duration, immutable external archive or independent evidence custody is certified.

**Residual risk:** There is no approved absolute TTL for legacy rows. Old unchanged products can remain actionable. Timestamps cannot distinguish same-tick revisions. The direct client does not submit an immutable revision; even a validated preview is not a transaction spanning command and domain stores. Different decision sessions for the same Governor are not a shared execution grant. No project-specific ownership column exists on the legacy approval; authority is the existing global Governor role. Historical completeness and end-to-end execution remain blocked. Do not backfill, auto-expire, silently retry or infer completion from a timeout.

## C / D / G — Verification and acceptance

| Workstream | Local finding | Readiness |
|---|---|---|
| A Legacy containment | Direct decisions and command fan-out excluded; product reads continue. | PASS containment |
| B Attribution | New legacy outcomes recorded with verified session and actor. No attribution recovery for old rows. | PASS new legacy path; PARTIAL overall |
| C Authorization | Governor checks plus execution-time D1 fence; factory grants separate. No positive qualification for all specialist scopes. | PARTIAL |
| D Retry | Legacy one winner, BEEMAX receipt replay, same-key interrupted chat within mounted UI. No cross-reload guarantee. | PARTIAL |
| E Lifecycle | Atomic new legacy decision/event; no implicit stage change. No approved age policy, historic reconstruction, or witnessed factory progression. | PARTIAL |
| F Allowlist | Fixed synthetic responses only; 80 HTTP denials and closed socket upgrade. | PASS for fixture; BLOCKED for operational use |
| G Verification | Regression, compilation and Chromium local checks passed. No independent operational witness. | PASS local; BLOCKED external |

### Fresh decision matrix — apps/worker/test/product-decisions.test.ts

| Case | Result and evidence |
|---|---|
| Direct approval, rejection, override (3) | Each 200 then same and opposite submissions 409. One matching actor, session, product, original request, outcome and timestamp. Note preserved, short override 400. Stage Ready unchanged. |
| Concurrent conflicting Governors | One 200, one 409; exactly one event for winning identity and outcome. |
| Session and role | Opaque Governor and Operator denied 403, withdrawn configured role, mismatched user, expired or revoked sessions 401, no decision. |
| Stale product | Request predating product revision 409, no event. |
| Audit failure | Forced existing event-key collision in synthetic DB, unsuccessful response, row pending with no decision time. |
| Command owner and replay | Wrong Governor 404; expired proposal 409; fresh confirmation and repeat return replayed false then true; one rejection. |
| Changed command | Mutated pending action after preview returns 409 and no event. |
| Execution-time fence | Revocation injected immediately before batch: 409 and no decision or event. |
| Read isolation | Issuer sees session in filtered audit; different Governor does not. |

A direct repeat is refusal, not a replayed success. Reconcile target state and event before retry after lost acknowledgement; a replayed command receipt is evidence of the previous response, not downstream execution. tests/integration/factory-recovery.spec.ts exercises original-session binding, stalled alarms, duplicate activation and compensation evidence in the root suite. These are local fixtures. Specialist-specific denial/expiry, partial failures, retries and audit attribution are not exhaustively proven against real handlers. The boundary tests check refusal by the isolated server, not RBAC on a connected Worker.

## F — Exact proposal

Only the local tests/fixtures/portal-readonly.mjs enclosure with the specified test build, fresh synthetic browser state, no real credentials, no Worker, no proxy, no external bindings, and blocked off-origin traffic. Default deny. No configured upstream even on failure. Never deploy this test build: it uses the existing simulated UI identity, which grants no Worker access. CSP limits connections to self, test browser rejects off-origin requests. Restrict use to the scripted pages; client-side routing can still render other views but cannot add data routes. Do not attach a production service worker, use a credentialed profile or follow outbound links.

| Method and exact target | Operation |
|---|---|
| GET /portal/bemax, /portal/approvals, /portal/max-sim, /portal/domains/max-games | Local shell and enumerated local JS/CSS assets only. Draft navigation and empty approval view. |
| GET /api/bemax/conversations | One synthetic conversation |
| GET /api/bemax/conversations/synthetic/messages | Empty synthetic history |
| GET /api/projects | Empty synthetic project page |
| GET /api/approvals | Empty synthetic queue |

No queries, dynamic IDs, wildcard API reads, authentication exchange, token mint, mutations, provider health probes, sockets, external operations or live host reads. Abort if a real record, nonlocal request, unexpected success, active binding or changed asset provenance is observed. Stop the fixture, retain test results and reassess. No write action is eligible under this proposal.

**Index:** PORTAL-OS1-RR-003-WRITES.tsv expands the RR-002 file/line map and adds Stream. 56 matched source indicators plus one effectful read, 85 rows including duplicate call sites, shared helpers and inactive modules. 78 POST, one PATCH and one GET returned 403 on synthetic targets; five socket send sites share one denied upgrade check. These are not 85 distinct APIs. Reconciliation enumerates explicit mutation methods, mutate calls and socket sends in apps/pages/src excluding tests; indirect new transports would require review. Refer to RR-002's specialist matrix for validation, persistence and retry notes; the legacy decision changes here supersede that row. No evidence of learning follows from draft persistence.

## Reproduction ledger

Candidate 3086ea3123a355e880a5d9366ebac4c30314baf4, tree 7b53f5bd861640c4ecd1922f431ee25120dfd1fb; clean local checkout. Incremental patch SHA-256 c7f2c8ebad00814563c92e8a3eff757c1435862b77709d2531afddd5050981c6. Temporary GIT_INDEX_FILE: git read-tree HEAD^, git apply --cached --whitespace=error <patch>, git write-tree matched HEAD^{tree}. RR-001 and assigned branch preserved.

Run from candidate root (Ubuntu 26.04.1, Node 24.21.0, lockfile dependencies; isolated Miniflare, remoteBindings false, synthetic DB fixtures only). No external AI action despite generic binding warning.

- node_modules/.bin/vitest run apps/worker/test/product-decisions.test.ts --maxWorkers=1: first 7/7 red on baseline (four missing events, sessionless success, stale success, missing rollback); then 7/7 green. Same command with -t "preview|ownership" on intermediate version: 1 passed, 1 failed (changed action returned 200), 7 filtered. Final focused run 11/11 passed.
- node_modules/.bin/vitest run --maxWorkers=2: 1007 passed across 129 files, 0 failed or skipped; includes the 11. npm run typecheck -w @portal/worker passed. git diff --cached --check passed.
- Reused: npm run openapi:test-rules (RR-002, identical policy/configuration and lockfile); remaining workspace typechecks and regular Portal/Marketplace build from RR-001 unchanged inputs. RR-002 shared Chromium same-key retry after simulated 503, stale 409 refresh and session 401 plus RR-001 Operator controls are UI evidence only. No new full browser sweep.
- Fresh: VITE_API_URL="" VITE_DISABLE_PORTAL_LOGIN=true node_modules/.bin/vite build apps/pages --outDir /tmp/rr003-dist (Vite 8.3.5, out-of-root directory not automatically emptied; use a fresh directory). REHEARSAL_DIST=/tmp/rr003-dist node --test tests/fixtures/portal-readonly.test.mjs: one passed, including refused alternate methods, queries, socket and effectful GETs.
- node tests/fixtures/portal-readonly.mjs /tmp/rr003-dist on loopback; coderabbit-agent-browser open http://127.0.0.1:5183/portal/bemax after Preview registration. PLAYWRIGHT_SHARED_CDP="$(coderabbit-agent-browser get cdp-url)" node tests/fixtures/portal-readonly-browser.mjs: passed draft across environments, empty queue, approval/chat/Stream denial and queue reread (403/403/403/200). python3 /tmp/rrindex.py (supplied as PORTAL-OS1-RR-003-index.py; requires RR-002 source index under $WORKSPACE_ROOT/output and running fixture). Fixture stopped after verification.

## Next decisions in priority order

1. Keep write and external connections blocked. Approve the absolute age, stale disposition, ownership, immutable version and evidence retention policy before reopening the product gate. Reconcile legacy rows without rewriting history.
2. Qualify one specialist operation at a time with server role/owner, revocation during execution, concurrent receipt, lost response after commit, restart and audit evidence. Start with divisions and historical Sports. Keep BEEMAX sends excluded until uncertain-turn reconciliation across reload is proven.
3. Before factory or provider access require distinct authority for downstream effects, real binding ownership, independent receipts, rollback and witnessed recovery. No P4 acceptance, learning activation, nominations or publication follow from these checks.

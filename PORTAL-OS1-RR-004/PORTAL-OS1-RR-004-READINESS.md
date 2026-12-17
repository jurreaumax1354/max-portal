<!-- coderabbit-ai-generated:v1 -->

# PORTAL-OS1-RR-004 | Integration checkpoint

**NO-GO for writes, external providers, runtime or host integration.** Local PASS is not independent operational acceptance. Conditional recommendation for a separately approved, isolated, synthetic read-only rehearsal only. No release or trial authorization is implied.

Source task c6b60741-7656-4d69-bd45-7e216188371f • jurreaumax1354/max-portal • local/portal-os1-rr-004 • repos/portal-rr002-verification. Remote main observed ebaa0804175500ae469d98808a70b91e2c0dad38 → RR-001 1970db6a1f998efeacb840b665ec42d8a24921af → RR-003 3086ea3123a355e880a5d9366ebac4c30314baf4 (tree 7b53f5bd861640c4ecd1922f431ee25120dfd1fb). RR-002 was an assessment. Supplied RR-003 patch and regenerated full-index binary diff SHA-256 c7f2c8ebad00814563c92e8a3eff757c1435862b77709d2531afddd5050981c6 match; prior strict reconstruction retained. The assigned branch at 065e65211bcbbf7d65339e561ee58749fb71dd96 has one independent runtime-008 commit; it is not part of this candidate. Published task tip a2d8773cfdbab80fa1320a1b368d7e85eac1b23d was incorporated by PR 62. No branch reconciliation by merge, remote update or deployment.

## Seven workstreams and evidence

| Stream | Local result | Independent or outstanding gate |
|---|---|---|
| A Specialist changes | PASS scoped division and Sports tests; PARTIAL portfolio | Other writes excluded, no generic positive certification |
| B Authorization | PASS 64 × 4 Worker denial checks plus scoped commit checks | Not proof of permitted-owner success, client payload validation or every downstream grant |
| C Recovery | PASS synthetic BEEMAX reload on both sides of commit, division concurrency/rollback and Sports receipt checks | No guarantee for provider calls before durable receipt, other tabs or cold host restart |
| D Decision age | PASS draft prepared; BLOCKED enforcement | Governor must decide, no TTL activated |
| E Provenance | PARTIAL new event and historical fixture checks | Unattributed history unknown; no archival attestation |
| F Enclosure | PASS source reconciliation and local refusal tests | Synthetic fixture only; never substitute real Worker |
| G Integration | Local results below | Independent witness, CI and sign-off outstanding |

REGISTER.tsv records sole ownership and dependencies. WRITES.tsv is the reconciliation: 56 explicit source indicators plus Stream, expanded to 85 rows including aliases and inactive clients. Index generation asserts exact indicator locations against RR-002 and matches all 64 tested method/target pairs. Gateway denial order: anonymous 401, Operator 403, expired Governor 401, revoked Governor 401. Tests use synthetic targets and no valid business payload. Credential exchanges, inactive-only paths, WebSocket and Stream are not certified by that sweep. A shared path can have multiple callers. For every row without an affirmative receipt test, retry, target ownership and full audit remain unqualified: stop and reconcile, never replay automatically. Dynamic transports outside the inventory pattern require separate inspection.

### Targeted evidence (apps/worker unless noted)

- POST /api/divisions → src/operations.ts. Previously an opaque identity succeeded without an attributable event. Now requires an issued Governor session; this intentionally excludes opaque-only creation. D1 rechecks actor, role, expiry and revocation on insert. Trimmed exact name is unique; concurrent submissions yield one 201 and one 409. A 409 is a conflict, not proof the caller created the resource. Reconcile by name and event before further action. One division_created event identifies actor, role, session, resource, UTC and outcome. Injected audit failure aborts both records and a fresh attempt succeeds. See test/specialist-qualification.test.ts.
- POST /api/sports/research/save → src/index.ts protectPortal → src/routes/sports-review.ts. An existing immutable row formerly allowed a 200 after grant withdrawal during retry. Save and receipt now depend on live subject, origin, tenant, snapshot, grant expiry/revocation and issued session when present. Canonical grant/name/game digest/state identify the result. test/sports-platform.test.ts covers concurrent immutable save and two withdrawal timings: first and repeated save 200, withdrawal during retry 403, one investigation_saved event and three attempt records. Direct service fixtures, not real sports data. Legacy opaque access can still lack session attribution; keep excluded. src/security-audit.ts restricts new session details in the existing feed.
- apps/pages/src/components/bemax/BemaxHud.tsx retains a tab-scoped SHA-256 fingerprint of actor/conversation/input/search choice and UUID before sending. No new stored prompt, token or authority. A fingerprint may reveal equality and must be treated as sensitive. Explicit matching resubmission reuses the key; receipt success refreshes restored history, preventing duplicate display. Changed input/settings is a different request. Storage failure warns; losing tab state requires manual reconciliation. tests/fixtures/portal-reload-browser.mjs intercepts synthetic 503s before and after simulated commit. Full reload → new login → no autosend → manual retry → identical key, one synthetic receipt, one user/assistant pair. This is separate from test/workers-ai-chat.test.ts, which verifies durable replay without provider configuration and rejects changed input or inconsistent evidence. Neither proves exactly-once external execution.

### Historical evidence and policy

The existing RR-003 legacy decision contract is unchanged. Pending → approved, rejected or overridden with reason, never inferred execution. Factory-linked requests use separate authority and can initiate work. Verify immutable request, decision timestamp/status, legacy-decision-<id> event, resource, product, actor/role/session and previous/outcome details together. test/product-decisions.test.ts exercises winning concurrent decisions, issuer checks, conflicting audit rollback, supersession, preview freshness and replay. The new historical rejection fixture returns 409 on re-decision, preserves its original 2020 time and leaves the event actor null. No historical actors inferred from current credentials or nearby timestamps. Missing links remain unknown; conflicting evidence requires quarantine and custodian review. Preserve original rows, attempt logs, grants, receipts and compensation links. No production records read, no retrospective data repair. FULL-BUILD-003/004/005 source custody also remains unresolved. See EXPIRY-PROPOSAL.md, not executable policy.

### Enforced rehearsal boundary

Only tests/fixtures/portal-readonly.mjs on loopback serving the marked shell, its assets and synthetic GETs /api/approvals, /api/projects, /api/bemax/conversations and /api/bemax/conversations/synthetic/messages. Shell routes /portal/bemax, /portal/approvals, /portal/max-sim, /portal/domains/max-games. No Worker, upstream proxy, socket, provider, credential or persistent store. 78 POST + 1 PATCH + 1 Stream GET returned 403; five socket sites share one rejected upgrade. The login-enabled recovery mock is separate test interception, not a new permission on this server. Stop on unexpected network access, missing synthetic banner, real records or any accepted write.

## Verification ledger

Ubuntu 26.04.1, Node 24.21.0, lockfile dependencies, temporary dependency link to assigned installation. Synthetic Miniflare and shared cloud Chromium. Commands run from candidate worktree. Selections overlap; do not sum. No external AI operation; generic binding warnings from test tooling.

- node_modules/.bin/vitest run apps/worker/test/specialist-qualification.test.ts --maxWorkers=1 — first 2/4 failed on opaque creation and missing audit; final 5/5 passed including injected rollback.
- node_modules/.bin/vitest run apps/worker/test/sports-platform.test.ts -t "grant withdrawal during retry" --maxWorkers=1 — initially failed expected 403 observed 200, nine filtered. Final suite covers both withdrawals.
- node_modules/.bin/vitest run apps/worker/test/{specialist-qualification,sports-platform,product-decisions,workers-ai-chat}.test.ts --maxWorkers=2 — 42 passed before rollback test addition and type-only fix.
- npm run typecheck -w @portal/worker — initial TS2339, corrected batch return typing and passed. VITE_DISABLE_PORTAL_LOGIN=false VITE_API_URL="" npm run build -w @portal/pages — tsc and Vite passed.
- VITE_API_URL="" VITE_DISABLE_PORTAL_LOGIN=false node_modules/.bin/vite build apps/pages --outDir /tmp/rr004-auth — passed. Same command targeting /tmp/rr004-before before HUD fix: build passed but browser assertion failed changed key after simulated commit; second case not reached.
- VITE_API_URL="" VITE_DISABLE_PORTAL_LOGIN=true node_modules/.bin/vite build apps/pages --outDir /tmp/rr004-dist — passed for enclosed viewing only. Login-disabled fixture has no Worker. Use fresh output directories. For each browser run: node tests/fixtures/portal-readonly.mjs /tmp/rr004-auth (or /tmp/rr004-before, /tmp/rr004-dist respectively); register Preview, coderabbit-agent-browser open http://127.0.0.1:5183/portal/bemax. Stop between runs.
- PLAYWRIGHT_SHARED_CDP="$(coderabbit-agent-browser get cdp-url)" node tests/fixtures/portal-reload-browser.mjs — login enabled, both scenarios passed after correction.
- REHEARSAL_DIST=/tmp/rr004-dist node --test tests/fixtures/portal-readonly.test.mjs — 1 passed. PLAYWRIGHT_SHARED_CDP="$(coderabbit-agent-browser get cdp-url)" node tests/fixtures/portal-readonly-browser.mjs — draft, empty queue, blocked writes/Stream and queue reread passed (403/403/403/200).
- python3 "$WORKSPACE_ROOT/output/PORTAL-OS1-RR-004-index.py" — passed against running synthetic dist. Requires included RR-002 TSV in output.
- PLAYWRIGHT_SHARED_CDP="$(coderabbit-agent-browser get cdp-url)" node_modules/.bin/playwright test -c .wrangler/rr004-playwright.config.ts tests/playwright/bemax-history.spec.ts --output /tmp/rr004-history — one passed. Temporary config supplied; copy to .wrangler/rr004-playwright.config.ts for reproduction.
- npm run openapi:test-rules reused prior pass on unchanged rules/scripts/config. Unchanged Marketplace, MAX-CORE and other workspace results are historical only. Full browser matrix, provider trials, operational writes, production data and independent recovery not run.
- git diff --cached --check passed. git diff --binary --full-index HEAD^ HEAD exported. Isolated GIT_INDEX_FILE: git read-tree HEAD^; git apply --cached --whitespace=error <increment.patch>; git write-tree compared with HEAD^{tree}. git bundle verify verifies bundle prerequisites in this checkout, not external custody.
- node_modules/.bin/vitest run --maxWorkers=2 — 1,014 passed in 130 files; zero failed or skipped. Final Worker typecheck including the additional rollback test passed.

## Final candidate

Clean local/portal-os1-rr-004 at ddb35cbb2398925ea7a6719d2f39fd2b060e4910, tree 2bebbe3d753fa3d56467443bdd832283fb3b3db6. Parent RR-003 as above. Strict reconstruction matched. Patch SHA-256 f0bab0e12f8235b531c408f4bfb76659a575c75b0f103f145e1dcbb0677178c9. Seven files (+501/−35), see FILES.tsv. Bundle requires ebaa0804175500ae469d98808a70b91e2c0dad38. No merge link exists for this local candidate.

## Remaining decisions

1. Authorize publication and PR independently of merge and deployment. Resolve the independent runtime-008 branch disposition before any handoff through the assigned branch; do not replace either tip.
2. Authorize only the defined synthetic rehearsal if desired. Decide TTL, revision, retention and historical custody. Any migrations require separate permission.
3. Before any write require per-action scope, positive and negative owner/role tests, current grant, concurrency, partial failure, durable audit and independent recovery evidence. Specify exact allowed action, environment, witness, stop and rollback. Obtain explicit trial write approval.
4. Nominate runtime operator, provenance operator, checkpoint custodian, host owner, independent witness and P4 reviewer. Require trusted evidence issuance, independent custody, separate approval for provider/host bindings, execution and cold restart. P4 still requires independent human review and Governor acceptance. P5/P7 remain gated.
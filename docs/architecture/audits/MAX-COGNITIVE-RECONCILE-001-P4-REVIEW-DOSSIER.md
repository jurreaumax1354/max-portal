<!-- coderabbit-ai-generated:v1 -->

# MAX-COGNITIVE-RECONCILE-001 · P4 independent review dossier

15 December 2026 UTC · **BLOCKED, not formally accepted** · [Verification commands and outcomes](MAX-COGNITIVE-RECONCILE-001.md) · [Custody and exceptions](MAX-COGNITIVE-RECONCILE-001-RECOVERY-REGISTER.md)

## Exact scope

Compare each merge with its first parent. These values come from `git show -s --format='%H %T %P'`. The final row is the new local implementation, not an upstream publication. Do not confer verification from one row on another.

| Revision | Commit | Tree | First parent | Second parent |
|---|---|---|---|---|
| #38 | `7f2cd04da3a63968d8c97da2fd06c6abd6d79d1b` | `98ea5c7b647d3df05ccecba9336adfc489eb53e5` | `df874e223ddfcd827ac09bc2fc10dbfdf07be22d` | `95fbc63ed6fc4b0c4df1e98398357ff858d25e57` |
| #39 | `6e95e2c6df78b7f9e715ffc8d7289132a0dd819c` | `137334d9838630d41f60020341fc175a71ecf983` | `184c7ef587dde94c01abad1dd9afe00c5d49babf` | `0727f3dd74c2589ff6cc628a35651d7de35b0fd9` |
| #41 | `bc8571ba9a157b0f22030acd225016b7b0950cb8` | `692d61dfc4f19e596611af05da40465b9213422f` | `6e95e2c6df78b7f9e715ffc8d7289132a0dd819c` | `ff7c0756e2a35448f4a23b75c5630964e92f3fee` |
| #48 | `f2a720528badbcd509da30253adf23ee35c11a65` | `07d0b41530491113dfe1c85e73c67a6c947ff002` | `457072f716a4d338c00b17e71d5a8d7c504b8a99` | `8b24086dda38dedc5d64843d95141e0253ab85a5` |
| #50 | `09f606b7d018ab19eeccba0c1dae72ae16686f45` | `4e8bf73496c64bd69bc1e60169c8ecc717345f84` | `f2a720528badbcd509da30253adf23ee35c11a65` | `7a15b18acc9b3137b81965e05b37382e4aa63a51` |
| #56 | `c4ffbc8a111ca63c91fb7ddd0010a11ccd5bd3bb` | `b6ce5d10323df77e9e0b88b6f1998bf8228c9fc5` | `10bb233825338114a9acb26abe79ac8ba7c63673` | `3e366573104515211617d16a9fc2e1677316d708` |
| Local | `41ac690a8abe10fba1a7c12c8a0ded4d3694d504` | `447fea11a490484c9d0839b41eb49d6ccb693f03` | `c4ffbc8a111ca63c91fb7ddd0010a11ccd5bd3bb` | `—` |

- Original #38 and corrective #39: `apps/worker/src/bemax/{evidence,reasoning,retrieval}` and `apps/worker/test/bemax-evidence.test.ts`. Distinguish owner quotation, project-reviewed research and simulation. A traceable assertion is not independent confirmation.
- #41: `2d751a12bb274bfc9f504395f8e2ef6fc4005bf4` scopes before selection and compares amounts without changing stored quotes. `ff7c0756` records engineering evidence. See `MAX-COGNITIVE-005-VERIFICATION.md`, including historical ACC-001 and ACC-004. #43, #44 and #47 preserved review/experiment planning.
- #48: check receipt order, qualification and single-source linkage, reviewed handoffs, project-partitioned observations, bounded objectives and optional adapter status. #50: check candidate counts, journal validation, transitive dependencies, host scoping, recovery, separate confirmation and start, fixture controls and withdrawal. None is the missing FULL-BUILD-003/004 tree.
- Historical FULL-BUILD-003/004/005: zero exact implementation objects attributed as recovered. Treat the register's reported identities as a separate open comparison. Review the replacement evidence for each requirement directly; do not sign unseen artifacts.

## File-level reconciliation inventory

`git diff --numstat c4ffbc8a111ca63c91fb7ddd0010a11ccd5bd3bb 41ac690a8abe10fba1a7c12c8a0ded4d3694d504` · additions/deletions are measured against the integration base. All 24 files below are existing implementation or test files. The audit and reconciliation Markdown are outside that implementation tree.

| Path | + | − | Reviewer focus |
|---|---:|---:|---|
| `apps/pages/src/components/bemax/BemaxProjectTracker.tsx` | 3 | 2 | Scoped tracker |
| `apps/pages/src/layouts/MainLayout.tsx` | 9 | 1 | Reveal focus |
| `apps/pages/src/pages/mission-control/components/ProjectPanel.tsx` | 6 | 5 | Owner visibility |
| `apps/worker/src/bemax/conversation/turn.ts` | 33 | 13 | Receipt invariants |
| `apps/worker/src/bemax/evidence/project.ts` | 2 | 2 | Current registration |
| `apps/worker/src/bemax/retrieval/d1-repository.ts` | 37 | 5 | Source and siblings |
| `apps/worker/src/bemax/retrieval/service.ts` | 2 | 1 | Qualified context |
| `apps/worker/src/gateway.ts` | 23 | 4 | Restored reads |
| `apps/worker/src/icvs/continuity.ts` | 6 | 1 | Review attribution |
| `apps/worker/src/project-evidence.ts` | 6 | 1 | Dependency eligibility |
| `apps/worker/src/project-icv-gateway.ts` | 2 | 0 | Claim checks |
| `apps/worker/src/routes/projects.ts` | 16 | 3 | Approval and intake |
| `apps/worker/test/bemax-turn-integrity.test.ts` | 45 | 0 | Receipt mutations |
| `apps/worker/test/gateway.test.ts` | 27 | 1 | Session withdrawal |
| `apps/worker/test/max-core-storage.test.ts` | 18 | 0 | Awaited recovery |
| `max-core/provenance/ProvenanceRecorder.ts` | 8 | 1 | Synchronous refusal |
| `max-core/test/provenance.test.ts` | 19 | 0 | Pending and delayed replay |
| `services/api-gateway/src/services/host-checkpoint.ts` | 17 | 3 | Scope and ordered replay |
| `tests/integration/project-factory-handoff.spec.ts` | 11 | 0 | Disputed handoff |
| `tests/integration/project-icv-gateway.spec.ts` | 12 | 0 | Capability changes |
| `tests/integration/project-orchestration.spec.ts` | 18 | 0 | Review lineage |
| `tests/integration/research-runtime.spec.ts` | 4 | 0 | Research attribution |
| `tests/playwright/bemax-project-tracker.spec.ts` | 4 | 1 | Mixed owners |
| `tests/playwright/portal-shell.spec.ts` | 2 | 2 | Keyboard focus |

## Independent challenges

1. Reproduce the two original failures with the exact test below in a disposable checkout. Inspect the positive controls before damaged input. The first checks the qualification returned to P4, not merely HTTP success. The second requires **synchronous refusal**, not eventual resolution. Compare the before/after revision pairs in the implementation report.
2. Check singleton legacy quotations separately from modern receipts. Remove one alias, an entire target, source ID, request intent or citation; swap sibling content/IDs, change owner/project and retire a predecessor. Check replay, qualification, and context selection agree. Require ordinary valid and empty turns to round-trip. A list of stored nodes is not an assertion of verification.
3. Independently label and replay the four historical challenges in separate fresh local databases: one unlabelled turn linked to two projects, scope filtering with 201 irrelevant rows, differing years/punctuation and equivalent amounts. Reconcile dissent, stale/corrected facts, attribution, abstention and the 200-record limit. Current regression suites are not the original isolated human review. For the frozen synthetic 42-record/32-query comparison use `node_modules/.bin/vitest run tests/integration/bemax-evidence-evaluation.spec.ts --silent=false --reporter=verbose`; separate top-three retrieval counts from claims and required abstentions. Neither retrieval improvement nor deterministic replay proves learning.
4. Challenge pending and delayed divergent replay; verify no later event, factory construction or execution after denial. Verify correct output via an independently computed sum, externally retained digest, owner/project/ICV scope and fresh storage instances. Revoke the issuing session between events; verify no usable recovered read. Include duplicate claims, contradictory journals, withdrawn capability and rejected factory intake. Tests use synthetic identities and local D1, not an operational witness.
5. Compare BE-MAX and Mission Control with mixed-owner pages and suspended registrations. Verify inspection produces no dispatch, confirmation only queues, start requires separate owner authority and a reviewed result is required before the next step. Retain keyboard focus coverage. No permission is derived from displayed status.

### Original audit probe, unchanged

Place only in a disposable checkout as `apps/worker/test/audit-probe.test.ts`; remove after the isolated run. SHA-256 `cc13c26012504c944b6566c0c97c70276653c9da224fe693b5f6fa9185b2b99c` including final newline.

```ts
import { applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, expect, it } from "vitest";
import { ConversationRepository } from "../src/bemax/conversation/repository";
import { ChatTurn, chatTurnId, TurnConflict } from "../src/bemax/conversation/turn";
import type { Env } from "../src/types";

const { DB: db, TEST_MIGRATIONS } = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const owner = "governor";
const repo = new ConversationRepository(db);
const answer = (response: string) => ({ response, memoriesUsed: [], confidence: 0 });
beforeAll(async () => { await applyD1Migrations(db, TEST_MIGRATIONS); });
import { D1MemoryRepository } from '../src/bemax/retrieval/d1-repository';
import { ProvenanceRecorder } from '../../../max-core/provenance/ProvenanceRecorder';
it('citation follows replay integrity',async()=>{
 const {id}=await repo.create({ownerId:owner});
 const key=crypto.randomUUID();
 const turn=new ChatTurn(db,owner,id,key,null,'The delivery budget is $900.',false);
 await turn.begin(); const saved=await turn.complete(answer('Recorded'));
 const status=async()=> (await new D1MemoryRepository(db).evidence(owner,null,Date.now())).find(r=>r.evidence.id===saved.memoriesCreated![0])?.evidence.status;
 expect(await status()).toBe('verified');
 await db.prepare("UPDATE bemax_messages SET metadata=json_set(metadata,'$.memoryIdMap',json('{}')) WHERE id=?").bind('reply-'+key).run();
 await expect(turn.replay()).rejects.toBeInstanceOf(TurnConflict);
 expect(await status()).not.toBe('verified');
});
it('does not certify pending replay',()=>{
 const recorder=new ProvenanceRecorder();
 recorder.record({id:'e',entityId:'p',source:'i',type:'sum',timestamp:1,dependencies:[],version:'1',payload:{add:4,result:4}});
 expect(recorder.verify('p',async()=>4).valid).toBe(false);
});
```

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:413ee73d838444ec8e125869725b9a87229ce76ddc66c66bd72d9b8d7464f5c9 -->

## Cumulative challenge addendum · RUNTIME-INTEGRATION-003 · 15 December 2026

This supplements the original revision table and retains every historical failure and gate below. Governor appointment: **open**. Independent human reviewer/signature: **open**. Findings, retest and Governor acceptance: **open**.

1. [RECONCILE-001](MAX-COGNITIVE-RECONCILE-001.md) `41ac690a8abe10fba1a7c12c8a0ded4d3694d504`: repeat the two original counterexamples. Compare receipt mapping, source, content and ownership across replay, qualification and retrieval, including valid historical singleton receipts. Submit pending/rejected callbacks to synchronous verification; challenge awaited replay with delayed mismatch and confirm no later event runs.
2. [RECONCILE-002](MAX-COGNITIVE-RECONCILE-002.md) and [RUNTIME-001](MAX-COGNITIVE-RUNTIME-INTEGRATION-001.md) `3784164554616274d9e47b261a1cb6c79c74f25a`: inspect the custody copies and [test plan](MAX-COGNITIVE-RUNTIME-INTEGRATION-001-TEST-PLAN.md). No verified FULL-BUILD-003/004/005 originals. Obtain originals or explicit Governor disposition. Do not infer acceptance from overlap.
3. [RUNTIME-002](MAX-COGNITIVE-RUNTIME-INTEGRATION-002.md) `8c8897d36ac2a40a686b3408de1533e51dd21bd5`: challenge owner, session, project and ICV; revoke before storage, during sync and inside factory. Compare independently replayed, saved and restored state. Repeat STOPPED recovery of uncertain work; require unchanged ledgers and no extra calls.
4. [RUNTIME-003](MAX-COGNITIVE-RUNTIME-INTEGRATION-003.md) `82dd984258ad6e2db8ae791254cec8ae91229096`, integrated tree `67945d3f25f92365f8ac53cf8379a7b32024e48f`: independently repeat the linked 18 scenarios. Challenge missing history after execution, stale capability, unavailable storage, interrupted authorization, forged health flags and conflicting witness receipts. Local engineering evidence: 83 selected + 68 MAX-CORE + 14 Chromium passed, five workspace typechecks, three builds and RBAC passed. Inspect linked limitations and earlier failed attempts. Neither local tests nor matching digests establish externally witnessed operation. Record independent expected outcomes before inspection, differences, severity, owner and closure evidence. No change to P5/P7 gates.

## Decision record — open

<!-- /coderabbit-ai-generated:v1 -->

Governor appointment, named reviewer, relevant credentials, independence and conflict declaration, access confirmation, dates, signed revision scope, independently labelled results, findings, retests and Governor disposition: **outstanding**. Require a qualified human independent of the authors. Engineering tests and automated review cannot sign this record.

Preserve `MAX-COGNITIVE-005-VERIFICATION.md` and `MAX-COGNITIVE-REPO-CHECK-001.md` §7: all 18 historical Workers Builds failures remain failed; eight zero-job Actions records remain unresolved. Keep the five historical staging 7403 failures, four failed production gates and skipped Worker gate distinct from subsequent staging/production failures (#51/#52/#54) and Marketplace skips. Obtain original logs and individual signed dispositions from Cloudflare, Actions, staging and release owners. No later pass reclassifies a failed check. Historical MAX-LAYER recovery remains separate. The #56 sports failure is a separate integration limitation.

Keep P5 implementation and activation blocked by P4 acceptance, applicable D1–D10 decisions in `MAX-COGNITIVE-006-DECISIONS.md`, purpose-specific project-owner authorisation, actual ICV assignment, custodian and independent evaluator. No promotion, model change or collective adoption under this package.

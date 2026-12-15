<!-- coderabbit-ai-generated:v1 -->

# MAX-COGNITIVE-REPO-CHECK-001 · Grand Aim audit

14 December 2026 UTC · `jurreaumax1354/max-portal` · [Gap register](MAX-COGNITIVE-REPO-CHECK-001-GAP-REGISTER.md)

## 1. Executive decision

**Continue supervised engineering. Withhold architectural acceptance.** MAX can retain owner statements, qualify evidence and coordinate reviewed work across distinct ICVs in local D1. It cannot yet demonstrate that an individual, BE-MAX or the collective improved through authorised experience. An assignment history measures activity. A more accurate retrieval algorithm measures an engineering change. Neither demonstrates learned behaviour surviving restart and withdrawal.

The reference FULL-BUILD-004 is ahead of the published cognitive implementation in material respects. Two additional checks on main reproduced inconsistent memory qualification and premature replay certification (§6). The public Worker composition also omits its optional project host. Recover the unpublished work before implementing overlapping fixes. P4 remains **BLOCKED**, P5 implementation and activation **BLOCKED**, P7 adoption **inactive**. No production or historical recovery action follows from this audit.

## 2. Baseline and reconciliation

`git ls-remote origin 'refs/heads/*' 'refs/pull/*/head'`, a final `git ls-remote origin refs/heads/main`, `git rev-parse HEAD`, local main and origin/main agreed on **`ecae73f35aa39e5c96789c099c025bd22ac0abf6`**, tree `40f8a973f821400e6f3aae5a89324460f04d41dd`. Initial `git status -sb`: clean `coderabbit/max-cognitive-repository-audit/c6b60741`; 1,672 tracked files. No uncommitted increment in this checkout. Other sandboxes and private copies are outside that finding.

`gh pr list --state all --limit 100 --json number,title,state,headRefOid`, `git log --first-parent`, ancestry checks and GitHub compare against the four divergent tips: **54 PRs, 52 merged, two open**. Of 30 branch tips, 26 are ancestors. Each divergent tip is one commit ahead on its own line: open #29 `76c0af4` reverts the #28 assessment; open #53 `8c28572` proposes Foundation WP00 ADRs; `119def3` adds BEEMAX pilot charter/draft config; `4361218` documents chess blockers. None supplies the missing implementation. No closed-unmerged PR returned.

| Main history | Evidence retained in the tree |
|---|---|
| #6–11, #18, #20–21, #25–28 | Discovery, reviewed workflows, session recovery, research revocation, Portal HUD, consent, evidence surfaces and assessment. See `apps/worker/src/index.ts`, `routes/projects.ts` under Worker, migrations 0048–0052 and Portal files below. |
| #32 `bb9eb63`, #34 `7ebe74b`, #37 `1d38123` | P1 turn provenance, P2 reports, P3 owner reviews and duplicate handling. MAX-COGNITIVE-003/004 here are **not** FULL-BUILD-003/004. |
| #38 `7f2cd04`, #39 `6e95e2c`, #41 `bc8571ba9a157b0f22030acd225016b7b0950cb8` | Evidence reader and corrections; `2d751a12` scopes before limiting and compares qualified amounts, `ff7c075` records probes. #43/#44/#47 update review and experiment planning, not acceptance. |
| #48 `f2a720528badbcd509da30253adf23ee35c11a65` | `dd94f8e` receipt/order, `7f7d4d3` project trends, `aaaaa1f` handoffs, `ef974dd` budget attribution, `65360e0` objectives, `8b24086` host read validation. |
| #50 `09f606b7d018ab19eeccba0c1dae72ae16686f45` | `795ae1e` **MASTER**-BUILD-003; `635a689` queue/priorities, `22f8b49` receipts, `8dc139f` scoped reads/checkpoint, `575d1f5` confirmation, `7a15b18` control/withdrawal. Published head and merge both tree `4e8bf73496c64bd69bc1e60169c8ecc717345f84`. |
| #51 `b47da4b`, #52 `51d804d`, #54 `ecae73f` | `git diff --name-only 09f606b HEAD`: 350 paths, sports work plus `docs/architecture/MAX-FOUNDATION-006{,-DATA}.md`. No successor to the generic turn, report, host, replay or supervision code. Sports metrics are not a P5 experiment. |

### Unpublished work: identity versus behaviour

[Prior task 5a3c0fec](/code/tasks/5a3c0fec-e8a5-4d1e-9da1-b2d6c063a38e), FULL-BUILD-004 record (message 1525) and FULL-BUILD-005 request/result, supplies **reported** identities, not available patch bytes:

- FULL-BUILD-003 `9ce1b3ceb3903a9c357eb28c65e7ba244aa76621`, tree `990a235ff409ce06ac44b14f64c11bfd75376417`, 16 files after #50. Reported stronger receipt, reviewer and capability invalidation checks. Main has earlier checks; receipt inconsistency persists. Exact remaining hunks require the original artifact.
- FULL-BUILD-004 `fc64e1765af81ee332dd10a121a8e01d559e0447`, tree `823f1d9ff3a3c3e13ed24ac05ef58c0f464eec63`, nine additional file edits, 20 distinct cumulative files. Reported cumulative patch SHA-256 `c82f309f1da5c396a372ff2bd5d75219591bd2baf4ea0bbc483262365ab5aa83`. Main lacks entry-level receipt validation, async rejection, both list filters and the focus correction (G02–G05).
- Neither commit/tree resolves locally (`git cat-file -t`), neither commit is in main history. No matching FULL-BUILD ref, PR, staged input or tracked bundle. FULL-BUILD-005 reports host recovery orchestration, but `gateway.ts:102` still omits a host and `host-checkpoint.ts:49` still delegates to synchronous verification. Prior delivery receipts end at #50; no verified successor tree here. Do not credit unpublished test totals or conclude those artifacts were lost.
- `git bundle list-heads` on root bundles: P1 `40aa565` and `P4-PUB-004.bundle` `0e79c8f` are ancestors; `MAX-COGNITIVE-005-P4.bundle` tip `8a25ee1` is not resolved in this clone. Preserve for separate comparison. None is FULL-BUILD-004.

## 3. Component map and maturity

Path key throughout both documents: **W** = `apps/worker/src`, **P** = `apps/pages/src`, **M** = `apps/worker/d1/migrations`, **G** = `services/api-gateway/src/services`, **T** = `tests/integration`, **U** = `apps/worker/test`, **B** = `services/beemax-model`, **D** = `docs/architecture/audits`. Migration numbers identify the corresponding SQL filename prefixes.

```mermaid
flowchart TD
  UI[Portal-OS1 HUD and Mission Control] --> W[Worker session and routes]
  W --> C[ChatTurn and D1 memory]
  W --> E[Scoped evidence reader]
  E --> C
  E --> J[Project journals and reviews]
  W --> O[ICVS project orchestration]
  O --> J
  O --> R[Registry and ICV assignments]
  O --> X[Research source and project executor contracts]
  W --> A[API gateway]
  H[Optional project host] -. missing injection .-> A
  H -. host responsibility .-> K[MAX-CORE kernel and provenance]
  K --> S[Checkpoint helpers and SyncStorage]
  J -. no authorised learning bridge .-> L[Offline BEEMAX training and evaluation]
```

| Area | What the current code does | Limit against the Grand Aim |
|---|---|---|
| P1 · durable, partial | M0014/0015/0049; W/`routes/bemax-runtime.ts:55`, `bemax/conversation/{repository,turn}.ts`, `bemax/memory-consolidation/{extractor,consolidator}.ts`: owner conversation, six recent messages, user-source IDs, key-derived turn, consolidated graph nodes and assistant receipt; replay checks mappings and graph content. U/`bemax-turn-integrity.test.ts` exercises concurrency, swapped text and empty receipts. | W/`bemax/retrieval/{service,d1-repository}.ts`: owner-wide nonproject recall can span conversations; linked project records require explicit scope. Over 200 eligible records fails closed; chat can continue with no retrieved context. No guarantee of complete recall, citation parity or witnessed restart. |
| P2 · observable | M0024/0029, W/`routes/icv-registry.ts`, `icvs/{capability-resolver,continuity,evaluation}.ts`: Governor lifecycle, active role and target checks, per-assignment results/reviews, interruption, owner and project partitions, task/time splits, delivery, approval, attribution, completeness and recovery fractions. Truncation suppresses baselines. | `evaluation.ts` explicitly returns null correctness/calibration. `individualReport` is called by T/`individual-report.ts` in tests; no production report caller located. Identity continuity ≠ independently measured growth. |
| P3 · coordinated locally | M0034/0035/0040/0050/0052; `icvs/project-plan.ts`, W/`routes/projects.ts:126,259`, `project-evidence.ts:13–65`, `project-orchestration.ts:34,113,189`: validated plan, owner start, leases, assignment, recursive prerequisites, journal/result checks, review, operation receipts, pause/recovery and reconciliation of uncertain dispatch. | T/`project-orchestration.spec.ts:79,128,284,367,501` verifies reviewed sequencing, journal conflict, suspension, session replacement and stale work. No external exactly-once guarantee or witnessed restart; research binding absent in checked config. |
| P4 · working, blocked | W/`bemax/evidence/{read,project,qualification,attribution}.ts`, `bemax/reasoning/evidence-answer.ts`, U/`bemax-evidence.test.ts`: explicit read-only path rechecks identity, project owner, source statement and reviewed lineage. Retires stale/corrected evidence; compares subjects before selection, handles dissent, preserves quotes, abstains on incomplete/conflicting inputs. MAX-SIM remains hypothesis. | Verified means traceable quotation, not external truth. Confidence returned as 0; low confidence research labelled. Token and numeric grammar have limits. Chat retrieval can include unverified context; explicit evidence guarantees do not cover arbitrary model prose. G02 and independent review remain open. |
| P5 · tooling, no demonstrated learning | B/`data/build_datasets.py:49`, `train/{common,train_cpt,train_sft,train_grpo}.py`, `eval/icv_bench.py:16`: approval/digest matching, partition checks, offline training, checkpoint output, exact held-out IDs, baseline vs candidate reward, schema and grounding checks. W/`governance/{learning-gate,approvals}.ts` checks policy. T/`independent-control.spec.ts` rehearses partition/role separation, repeat control and fixture expiry/withdrawal. | No traced owner-authorised assignment → immutable experience export → independent candidate evaluation → retained/reversible change. Supplied prediction files and digest are not independent execution evidence. No demonstrated long-term regression monitor, cold reload benefit or non-resurrection. No training run. |
| P6 · bounded supervised cycle | P/`components/{project-status.ts,ProjectObjective.tsx,InvestigationPreview.tsx}`, `components/bemax/BemaxHud.tsx:307`, `pages/mission-control/components/ProjectPanel.tsx:76–118`: clarify, preview, confirm queue, separately start, review research then analysis. `projectObjective` checks registry, journal, conflicts, outstanding work and longest eligible chain. T/`project-objective.spec.ts` tests withholding and terminal acceptance. | More than proposals: local Worker tests complete a reviewed two-ICV plan. Assessment is a UI computation over fetched state, not execution authority or proof of open-ended initiative. No witnessed end-to-end operational cycle. |
| P7 · rehearsal | T/`collective-evidence-isolation.spec.ts:47,92,105` exercises contributor identity, dissent, dependent branch withdrawal, restoration and version-specific bilateral permissions; W/`bemax/evidence/project.ts` reads reviewed contributions. | Eligibility helper lives inside test. No evidenced collective candidate trial, persisted adoption, propagation graph or verified rollback of learned state. Restoration of a clean answer is narrower. |

## 4. Integration and operational readiness

A = source implementation; B = automated check here; C = local integration here; D = hosted integration evidence on this SHA; E = verified live connection; F = independent operational witness. **— means not established**, not proof a service cannot exist elsewhere. CI running local fixtures is marked CI only. No hosted inference was invoked.

| Connection | A | B | C | D | E | F |
|---|---|---|---|---|---|---|
| Portal → Worker → D1 conversations, evidence and projects | yes | yes, G02 exception | Worker/D1; UI shell separate | CI only | — | — |
| ICV registry → project executor/research | yes | yes | synthetic embedded and private fetch | — | — | — |
| Individual report → Governor | calculation | yes | D1 helper | — | — | — |
| BE-MAX → Workers AI or private BEEMAX | provider selection | gateway tests | simulated | — | — | — |
| Worker → scoped kernel/recorder | optional | yes | injected test host | — | — | — |
| Kernel → checkpoint → stopped recovery | helper | yes, G03 exception | local D1 | — | — | — |
| Independent output replay | caller contract | synchronous fixture | arithmetic fixture | — | — | — |
| Learning/collective evaluation | offline + harness | fixtures only | no actual training or adoption | — | — | — |

**Binding evidence.** W/`index.ts:45,80,117` composes embedded services and dispatches gateway paths. `wrangler.toml` selects Workers AI, zero billed budget, enabled project orchestration/embedded executor, disabled research runtime and embedded source, zero reader quota. W/`embedded-research-source.ts` requires catalog, reader and positive allowance unless a service is supplied; no `RESEARCH_SOURCE` service shown. W/`project-orchestration.ts:57` raises `SOURCE_NOT_CONFIGURED`. W/`embedded-project-icv.ts`, `project-icv-gateway.ts` implement the execution path. `tests/acceptance/{embedded,connected}-project-services.spec.ts` supply fixtures, including fake source/model responses. W/`beemax-model-gateway.ts` requires configured origin/token; a separate `wrangler.beemax-model.toml` does not prove a Portal binding or native model availability.

**Host and durability.** W/`gateway.ts:22–61,102` checks Governor, owner, issuing session, active membership and capability per injected read. Normal dispatch calls `gatewayServices(request, env)` without `ProjectHost`. G/`kernel.ts` and `provenance.ts` adapt reads; `MICROKERNEL_ACTOR` declaration alone cannot populate this argument. G/`host-checkpoint.ts:19–51` scopes one ICV, hashes snapshot/events, syncs and reads back, depends on a separately retained receipt and replay callback. Save validates links with a no-op reducer. `max-core/provenance/ProvenanceRecorder.ts:30–57` checks reachable dependency order; actual output comparison is caller-owned. `max-core/runtime/recovery/RecoveryPolicy.ts:42`, U/`max-core-storage.test.ts:42` show factory reconstruction stopped, altered digest/scope and synchronous mismatch rejection. No production caller establishing trusted digest custody, independent comparator, authority rechecks across recovery, service monitoring or restart ownership located. No runtime/provenance operator appointment established.

**Parallel paths.** W/`routes/bemax-runtime.ts` uses `memory-consolidation` for turns and D1 evidence for retrieval; the separate `bemax/memory/` helpers and optional vector search do not establish another canonical store or live semantic index. The project journal, chat receipt and MAX-CORE recorder carry different evidence; no continuous shared replay chain was demonstrated. Portal and Marketplace remain separate workspaces, builds, Playwright configurations and Worker configurations (`package.json`, `wrangler{,.marketplace}.toml`). Marketplace checks cannot certify Portal cognition.

## 5. Governor visibility

P/`components/bemax/BemaxOperations.tsx:23–59,103–122` distinguishes unconfigured adapters from fetch errors, offers retry, links approvals, shows up to ten fallback registry entries and recent provenance. P/`api/runtime-readiness.ts` validates read shapes. Registration is not execution; event display is not a recovery proof. P/`components/bemax/BemaxProjectTracker.tsx` and Mission Control expose steps, handoffs, approval and recovery information. W/`routes/icv-registry.ts:50–104` provides Governor lifecycle operations. Project review and general approvals are separate.

The Governor lacks an evidenced combined view of measured development, authoritative eligibility/expiry, independent findings, accountable runtime owner, durable checkpoint age, replay verdict and recovery incidents. Restriction text is not a signed decision store. Preserve the existing panels; connect verified data and surface unknown/stale states. Do not infer authorisation from navigation, role labels or a proposal. G04 covers list scoping even when the API normally filters correctly.

## 6. Bounded verification

Fresh `git archive HEAD | tar -x -C /tmp/maxcheck` into an empty directory; commands below from that directory, Ubuntu 26.04, Node 24.21.0, npm 11.19.0, lock SHA-256 `0d71e010a3f95b458ae412ab54feaf08a8fef25465cc5190a1331a8a1f70ccc0`. `vitest.config.ts` disables remote bindings and loads local migrations. No persistent model or hosted service used. Exit 0 unless specified.

```sh
npm ci --include=dev --no-audit --no-fund
npm run typecheck
npm run openapi:test-rules
npm run openapi:lint
npm run test -w max-core
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/bemax apps/worker/test/beemax apps/worker/test/icv-foundation tests/icv tests/rbac tests/integration/bemax tests/integration/project tests/integration/collective tests/integration/factory-recovery tests/acceptance/embedded-project-services
npm run build
npm run test:e2e -- --list
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/gateway.test.ts apps/worker/test/max-core-storage apps/worker/test/governance-evidence apps/worker/test/workflow-history tests/integration/independent-control tests/acceptance/connected-project-services tests/integration/research-runtime tests/acceptance/sequential-workflows
node_modules/.bin/vitest run tests/integration/bemax-evidence-evaluation.spec.ts --silent=false --reporter=verbose
npm run dev:pages
# separate terminal
curl -s -o /dev/null -w '%{http_code}' http://localhost:5173
coderabbit-agent-browser open http://localhost:5173/
coderabbit-agent-browser snapshot -i
```

- Install: 340 packages; npm warned about unapproved install scripts for Scarf, esbuild and workerd. All five workspace typechecks passed. RBAC negative checks passed; OpenAPI validated 91 operations, five Redocly ambiguous-path warnings and 15 Spectral unused-component warnings, zero lint errors.
- MAX-CORE **67/67** (14 files); first selection **215/215** (21); additional **73/73** (8). **355 distinct checked-in tests passed, 0 failed, 0 skipped** in these selections. Wrangler warned that AI bindings may access remote resources; no live AI result credited. Both Vite builds passed; chunks above 500 kB: Portal three 564.51 and index 615.37 kB, Marketplace index 907.04 kB.
- Overlapping verbose rerun 1/1: T/`bemax-evidence-evaluation.spec.ts` 42 synthetic records, 32 queries, top three, two repeat passes (64 repeats per mode). Literal vs qualified: hits 21/36 vs 26/26 returned; recall 21/27 vs 26/27; unsupported 17/24 vs 0/15; attributed 23/24 vs 15/15; required abstentions 3/17 vs 17/17; unnecessary 5 vs 0. Qualified conflict 3, correction 5, freshness 4. No independent labels or learning intervention. Checked-in cases cover the #41 themes; historical isolated probes were not independently rerun.
- Portal Playwright **38 discovered in 19 files**, zero executed locally. Shared cloud Chromium HTTP 200, Portal navigation including BE-MAX, Governor console, Mission Control and Approvals observed. No Worker behind this shell. No authenticated walkthrough, local full suite, Marketplace browser tests, Python training/inference, hosted incident retry or service restart. Omitted populations are unexecuted, not skipped test cases. Reproduce with the pinned archive and local fixtures; provider state, timing and live operation are not reproducible from Git alone.

### Two additional integrity expectations failed (0 passed, 2 failed, 0 skipped; exit 1)

In the disposable archive only, save the following as `apps/worker/test/audit-probe.test.ts`, then run `node_modules/.bin/vitest run --maxWorkers=1 apps/worker/test/audit-probe.test.ts`. Both failures were at the final assertions. The first checks qualification, not whether a person actually saw a citation. The second proves premature success, not an observed live restoration.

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

## 7. Hosted and governance ledger

Read-only `gh api repos/jurreaumax1354/max-portal/commits/<full-sha>/check-runs` and `gh api repos/jurreaumax1354/max-portal/actions/jobs/<id>` on main: **10 successful, two failed, one skipped**. Three Workers Builds succeeded (`152106251704`, `152105754648`, `152104804105`); D1 rollback/reapplication, validate, typecheck, verify, runtime-e2e `152104087259`, Build and test and contract succeeded. `.github/workflows/runtime-e2e.yml` runs Playwright against local servers on CI. This is hosted CI, not a hosted kernel witness. Marketplace staging `152104511765` failed applying D1; Portal production `152106892452` failed verifying release gate/current main; Marketplace production `152104514942` skipped. See `.github/workflows/ci-marketplace.yml:76` and `cloudflare-ci.yml:69`. No inference about current account cause from step names.

**Historical evidence remains open.** D/`MAX-COGNITIVE-005-VERIFICATION.md:87–114,164–176,227–235` and prior task message 1525. Preserve all 18 failed Workers Builds below (Marketplace / Portal / staging2); no provider causal logs established. Later successful builds, even on the identical #50 tree, do not change them.

| Head | Failed check IDs |
|---|---|
| 95fbc63 | 150901408884 / 150901640952 / 150901857332 |
| 0727f3d | 150923411162 / 150923660017 / 150923180153 |
| ff7c075 | 150937953509 / 150938209516 / 150938441619 |
| 0d1a59a | 151275401457 / 151275694738 / 151275927977 |
| 8b24086 | 151301305212 / 151301835886 / 151302117579 |
| 7a15b18 | 151315580952 / 151315834505 / 151316120436 |

Keep eight #39 zero-job Actions records (IDs in D above), five historical staging 7403 failures, four failed production gates and one skipped Worker gate in the FULL-BUILD-004 ledger. Earlier #39/#41/#46 rows remain as recorded. Additional staging / production Worker failure IDs by merge: #48 `151311491544 / 151312851601`, #50 `151331841315 / 151333185167` (already included in the five/four); later #51 `151360784363 / 151362527145`, #52 `151741663744 / 151747835226`, #54 above. Marketplace production skips are separate. Preserve unresolved historical MAX-LAYER recovery (D verification, line 289). No waivers or retries.

`gh pr view <number> --json number,reviews` returned zero submitted reviews each for #41/#48/#50. Governor must appoint a qualified independent person, document conflicts, access, date, exact merge and successor diffs, findings and retests. Revisit shared conversation, 201 unlabelled rows, year punctuation and equivalent values separately, plus G02–G04. Require explicit hosted dispositions and signed Governor acceptance. No automated check substitutes.

D/`MAX-COGNITIVE-006-{DECISIONS,P5-01,EVALUATION,REVERSAL}.md`: keep D1 scope, D2 inputs, D3 retention, D4 deletion/revocation, D5 independent evaluation, D6 regression thresholds, D7 update approval, D8 rollback, D9 individual vs collective, D10 cross-project reuse open. Require P4 acceptance, applicable decisions, named project and purpose grant, owner, assigned ICV (`research-icv` only nominated), custodian and independent evaluator before P5 implementation. Activation, promotion and collective adoption each require their own authority.

## 8. Roadmap and exact next package

1. Reconcile and repair existing foundations G01–G05. Preserve identities and avoid parallel recovery code.
2. Confirm runtime, source and provenance ownership; prove isolated restart and independent comparison G06–G08. Obtain historical evidence and independent P4 review in parallel; close G09–G13 before P5.
3. Prepare the one-ICV controlled experiment G14–G15 on paper until gates close. Prove supervised investigation G16, then independent individual measurement and Governor visibility G17–G18. Require these measurements before interpreting any learning result. Rehearse collective withdrawal G19 last.

**Next package: MAX-COGNITIVE-RECONCILE-001 — recover the unpublished chain and close local integrity regressions.** Separate engineering authority required. Inputs: base #50, this main SHA, original 003/004 and any 005 bundle, patches and manifests from task 5a3c0fec. Repository maintainer verifies checksums, `git bundle verify`, parents, trees and cumulative application against #50 in isolation; list every overlapping path and compare against current main. If unavailable, record custody blocker and obtain an explicit reconstruction decision. Do not substitute similarly numbered commits.

On a separately authorised branch, bring forward only verified compatible changes to W/`bemax/conversation/turn.ts`, `bemax/retrieval/d1-repository.ts`, `max-core/provenance/ProvenanceRecorder.ts`, G/`host-checkpoint.ts` and existing Portal callers identified in G04–G05. Reconcile capability/reviewer deltas before changing project rules. Preserve synchronous callers, stopped restoration, separate start, current owner/session checks and original APIs. Convert both §6 probes into regressions, add malformed citation, delayed mismatch, revoked session, changed capability, mixed list and keyboard cases. Run §6 selections, both browser surfaces with local fixtures, the four isolated P4 probes and full affected suites. Deliver tree/patch ledger, before/after results and independent-review handoff. Exit only when both red probes are green, valid synchronous and untampered paths still pass, no dispatch occurs during recovery and all deltas are accounted for. No activation, deployment, migration or release decision in this package.

<!-- coderabbit-ai-generated:v1 -->

# BEEMAX Alpha Pilot Charter

**Decision:** Inspect the runtime, verify assumptions, run one pilot, and build what evidence shows is missing.

## Objective

Produce one Governor-reviewed MAX-MEDIA development package using the existing project workflow. The Harmony pilot explores whether harmony groups served as systems of belonging as well as music. Its research question and conclusions remain subject to discovery and evidence.

## Baseline and evidence

The repository baseline was inspected at revision `12e4bfb1af629d0284af7f96a86494d16dd81aa2`. The code describes dependency-driven stage creation and Governor review; the existing stage creation model is the pilot baseline. A code inspection is not proof that the deployed system, external services, or a live project work end to end.

| Area | Baseline status | Operational status |
| --- | --- | --- |
| Workflow and review chain | Implemented in repository; inspected | Live execution unverified |
| Governor gates | Implemented in repository; inspected | Live authorization and reviews unverified |
| Project persistence | D1 tables and persistence paths present; inspected | Live persistence and recovery unverified |
| Discovery executor | Implementation and configuration paths present | Registration, reachability and operation unknown |
| Research source | Source interface and configuration paths present | Deployment configuration, authorization and operation unknown |
| Automatic recovery | Lease and recovery code present; checked-in schedule is `crons = []` | Deployed schedule and recovery unverified |
| Harmony pilot | Defined in this charter | Not run |

Recovery scheduling is the **critical** finding. Executor and research source verification are **high** priority. An empty schedule in the checked-in configuration does not establish the schedule of a deployed Worker.

## Existing workflow

Discovery → Governor review → research → Governor review → structure → Governor review → narrative → Governor review → review → Governor step review → final project review and completion.

For new MAX-LAYER projects, discovery is created first; approval creates each next step. The project requires final Governor approval after all steps are reviewed. See [MAX-LAYER Discovery](MAX_LAYER_DISCOVERY.md), [stage definitions](../../icvs/max-layer.ts), and [project orchestration](PROJECT_ORCHESTRATION.md).

Executor unavailability has different outcomes depending on when it occurs. An unconfigured executor can reject the start request; a claimed step can retry and eventually fail the step and project. `WAITING_FOR_EXECUTOR` is a proposed pilot state, not an existing project state. See [project routes](../../apps/worker/src/routes/projects.ts) and [project execution](../../apps/worker/src/project-orchestration.ts).

## Alpha verification sequence

Use the same Harmony project for compatible checks where practical. Record evidence before advancing each milestone; stage approvals remain Governor decisions.

### Alpha-1: Executor

Confirm the analysis ICV is registered and active, and its executor is configured and reachable in the selected environment. Pass when MAX-LAYER discovery starts and finishes with a stored result available for review.

### Alpha-2: Research

Confirm the research source is configured, authorized and reachable. Pass when the approved discovery handoff leads to a research step that executes, stores its result and can be reviewed by the Governor. An unavailable source blocks discovery approval in the existing flow. See [research source service](RESEARCH_SOURCE_SERVICE.md).

### Alpha-3: Recovery

Verify the deployed schedule and restore it through the applicable release process if necessary. In a controlled test, observe a lease expire, confirm scheduled recovery is triggered, and verify eligible work resumes through the retry path. Capture timestamps, state transitions and the outcome. An uncertain provider operation may require reconciliation rather than an automatic repeat; see [executor operations](PROJECT_ICV_EXECUTOR.md).

### Alpha-4: Harmony pilot

Complete discovery, research, structure, narrative and the review step with Governor review at each checkpoint, followed by final project approval. Pass when the reviewed development package is stored and available. The pilot does not itself authorize publication.

## Evidence to collect

For each milestone, record the environment and deployed revision, project and step identifiers, executor and source readiness, state changes, timestamps, retry and recovery events, Governor decisions, stored result references, human intervention, and the observed outcome. Record failures and unexpected successes alongside passes. Use the evidence to decide what changes are needed; do not treat a proposed setting as an active runtime guarantee.

## Scope decision

Defer new Marketplace work, additional agents or ICV types, publishing expansion, and new orchestration layers until executor, research and recovery verification pass and one real project completes. The charter authorizes an evidence-first roadmap; individual deployments, external actions and Governor reviews follow their existing authorization and release processes.

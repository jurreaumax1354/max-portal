<!-- coderabbit-ai-generated:v1 -->

# MAX-COGNITIVE-RECONCILE-002 · Historical recovery

15 December 2026 UTC · **Open — 0 of 3 original increments received.** [Current custody](MAX-COGNITIVE-RECONCILE-002-ARTIFACT-CUSTODY.md) covers later work only. See [prior six-bundle investigation](MAX-COGNITIVE-RECONCILE-001-RECOVERY-REGISTER.md) and [24-file comparison baseline](MAX-COGNITIVE-RECONCILE-001-P4-REVIEW-DOSSIER.md).

## Evidence trail

The [original engineering task](/code/tasks/5a3c0fec-e8a5-4d1e-9da1-b2d6c063a38e) records 004 at message 1525 and the 005 request at 1527. The latest accessible task history describes recovery behavior. Its recorded delivery result is still PR #50, head `7a15b18acc9b3137b81965e05b37382e4aa63a51`, merged as `09f606b7d018ab19eeccba0c1dae72ae16686f45` (tree `4e8bf73496c64bd69bc1e60169c8ecc717345f84`). Neither task status nor the identity of the requester proves possession of a source export.

This pass checked staged Inputs (empty), Outputs (only the two 001 artifacts), current recovery inventories, fetched main, advertised heads/PR heads and `GIT_NO_LAZY_FETCH=1 git cat-file --batch-check` for the four historical objects below. All four were missing. No matching published tip surfaced. #57 adds the later reconciliation, not those historical objects. The six earlier bundle searches and GitHub 422 results are prior evidence, not new requests. No access to the original task filesystem through history reads. Absence here does not prove loss.

## Traceable comparison matrix

| Increment and reported identity | Missing original | Available material in R (new local engineering later merged via #57) | Comparison disposition |
|---|---|---|---|
| FULL-BUILD-003 after #50 · `9ce1b3ceb3903a9c357eb28c65e7ba244aa76621` · tree `990a235ff409ce06ac44b14f64c11bfd75376417` | 16 reported paths; original diff and objects absent | Worker `bemax/conversation/turn.ts`, `icvs/continuity.ts`, `project-evidence.ts`, `routes/projects.ts`: receipts, reviewer and capability checks | Functional overlap; no exact recovery, supersession or conflict determination |
| FULL-BUILD-004 after 003 · `fc64e1765af81ee332dd10a121a8e01d559e0447` · tree `823f1d9ff3a3c3e13ed24ac05ef58c0f464eec63` | Nine reported edits, 20 cumulative paths; original series and cumulative patch absent | `ProvenanceRecorder.ts`, `d1-repository.ts`, `BemaxProjectTracker.tsx`, `ProjectPanel.tsx`, `MainLayout.tsx`: pending replay, citation and supervisor safeguards | Behavior addressed separately; original hunks and conflicts unknown |
| FULL-BUILD-005 · no verified commit/tree | Successor source and manifest absent; ancestry unverified | `apps/worker/src/gateway.ts` and `services/api-gateway/src/services/host-checkpoint.ts`: reauthorized stopped recovery | Similar described behavior only; neither deployment nor source equivalence inferred |

Reported SHA-256 only: 003 `2bb17bf04d2d883d360bab21f070423e02965bafb05563930fabbac684ef9ac7`; 004 `586fb208b4648d2afe7f8f8580de168698a04c35e457038c3934efa8105631ee`; cumulative `c82f309f1da5c396a372ff2bd5d75219591bd2baf4ea0bbc483262365ab5aa83`. No verified 005 checksum. For **each** increment, named custodian and authoritative location remain unconfirmed; receipt date, received filename, size and measured checksum are absent, not zero. No originals overwritten or reconstructed.

## Custodian handoff required

The original workspace custodian should supply unchanged bundle(s), patches, prerequisites, manifest and any uncommitted source inventory, or identify the authoritative readable location. Preserve the original bytes under a fresh receipt ID before inspection. Record custodian, source task/location, UTC transfer time, filenames, sizes and SHA-256 separately. Validate bundle prerequisites, `git fsck --full`, direct parents and trees in quarantine; apply patches independently to their declared parents. For 005 establish the actual base first. Compare `git diff --name-status` and `git diff --binary` for each parent/child against B→R and the intervening #50→B changes. Classify each path and hunk as exact, superseded with test evidence, missing, conflicting or new. Retain both variants and obtain explicit disposition before integration. No authorization to contact another task, replace source or waive custody is inferred.

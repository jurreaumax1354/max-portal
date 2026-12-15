<!-- coderabbit-ai-generated:v1 -->

# MAX-COGNITIVE-RECONCILE-001 · Recovery register

15 December 2026 UTC · [implementation](MAX-COGNITIVE-RECONCILE-001.md) · [P4 dossier](MAX-COGNITIVE-RECONCILE-001-P4-REVIEW-DOSSIER.md)

**Disposition: historical object recovery open.** The changes in this package are new repairs derived from the checked-in sources, tests and executable audit probes. They are not substitutes for the original Git identities. No prior unpublished patch was imported or declared redundant.

## Reference sequence

| Source | Identity and custody | Disposition |
|---|---|---|
| #50 merge | `09f606b7d018ab19eeccba0c1dae72ae16686f45` · parent `f2a720528badbcd509da30253adf23ee35c11a65` and head `7a15b18acc9b3137b81965e05b37382e4aa63a51` | Present. Head and merge share tree `4e8bf73496c64bd69bc1e60169c8ecc717345f84`. Includes MASTER-BUILD-003 `795ae1e5`, not FULL-BUILD-003. |
| FULL-BUILD-003 | Reported child of #50 `9ce1b3ceb3903a9c357eb28c65e7ba244aa76621`, tree `990a235ff409ce06ac44b14f64c11bfd75376417`, 16 files | Neither object nor original patch found. Reviewed current turn, journal, capability checks, objective and continuity paths. Repaired documented defects against available source. Exact file and hunk equivalence unknown. |
| FULL-BUILD-004 | Reported child of 003 `fc64e1765af81ee332dd10a121a8e01d559e0447`, tree `823f1d9ff3a3c3e13ed24ac05ef58c0f464eec63`, nine edits, 20 distinct cumulative files | Neither object nor original patch found. Current receipt, replay, mixed-owner and focus behaviours addressed and tested independently. |
| FULL-BUILD-005 | [Earlier engineering task](/code/tasks/5a3c0fec-e8a5-4d1e-9da1-b2d6c063a38e) · request 1527 and subsequent recovery account | No verified source export or reachable successor identified. Available history describes authority checks around replay. Added a local composition using existing gateway, session checks, checkpoint store and restored reads. No assertion of parity or host deployment. |
| Audit | `ecae73f35aa39e5c96789c099c025bd22ac0abf6`, tree `40f8a973f821400e6f3aae5a89324460f04d41dd` | Supplied base. The two earlier audit documents were already untracked on entry; preserved. Original executable probe SHA-256 `cc13c26012504c944b6566c0c97c70276653c9da224fe693b5f6fa9185b2b99c`. |
| First remote read | `10bb233825338114a9acb26abe79ac8ba7c63673`, tree `cae0c8a402050619c2dc8f8a035d72f9b72d1569` | Includes #55 private inventory, #53 Foundation ADRs, recovery uploads. Reproduced both failures here before changes. |
| Integration base | `c4ffbc8a111ca63c91fb7ddd0010a11ccd5bd3bb`, tree `b6ce5d10323df77e9e0b88b6f1998bf8228c9fc5` | #56 landed during verification. Local fast-forward only; none of its 20 files overlaps the cognitive patch. |
| New local reconciliation | `41ac690a8abe10fba1a7c12c8a0ded4d3694d504`, tree `447fea11a490484c9d0839b41eb49d6ccb693f03` | Direct child of integration base. Review this revision separately from the historical targets. |

The earlier task's message 1525 lists these SHA-256 checksums. **Reported only**, not verified locally: 003 `2bb17bf04d2d883d360bab21f070423e02965bafb05563930fabbac684ef9ac7`, 004 `586fb208b4648d2afe7f8f8580de168698a04c35e457038c3934efa8105631ee`, combined `c82f309f1da5c396a372ff2bd5d75219591bd2baf4ea0bbc483262365ab5aa83`. No source worktree for that task was mounted. Its publication receipt ends at #50. Prior reports guide the search; they cannot verify patch contents.

## Search and artifact checks

- Inspected task history, audit §2 and §6, initial `git status -sb`, `git fsck --full --no-reflogs --unreachable`, `git log`, `git ls-remote origin 'refs/heads/*' 'refs/pull/*/head'`, `git fetch origin main`, PR history and the original task branch (still `7a15b18a` at inspection). GitHub `gh api repos/jurreaumax1354/max-portal/commits/<sha>` returned 422 for both named commits; Git object reads did not resolve them. No same-named branch/PR or input/output export available. No assumption about inaccessible worktrees.
- Inspected `MAX-recovery-001/`, `MAX-recovery-002/`, the removed archive `git show c7f38724:MAX-recovery-001.zip` and `unzip -Z1`. The archive listed the same three recovery bundle names. `gh api --paginate 'repos/jurreaumax1354/max-portal/actions/artifacts?per_page=100' --jq '.artifacts[].name'` returned 126 OpenAPI and 153 Portal asset entries; no FULL-BUILD export.
- `git bundle list-heads` on six files, then `git bundle unbundle` into an isolated bare store using the checkout object directory as alternate. Two thin bundles initially lacked delta bases in the partial clone. Hydrated missing prerequisite blobs for `58437ba8`, `d5c5e12f`, `616353c4`, `c1694b65` from origin, then unpacked both successfully. `GIT_NO_LAZY_FETCH=1 git --git-dir=/tmp/recon-objects.git cat-file --batch-check` on all four target hashes returned missing after unpacking. No bundle imported into the implementation branch.
- Bundle tips in checksum order: `40aa5656` P1; `8a25ee11` earlier P4; `0e79c8ff` P4 publication; `119def3c` BEEMAX pilot; `43612186` chess; `153243a8` private inventory. Comparing `8a25ee11` to #38 head `95fbc63` in that store found only the bundle file itself changed. No missing P4 implementation to duplicate from it.

```text
7dac6c6433e439cc8008207c86945308d48bd12c7781a95f9351f547e1404c11  MAX-COGNITIVE-002-P1-against-616353c.bundle
b745640965058d860450c4186bcd5ab5be73cc3f96b8031302b8939206d7fcc4  MAX-COGNITIVE-005-P4.bundle
f87bda8c5bc5cd3638cf1751c295bcc0ffce270dac9511e8b162b54e8f9a4625  P4-PUB-004.bundle
76cbdc7a63f445e878663d8d33cbdaa8a3ff8b8670d0f18de66be70ada5c97b2  MAX-recovery-001/recovery-bundles/beemax-alpha-pilot.bundle
3bc040d1f788ca91c3e748c197d90d0c70e259904c8ebd0d1510f3cb50d50534  MAX-recovery-001/recovery-bundles/chess-acceptance-investigation.bundle
4758875373c2253c1f1f28173e2f22715af78c2291b99c0d39d68d1fe4fedb97  MAX-recovery-001/recovery-bundles/marketplace-003c.bundle
```

**Remaining custody action.** Obtain the original 003–005 bundle(s), patch series and manifests from the source task custodian. Verify checksums and parents, reproduce each tree off #50 in isolation and compare each changed path with the new revision before applying anything. Preserve divergent fixes and request an explicit disposition for each conflict. No waiver or historical incident recovery is implied.

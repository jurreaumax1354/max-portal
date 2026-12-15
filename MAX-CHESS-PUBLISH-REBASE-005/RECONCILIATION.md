<!-- coderabbit-ai-generated:v1 -->

# MAX-CHESS REBASE-005 · Reconciliation

**PASS — local reconciliation package.** This is publication preparation only. No commit, push, PR, merge, deployment, migration or production action.

Repository: `jurreaumax1354/max-portal`. Source task: `3421c6b4-bd2e-48da-be3b-bc5d9118ffca`. Tested base `9247fac11bf12e51ac512bae3bd4a2476a0bc40a`, remote main at final check `9247fac11bf12e51ac512bae3bd4a2476a0bc40a`. Detached reconciliation worktree: `repos/max-chess-rebase-005`. Tested index tree: `f52ccddeb4b05dec09d895df12312cbe308541a9`.

The original base `c3d93b8dc26cbc5b17f22924b1f17c525adc73be` is an ancestor. The 13 target paths on current main match their state at that base. None of the fixes is already applied on those paths. The REBASE-003 snapshot `b3f26cd40704936ef98264884f6bc454f47fa3c0` retains index tree `35be63787f169da8d6f61b3a696bc96bab3e8b64`; its index diff matches the original patch. Source branch `remediation/max-chess-002` remains at `2964a06d7801222e0163f461fa2d4725c9547799`.

The patch applied without conflicts. All five application/test paths and eight historical audit reports match their source blobs. The new patch has the same bytes as the original; its base and full resulting tree differ because the reconciliation preserves newer main files. A fresh temporary index at the exact base independently reproduced the new tree. See files.txt, patch-comparison.txt and SHA256SUMS.

## Five-fix matrix

| Fix | Preserved implementation | Verification |
| --- | --- | --- |
| MC-01 | Remove undeclared Portal focus reference; preserve focus on opening | Portal build/type check and cloud mobile companion keyboard test |
| MC-02 | Protect in-flight review edits and abort on route exit | Delayed load, delayed save and late response regressions |
| MC-03 | Bound stalled requests and restore controls | Fake-clock timeout and retry regression |
| MC-04 | Require valid save, load and delete acknowledgements | Malformed acknowledgement and draft lifecycle regression |
| MC-05 | Export the displayed FEN without moving the live game | Cloud FEN download, content and return-to-live assertions |

## Verification

Ubuntu 26.04.1, Node 24.21.0, npm 11.19.0, Vitest 5.0.5, Playwright 1.65.2, axe-core 4.11.1. Existing dependencies are linked from the original worktree; package-lock SHA-256 `d7296ac297d8232466f919d0e6ada6f8bbe5e0a5818c7ededdc6081957bcd4d9`. All commands ran in the reconciliation worktree. Logs contain exact commands and exits.

| Check | Exit | Result |
| --- | ---: | --- |
| Marketplace suite | 0 | 70 in 11 files, including all nine added cases and scoped DOM axe |
| Portal client suite | 0 | 83 in 10 files |
| Marketplace production build | 0 | Type check and Vite build |
| Portal production build | 0 | Type check and Vite build |
| Portal keyboard companion | 0 | One cloud Chromium test, UI-only configuration |
| Marketplace browser suite | 0 | 1 skipped, 31 passed |
| Accessibility | 0 | Scoped DOM axe assertions in the Marketplace suite; cloud keyboard, focus and responsive behavior are covered by browser tests. |

Native WebGL2 is subject to its existing capability skip. Worker migrations, physical mobile hardware and production authorization were outside this run. Earlier interrupted runs are historical; they are excluded from the current browser totals. The first REBASE-005 Marketplace browser attempt recorded 17 passed, 14 failed, and 1 skipped (exit 1). The failing cases could not connect to the detached Vite preview server after it stopped. The rerun uses the repository Playwright config to start and retain the servers for the suite. The first attempt remains in chess-browser.log.

## Publication disposition

An authorized publisher can verify the SHA-256, check out the exact base, run `git apply --index --check MAX-CHESS-REBASE-005.patch`, apply with `git apply --index`, and compare `git write-tree` with tree.txt. Check current main and review CI and deployment controls independently before publication. Formal Phase 2 remains blocked (0/4); local validation does not establish release readiness.

<!-- coderabbit-ai-generated:v1 -->

# Remediation PR · MAX-CHESS-REMEDIATION-002

**Suggested title:** Fix MAX-CHESS FEN export and review recovery, and restore the Portal build

Repository: `jurreaumax1354/max-portal`. Source task: `3421c6b4-bd2e-48da-be3b-bc5d9118ffca`. Source commits: `4bb0deff09d76e094de86e28937805f7436668c9`, `05665f4667eb40d3c3ab86c027fe6ce3700539be`. Exact base: `c3d93b8dc26cbc5b17f22924b1f17c525adc73be` (PR #59 merge).

Five source/test files: add displayed-position FEN export; protect review edits, timeouts and acknowledgement handling; remove the undeclared Portal focus reference while retaining the focus effect. Eight audit files include the updated status and ownership. No dependency, auth, migration or workflow changes.

Fresh verification on the same application and test tree: 70 Marketplace tests (all nine additions), both frontend typechecks/builds and cloud Chromium FEN download test passed. Commands and exits are in TEST-RESULTS.md and logs. PR #59 and merge CI receipts are in pr59-ci.json and main-ci.json. Historical compilation and staging authorization failures remain recorded; new hosted checks are pending. Formal Phase 2: 0/4.

## Publisher instructions

On a fresh branch from the exact base above, run `git apply --check MAX-CHESS-REMEDIATION-002.patch`, then `git apply --index MAX-CHESS-REMEDIATION-002.patch` and `git diff --cached --check`. Compare paths with files.txt and rerun verification if the current base has moved. The patch was applied to a disposable index and matched the prepared tree exactly. Alternatively use the incremental bundle if preserving commit identities. After reviewing, an authorized publisher can open the PR against main and return its URL to the source task. Confirm release/migration controls before merge.

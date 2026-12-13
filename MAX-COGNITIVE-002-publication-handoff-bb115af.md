<!-- coderabbit-ai-generated:v1 -->

# MAX-COGNITIVE-002 publication handoff

Source [Coding task](/code/tasks/0406cf8b-15a3-4d78-a64b-bedfab857fef), repository `jurreaumax1354/max-portal`.

- Original base: `d5c5e12fb1031736348625da976db061a51c387e`.
- Original implementation: `d3c50a3c8a61fa7912c0462a373667b9c9c0e881`.

- Bundle base: `58437ba8f05dfcd486d4267c9db46a054e2c79ee` (assessment PR #28 merged).
- **Verified current PR target:** `main` at `bb115aff901b0b6c757aba914fe4d1728bde6824`. Compared with the bundle base, the only net change is the added `MAX-COGNITIVE-002-against-58437ba.bundle`. The tracked bundle is byte-identical to the verified artifact. The PR comparison and the simulated clean merge against current main both match the original 15-file P1 diff.

- Dedicated branch: `feature/max-cognitive-002-memory-provenance`.
- Verified branch tip: `b8ef634164b043514a0bb7d8f24b2abe11c06709`, with the implementation and bundle base as its two parents.

The PR diff contains only the 15 P1 files, byte-for-byte identical to the original P1 diff. Patch application and bundle import passed in a fresh GitHub clone at the bundle base. The commands below verify the bundle against current main before publishing. Reused verification: 543 Portal/Worker tests, 66 MAX-CORE tests, one cloud Chromium test, workspace typechecks, production builds, OpenAPI and RBAC checks. Since the original validation, main added the assessment Markdown and bundle artifact. There are no changed runtime inputs. No remote mutation was performed. CI and independent review await the new PR.

## Verified bundle and checkout

The bundle advertises exactly `refs/heads/feature/max-cognitive-002-memory-provenance` at `b8ef634164b043514a0bb7d8f24b2abe11c06709`. Its prerequisites are the bundle base at `58437ba8f05dfcd486d4267c9db46a054e2c79ee` and original base `d5c5e12fb1031736348625da976db061a51c387e`. Bundle import into a fresh clone reproduced the exact tip. The ancestry check for `d3c50a3c8a61fa7912c0462a373667b9c9c0e881` and byte-for-byte diff comparison both exited 0.

The task checkout is clean on `coderabbit/max-cognitive-001-assessment/0406cf8b` at the original acknowledged commit `06a30cee8e28ab0f4bba04d5d77913bd7195a6d9`. The local P1 branch remains available. The dedicated branch did not exist on the remote at the final read.

## Commands for the authorized publisher

With an authenticated GitHub CLI, set `BUNDLE` to the absolute path of the downloaded bundle and `REVIEWER` to the independent reviewer's GitHub login or team slug. Run the commands from a directory without an existing `max-portal-p1` checkout. Stop if current main has advanced beyond this verified target, any check fails, or the remote branch already exists. The bundle on main is the only accepted difference from the bundle base. The push is a normal push and targets only the P1 branch.

```bash
set -eu
repo=jurreaumax1354/max-portal
branch=feature/max-cognitive-002-memory-provenance
base=58437ba8f05dfcd486d4267c9db46a054e2c79ee
target=bb115aff901b0b6c757aba914fe4d1728bde6824
original_base=d5c5e12fb1031736348625da976db061a51c387e
source=d3c50a3c8a61fa7912c0462a373667b9c9c0e881
tip=b8ef634164b043514a0bb7d8f24b2abe11c06709

gh repo clone "$repo" max-portal-p1
cd max-portal-p1
git fetch --no-tags origin refs/heads/main:refs/remotes/origin/main
git merge-base --is-ancestor "$base" origin/main
test "$(git rev-parse origin/main)" = "$target"
test "$(git diff --name-status "$base" "$target")" = "$(printf 'A	MAX-COGNITIVE-002-against-58437ba.bundle')"
git show "$target:MAX-COGNITIVE-002-against-58437ba.bundle" > .git/p1-main.bundle
cmp "$BUNDLE" .git/p1-main.bundle
git bundle verify "$BUNDLE"
git fetch --no-tags "$BUNDLE" "refs/heads/$branch:refs/heads/$branch"
test "$(git rev-parse "$branch")" = "$tip"
git merge-base --is-ancestor "$source" "$tip"
git merge-base --is-ancestor "$base" "$tip"
git diff --check "$target...$tip"

git diff --binary "$original_base" "$source" > .git/p1-original.diff
git diff --binary "$target...$tip" > .git/p1-publication.diff
cmp .git/p1-original.diff .git/p1-publication.diff
merge_tree=$(git merge-tree --write-tree "$target" "$tip")
git diff --binary "$target" "$merge_tree" > .git/p1-merged.diff
cmp .git/p1-original.diff .git/p1-merged.diff
git diff --stat "$target...$tip"

remote_ref=$(git ls-remote --heads origin "refs/heads/$branch")
test -z "$remote_ref"
git push origin "refs/heads/$branch:refs/heads/$branch"
gh pr create --repo "$repo" --base main --head "$branch" \
  --title 'MAX-COGNITIVE-002 P1: Canonical BE-MAX memory and turn provenance' \
  --body 'Preserves implementation commit d3c50a3c8a61fa7912c0462a373667b9c9c0e881. The 15-file diff against main at bb115af is byte-identical to the verified P1 diff. Local verification: 543 Portal/Worker and 66 MAX-CORE tests, one cloud Chromium test, typechecks, builds and contract checks. Please run standard PR CI and independently review turn provenance, replay integrity and session fencing.' \
  --reviewer "$REVIEWER"
gh pr checks "$branch" --repo "$repo"
gh pr view "$branch" --repo "$repo" --json url,headRefOid,reviewDecision,reviewRequests
```

A pending check may cause `gh pr checks` to return nonzero. In that case, run the final `gh pr view` line separately to report the PR URL and review request. The patch is for inspection; applying it as a new commit does not retain the original implementation SHA.
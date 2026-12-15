<!-- coderabbit-ai-generated:v1 -->

# MAX-COGNITIVE-RECONCILE-002 · Artifact custody

15 December 2026 UTC · [Decision record](MAX-COGNITIVE-RECONCILE-002.md) · **Four independent restores passed.** This is a local integrity check, not independent human witnessing. Both formats require the exact base or equivalent base material. Preserve the base with the exports.

## Git identities

| Label | Commit | Tree | Relationship |
|---|---|---|---|
| Requested | `ecae73f35aa39e5c96789c099c025bd22ac0abf6` | `40f8a973f821400e6f3aae5a89324460f04d41dd` | Verified ancestor of B, not the bundle prerequisite |
| B | `c4ffbc8a111ca63c91fb7ddd0010a11ccd5bd3bb` | `b6ce5d10323df77e9e0b88b6f1998bf8228c9fc5` | #56 merge; sole prerequisite |
| R | `41ac690a8abe10fba1a7c12c8a0ded4d3694d504` | `447fea11a490484c9d0839b41eb49d6ccb693f03` | Only parent B, 24 implementation/test files |
| D | `6f10f1cb6f8d36cd18a2196deda917f9794dded5` | `6b3a878eb6fb706e281462bb1a7ec70d4ea6cfb7` | Only parent R; bundle HEAD, three reports |
| H | `e42be4c94b87e8bc18c8db09ae0995bd4678562f` | `b19d8ad549d4f25b0e9e73f316112ef1ce379020` | Only parent D; adds two earlier audit documents |
| M | `da9019feef838940f5d6619b49a2da2648440460` | `b19d8ad549d4f25b0e9e73f316112ef1ce379020` | #57 merge, parents B and H, in that order |

`git show -s --format='%H %T %P'` and `git merge-base --is-ancestor ecae73f c4ffbc8a` confirmed lineage. H and M are outside both exports. The patch restores R's tree only, without commit metadata. The bundle restores R and D with original commit metadata.

## Receipt and second copy

Source: this task `c6b60741-7656-4d69-bd45-7e216188371f`, RECONCILE-001 Outputs, `$WORKSPACE_ROOT/output/`. Local custody: repository engineering workspace, 2026-12-15 UTC. Second location: `MAX-recovery-001/recovery-bundles/MAX-COGNITIVE-RECONCILE-001/`, a new subdirectory in the existing recovery bundle collection. Exclusive creation, original filenames and bytes; no historical manifest or checksum changed. The two locations share a sandbox; this is not off-site retention. No external custodian receipt.

| File (both locations) | Bytes each | SHA-256 of each copy |
|---|---:|---|
| [MAX-COGNITIVE-RECONCILE-001.bundle](../../../MAX-recovery-001/recovery-bundles/MAX-COGNITIVE-RECONCILE-001/MAX-COGNITIVE-RECONCILE-001.bundle) | 25,684 | `a6ccd8a229c0973a4b260a6d7d272145e420f8d0e07534cbb51d76b0aefdbd59` |
| [MAX-COGNITIVE-RECONCILE-001.patch](../../../MAX-recovery-001/recovery-bundles/MAX-COGNITIVE-RECONCILE-001/MAX-COGNITIVE-RECONCILE-001.patch) | 54,830 | `eb084994c7bada223e4704a149245dfce314c43507f519f3b8d27a81ff48bd00` |

## Reproduction from repository root

Git 2.53.0. Equivalent shell sequence below; actual run used Python `hashlib.sha256`, byte counts, exclusive file writes, separate directory copies and checked Git subprocesses. Both hashes matched the prior verification record. One shallow file-transport seed, no alternates, exactly one commit object before **each** restore. Nothing fetched from a branch containing R during restore. An unborn default HEAD notice in the bare repository is expected.

```sh
set -eu
B=c4ffbc8a111ca63c91fb7ddd0010a11ccd5bd3bb
R=41ac690a8abe10fba1a7c12c8a0ded4d3694d504
D=6f10f1cb6f8d36cd18a2196deda917f9794dded5
T=447fea11a490484c9d0839b41eb49d6ccb693f03
work=$(mktemp -d)
git init -q --bare "$work/seed"
git -C "$work/seed" fetch --depth=1 --no-tags "file://$PWD" "$B:refs/heads/base"
name=MAX-COGNITIVE-RECONCILE-001
for dir in "$WORKSPACE_ROOT/output" "$PWD/MAX-recovery-001/recovery-bundles/$name"; do
  f="$dir/$name"
  sha256sum "$f.bundle" "$f.patch"
  wc -c "$f.bundle" "$f.patch"
  pair=$(mktemp -d "$work/pair.XXXXXX")
  for kind in bundle patch; do
    cp -R "$work/seed" "$pair/$kind"
    test ! -e "$pair/$kind/objects/info/alternates"
    test "$(git -C "$pair/$kind" rev-list --all)" = "$B"
    test "$(git -C "$pair/$kind" cat-file --batch-all-objects --batch-check='%(objecttype)' | grep -c '^commit$')" = 1
  done
  git -C "$pair/bundle" bundle verify "$f.bundle"
  git -C "$pair/bundle" fetch --no-tags "$f.bundle" HEAD:refs/heads/restored
  test "$(git -C "$pair/bundle" rev-parse restored)" = "$D"
  test "$(git -C "$pair/bundle" show -s --format='%T %P' "$D")" = "6b3a878eb6fb706e281462bb1a7ec70d4ea6cfb7 $R"
  test "$(git -C "$pair/bundle" show -s --format='%T %P' "$R")" = "$T $B"
  git -C "$pair/bundle" fsck --full --no-dangling
  git -C "$pair/patch" read-tree "$B"
  git -C "$pair/patch" apply --cached "$f.patch"
  test "$(git -C "$pair/patch" write-tree)" = "$T"
done
```

Reject a different size, checksum, parent or tree. Git object consistency does not authenticate the original author. Keep both artifacts byte-preserving during any later authorized transfer.

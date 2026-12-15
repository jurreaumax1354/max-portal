MAX-COGNITIVE repository changes

This archive contains 42 added or modified files from the task branch, including the latest runtime work, earlier audit and reconciliation documents, and recovery artifacts. changed-files/ follows repository-relative paths.

Cumulative branch base: c4ffbc8a111ca63c91fb7ddd0010a11ccd5bd3bb
Task branch HEAD: 592b31139693ba12e0ba0fee1ef76b257e23ea38
Task branch HEAD tree: dc52df3c0db395fec88fcf876dc0e46df67357d7

The cumulative patch reproduces task branch HEAD from the stated base: git apply --binary patches/cumulative-branch-changes.patch
The task bundle requires the stated base and preserves the commits through HEAD.

The runtime-only patch was verified against main 52b6cc0f3c4394a2a9fd07853208e4d59d24474d. It covers five implementation/test files and does not include documentation. Remote main has advanced since that verification; reconcile against its actual state before applying.

The changed-files snapshot records task-branch versions, which may differ from newer main. Do not overwrite newer main blindly. manifest.json records the status, size, Git blob and SHA-256 for each changed file.

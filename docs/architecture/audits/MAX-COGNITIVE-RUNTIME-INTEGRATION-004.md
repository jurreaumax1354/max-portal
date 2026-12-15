<!-- coderabbit-ai-generated:v1 -->

# MAX-COGNITIVE-RUNTIME-INTEGRATION-004 · Canonical publication candidate

15 December 2026 UTC · **Local candidate only.** [Trial authorization form](MAX-COGNITIVE-RUNTIME-INTEGRATION-004-TRIAL-AUTHORIZATION.md) · [Preflight limitations](MAX-COGNITIVE-RUNTIME-INTEGRATION-003-PREFLIGHT.md) · [P4 dossier](MAX-COGNITIVE-RECONCILE-001-P4-REVIEW-DOSSIER.md)

## Canonical source and custody

`git fetch origin main`, `git ls-remote origin refs/heads/main` and `git show -s --format='%H %T' FETCH_HEAD` confirmed `9247fac11bf12e51ac512bae3bd4a2476a0bc40a`, tree `2709ee6da770e6d8913f1bb67116fbfc061138f7`. The remote task branch was `3784164554616274d9e47b261a1cb6c79c74f25a`. The clean local task branch `coderabbit/max-cognitive-repository-audit/c6b60741` started at `6390c6099ffaa9b15f10cfdfd7f51a39c15b12ab`, tree `bf249ceaac314e1791d0550c1653d1320353fe57`. Preserved that tip locally at `local-preserve/runtime-003`. Only the four unpublished commits were replayed on fetched main. No merge commit, push, PR, activation or deployment.

| Increment | Original | Local canonical commit | Canonical tree |
|---|---|---|---|
| 002 code | `8c8897d36ac2a40a686b3408de1533e51dd21bd5` | `aa27d8a8409de6ad4213c5f05681df1c60ee2612` | `c32007cd3ff03d126c1096d483768f9723e2fbae` |
| 002 documents | `592b31139693ba12e0ba0fee1ef76b257e23ea38` | `62d27686874f89bc8e8fb64098c354c6047363df` | `18fc9f572c6a57026034b8a7c3dff0d8ddf3454a` |
| 003 code | `82dd984258ad6e2db8ae791254cec8ae91229096` | `2b854fca6575417b9a5e20d87be911e612ba5bba` | `67945d3f25f92365f8ac53cf8379a7b32024e48f` |
| 003 documents | `6390c6099ffaa9b15f10cfdfd7f51a39c15b12ab` | `d4b7fd58a641a19caf41c771ba3ebd47ec40905b` | `e84350963948555213e08c585ef121f70e195ccc` |

The earlier test snapshot is now the exact tree of a commit descended from main. The 003 main-based patch reproduces the documentation-inclusive tree byte for byte. The final 004 commit adds this report and the trial form only. The external 004 manifest pins its final identity without circular hashing.

### Independently checked inputs

| Artifact | Bytes | SHA-256 |
|---|---:|---|
| `MAX-COGNITIVE-RUNTIME-INTEGRATION-002.bundle` | 18462 | `ed05f31a92ad04069b7f1c0f54896c03b37d718d37a201e93c0d2d95882c79a6` |
| `MAX-COGNITIVE-RUNTIME-INTEGRATION-002.patch` | 16501 | `3a29c6a68fbdbd9b0a953f78c583ea652424a6fd0439aac0f5da42e02a48d16b` |
| `MAX-COGNITIVE-RUNTIME-INTEGRATION-003-against-main.patch` | 102636 | `3a598aa6842bfb5704a18d095f8275466c5ffd6e2fcfa5f5ac23a24cb11fd099` |
| `MAX-COGNITIVE-RUNTIME-INTEGRATION-003.bundle` | 22912 | `97950758823d265e46a65a481f6a945866791b386542c4d74e5b7d5dacc58ef3` |
| `MAX-COGNITIVE-RUNTIME-INTEGRATION-003.patch` | 59034 | `6d7f9e29c3f099ac05976eb4050ef9b111f24200f236856dc74f01a90d539084` |

In a fresh bare repository seeded only with `37841645`, `git bundle verify` then local fetch of each bundle in sequence restored both exact two-commit chains. 003 requires original `592b3113`. Parent checks and `git fsck --full --no-dangling` passed. For each patch use a separate temporary Git index, `git read-tree <base>`, `git apply --cached <patch>`, `git write-tree`. Results: 002 on `52b6cc0f3c4394a2a9fd07853208e4d59d24474d` → `850f26ba058ffb2eb8f191a32c7bfa66e7840768`; incremental 003 on `592b3113` → `bf249ceaac314e1791d0550c1653d1320353fe57`; 003 against main → `e84350963948555213e08c585ef121f70e195ccc`.

### Active files relative to main (SHA-256)

```text
83f2574e3ed5affb0a358c38290b915afb5c79792ab8c169f5718c0f11372f2f  apps/pages/src/api/__tests__/runtime-readiness.test.ts
e989eb93dcefc0103c7b042a11a03f3ea64b7c2fe68e3596774cfc1707b008a0  apps/pages/src/api/runtime-readiness.ts
bede224a6e1780844c652b14d9071fcdc0348f89387e04f1ae90705c9c615ef5  apps/pages/src/components/bemax/BemaxOperations.tsx
7c3747d70771534b522eff287457647983acc6caf0cde7c5a65694239c97ae57  apps/pages/src/layouts/MainLayout.tsx
9a995ab207fe4c9d58f81ee4b6bd7a2bc5d0fce95028aa4ca36d2f1137a69a29  apps/worker/test/gateway.test.ts
25881350d7f6c627866dbe07de88eb75bc853c2a53112918517965f789f5b452  max-core/simulation/engine.ts
58a2e175d112714f76f1e407c3ffff8726bf84b56403d3b540985d01aeef3f34  max-core/state/value.ts
eed4b8e3c87df14c5e4507ab9ba68a289896715c5b27d0840e84326299ef0dfe  services/api-gateway/src/services/host-checkpoint.ts
afb829418bd3bb58f30e04fe88389ad790d6ce709ce6ee2516f159aa87ec6122  tests/playwright/bemax-hud.spec.ts
```

The nine paths above carry the checkpoint fences, deterministic state comparison, Portal readiness, layout fix and tests. `MAX-COGNITIVE-REPOSITORY-CHANGES/` is retained historical material, excluded from this diff. No runtime imports from the upload were found. The remaining twelve paths are audit documents including the cumulative P4 dossier. No public schema, host credential, permission or deployment configuration changes.

## Local readiness evidence

Ubuntu 26.04, Node 24.21.0, npm 11.19.0. Used the prior isolated `npm ci` snapshot, verifying all 1,846 tracked blobs against canonical `2b854fca` including lockfile and config; later commits differ only under docs. No tests from the uploaded folder were counted.

| Check | Outcome and provenance |
|---|---|
| `node_modules/.bin/vitest run --maxWorkers=2` | Fresh: 996 passed in 128 files, 0 failed/skipped. Includes the earlier 83 focused cases; do not add them twice. |
| `npm run test -w max-core` | Reused: 68 passed, 14 files, 0 failed/skipped. Combined root + core 1,064. |
| `npm run typecheck`, `npm run build`, `npm run build -w max-core` | Reused: five workspaces, Portal, Marketplace and MAX-CORE passed. |
| `npm run openapi:lint`, `npm run openapi:runtime` | Fresh: governance metadata for 92 operations, no errors. Redocly 18 warnings, Spectral 15 warnings, runtime Redocly 13 warnings. |
| `npm run openapi:test-rules` | Reused: negative RBAC checks passed. |
| `node_modules/.bin/wrangler deploy --dry-run` | Fresh: default, then `--config` for each of `wrangler.research-source.toml`, `wrangler.exa-search.toml`, `wrangler.project-icv.toml` passed locally. No deployment. |
| Shared Preview Chromium, local Wrangler and Vite | Fresh: 25 passed in the remaining 16 specs. Reused: 14 passed in three specs. Total 39 passed, 0 failed/skipped. |

Browser selection: `PLAYWRIGHT_SHARED_CDP="$(coderabbit-agent-browser get cdp-url)" npm run test:e2e -- <specs>` with `tests/playwright/*.spec.ts` excluding `bemax-hud`, `portal-shell` and `project-orchestration` already covered by the [003 ledger](MAX-COGNITIVE-RUNTIME-INTEGRATION-003.md). This covers the Portal configuration, not the separate Marketplace browser project. Local Cloudflare tooling warns that AI bindings can contact remote resources; the cognitive verification uses fixtures. No inference, external host or independent witness was invoked.

## Publication decision and rollback

Hold for explicit publication authority. Recheck both remote tips, the candidate SHA in the checksum manifest, clean index, ancestry and allowlisted diff immediately beforehand. If main, source, lockfile or configuration changed, stop and reconcile and repeat affected gates. Both observed remote tips are ancestors; no forced update is required. Only an independently permitted task-branch publication and review may follow. Hosted CI, branch protections, merge, deployment and trial are separate decisions. Do not upload an extracted archive as a nested project. For local recovery use the 004 bundle or apply its patch once to exact main; compare resulting tree with the manifest. Preserve the original tips and receipts. Before publication discard a disposable candidate if necessary; after publication request a reviewed revert of the exact approved diff, never rewrite shared history or roll back evidence.

The trial remains at gate zero: no nominated operators, authenticated environment, approved host composition, independent evidence issuer, witness or signed grants. Original FULL-BUILD-003/004/005 custody remains unresolved. Preserve prior hosted failures, staging and production gates and the [open P4 decision](MAX-COGNITIVE-RECONCILE-001-P4-REVIEW-DOSSIER.md). P5 and P7 remain gated.

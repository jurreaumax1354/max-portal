<!-- coderabbit-ai-generated:v1 -->

# MAX-FOUNDATION-WP-F02 implementation and verification

**Status:** Complete as a locally verified candidate. D02 is proposed and pending approval.

| Change control | Record |
| --- | --- |
| Repository | `https://github.com/jurreaumax1354/max-portal.git` |
| Base branch | `main` |
| Requested baseline | `b47da4b53a4d063d9aceb55e50d6615e2f61fcc1` |
| WP-F01 documentation commit | `4029f6f79226bc81a71f226f88b17a46290076f2` |
| Actual task base | `51d804d98c9a2b7c9c6f5283cff3b56f7314e814`, PR #52 merge; only the two WP-F01 baseline documents changed from the requested baseline |
| Work branch | `coderabbit/portable-ecosystem-contracts/2a801b75`, the assigned local dedicated branch |
| Implementation commit | `b81894b532c7e67fc227bca197b2b2f7b76b7af8` |
| Accountable owner | No named individual verified; see the D02 proposal |
| Candidate | `urn:max:ecosystem` v1.0.0, schema bundle `urn:max:ecosystem:v1` |
| Merge and release authorization | Outside this package; not merged, released or deployed |

## Implementation and reconciliation

- Added `contracts/ecosystem/v1/{schema.json,fixtures.json,README.md}`: schema, positive and negative examples, contract inventory and integration rules.
- Added `max-core/contracts/{ecosystem.ts,ecosystem.generated.ts}` and extended `max-core/contracts/index.ts`: generated shapes, exact version selection and declaration lookup exposed through the existing MAX-CORE entry point.
- Added `max-core/test/ecosystem.test.ts` and `scripts/{generate-ecosystem-types.mjs,check-ecosystem-schema.py}`: generated binding parity, negotiation, discovery, JSON and cross-language checks.
- Updated `max-core/package.json`, `max-core/tsconfig.test.json` and `package-lock.json`: existing locked Ajv and Node types made explicit for tests. No added runtime dependency; Python validator is used only by the separate verification command.
- Updated `docs/architecture/MAX-FOUNDATION-006.md` and added [the D02/change record and WP-F03 handoff](MAX-FOUNDATION-WP-F02-DECISIONS.md) plus this report.
- Preserved MAX-CORE `Json`, `Identity`, `ModuleManifest`, alias and dependency resolution, ICV registry and executable ICV types, and local provenance and verification records. Portable references retain canonical IDs qualified by project and project existing records as metadata. Existing Gateway, routing, workflow and OpenAPI envelopes and Worker ICV capability resolution remain intact.
- Read [the WP-F01 authority register](MAX-FOUNDATION-006-DATA.md). Its shared D1 topology does not confer cross-project authorization. Inspected Planetary Python dataclasses, bridge identity serialization and policy at `ed19a0654ef474778a315d95a2d603e45b1a7088`; kept its tokens, roles and permissive policy stub out of this implementation. Planetary was inspected read-only. PR #29's revert head `76c0af4a078c3ea318150e8c779f49f7bbbdd990` affects seven cognitive audit documents with no file overlap.

## Verification

All commands ran locally from the repository root with Ubuntu 26.04.1, Node v24.21.0, npm 11.19.0, TypeScript 5.9.3, Vitest 5.0.5 and Python 3.14.4.

| Command | Observed outcome |
| --- | --- |
| `npm run typecheck` | Exit 0 across all five workspaces after enabling Node types for MAX-CORE tests. Includes MAX-CORE test and portable configurations. |
| `npm run build -w max-core` | Exit 0; JS and declarations emitted. |
| `npm run test -w max-core` | Exit 0; 15 files, 100 tests passed (33 ecosystem tests). |
| `npx vitest run apps/worker/test/max-core-storage.test.ts` | Exit 0; 2 tests passed. |
| `uv run --no-project --with jsonschema==4.26.0 python scripts/check-ecosystem-schema.py` | Exit 0; 29 shared fixtures passed. |
| `npm run openapi:lint` | Exit 0; validated governance metadata for 91 operations. Five Redocly path warnings and 15 Spectral unused component warnings in unchanged specifications. |
| `npm run openapi:test-rules` | Exit 0; rejects missing RBAC, Governor role and authorization response metadata. |
| `npm run openapi:runtime` | Exit 0; generated and validated the existing runtime OpenAPI view. |
| `npx vitest run tests/rbac/openapi-contract.spec.ts tests/rbac/permissions.spec.ts tests/e2e/pagination.spec.ts tests/integration/research-runtime.spec.ts tests/integration/staff-auth.spec.ts tests/migrations/rollback.spec.ts tests/migrations/runtime-seed.spec.ts` | Exit 0; 7 files, 129 tests passed. |
| `git diff --check` / `git diff --cached --check` | Exit 0. |

## Security, limitations and next decision

The discovery schema rejects grant fields, execution effects and retrieval permission assertions. Scope records describe requirements. Negotiation rejects incompatible versions; lookup returns no declaration for unknown or ambiguous matches. Portal and Marketplace security domains, resource enforcement, runtime routing, bindings, D1, secrets and production data were unchanged. No registry was activated and no production services were accessed.

Schema validation cannot establish trusted identity, registration integrity, graph validity, provenance authenticity or access rights. These require contextual checks by the responsible owners at future integration. No live authentication, registry, transport or independent deployment was verified or enabled. Obtain a recorded D02 decision before declaring canonical ownership or authorizing any runtime adoption. **Next:** WP-F03, node identity and scoped authorization.

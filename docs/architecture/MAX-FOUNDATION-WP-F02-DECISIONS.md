<!-- coderabbit-ai-generated:v1 -->

# WP-F02 decision and change register

| Record | State | Evidence and boundary |
| --- | --- | --- |
| D02: Portable contract ownership and discovery | Proposed; ratification pending | [WP-F01 outstanding decisions](MAX-FOUNDATION-006.md#outstanding-decisions-and-holds) records D02 as a hold. The frozen WP-F01 sources and current tracked records contain no superseding approval. [Portal architecture authority](../PORTAL_OS1_ARCHITECTURE_AUTHORITY.md) describes responsibilities and security domains; it does not ratify D02. |
| F02: Candidate schema and binding | Local candidate authorized by WP-F02 | Existing MAX-CORE export chain; one versioned schema with a generated binding. No registry operation or policy activation. |
| F02: Universal accessibility declaration | Proposed contract semantics | Discovery response declares `metadata-only`; scope requirements remain descriptive. No flag or shared credential. |
| F02: Merge, release, deployment | Not authorized | Require separate decisions against a specific reviewed commit. |

## D02 proposal

MAX-CORE would maintain the portable contracts and compatibility process. MAX-INSTITUTE would retain architectural authority, with MAX Governor retaining policy approval authority. PORTAL-OS1 would coordinate operations and registry mechanisms. Each resource owner would enforce authorization for its own resources. The Institute and Governor still need to approve the owner, policy path, version process and discovery semantics and record the actor, scope, decision and evidence. No individual implementation owner or approval delegate was verified.

## Proposed WP-F03 handoff

1. Resolve D01 and D02 before enrolling principals, issuing credentials or connecting a runtime. Identify the accountable maintainers and owner for each participating resource and publish the ratified decision in a separate authorized change.
2. Define authoritative node enrollment, project qualification and the distinction between logical nodes, deployment instances and authenticated principals. Reuse canonical component IDs and specify unverifiable, duplicate, revoked and rotated identity handling.
3. Agree on owner specific audience, action and scope mappings. Keep staff and customer issuers, sessions and entitlements separate. Require independently authenticated authorization for metadata disclosure, retrieval and execution.
4. Propose a separate local test plan for audience mismatch, revocation, unknown/ambiguous capability, cross-project denial, stale observations and replay. Use synthetic principals and verify audit correlation. Any pilot, deployment or publication needs separate approval.

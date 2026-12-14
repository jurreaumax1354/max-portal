<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d96d69bb071f9ddd64cf34729d10abc4b660655319b41d9dafaf8f9cf6f40d61 -->

# Portal-OS1 Architecture

For the implemented BEEMAX kernel contracts, see the [MAX-CORE architecture](../../max-core/docs/Architecture.md), [identity and registry APIs](../../max-core/docs/Kernel.md), and [provenance and replay rules](../../max-core/docs/Provenance.md).

<!-- /coderabbit-ai-generated:v1 -->

This directory contains the authoritative architecture and operating documentation for the MAX Institute system. Architecture documentation takes precedence over informal product claims or implementation notes.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e093d7cebec3bd05777f79551c0cfd84e7f4b3725d4c482f06a13338a75907d6 -->

## Layer model

[UMBRELLA-CONSTITUTION](umbrella-constitution.md) is the draft root of the owner's parent architecture, above UNIVERSE-MAX, the ICV architecture and the wider MAX system. Its conceptual stack and named domains are not, by themselves, evidence of implemented runtime components.

MAX Institute (research authority) → USS (shared reality) → MANIFOLD (universe) → ICV (identity) → BEMAX (strategic intelligence) → ICVS (governance and execution) → Portal-OS1 (operating environment) → MAX-CORE (platform-neutral foundation).

The owner's clarified target roles and migration boundary for BEMAX, ICV/ICVS, and the Portal command plane are recorded in [MAX Institute command plane](max-institute-command-plane.md). Existing code names and runtime contracts remain in place until an explicit compatibility-preserving migration is approved.

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:122113d9a25732781346cc333b56e3d95e2ed0e49da53a9672f08470dc1bc07c -->

## Authority and document set

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c8751945782d32d1297a79aeb9b0c8091d79d96b9916a802ba888ffafef49b88 -->

- `umbrella-constitution.md` — draft root of the owner's parent architecture and specification inheritance.
- `beemax-foundational-architecture-v0.1.md` — BEEMAX conceptual hierarchy, missing foundations and relationship to existing roadmaps.

<!-- /coderabbit-ai-generated:v1 -->


<!-- /coderabbit-ai-generated:v1 -->
- `PLAYER_EXPERIENCE_MATRIX.md` — player-facing journeys, requirements, safeguards, and acceptance signals.
- `SOVEREIGN_TRANSMISSION_SPEC.md` — identity-linked transmission envelope, validation and replay rules.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:7b9b19cbbbf67f4f9befdec673114d5a7aa09ec1214ef0069f3cd9009ed088b7 -->

- `provider-adapters.md` — production provider interface and lifecycle states.
- `max-sovereign-roadmap.md` — phased target for BEMAX, MAX-COMPUTE and the wider MAX ecosystem.

<!-- /coderabbit-ai-generated:v1 -->
- `simulation-models.md` — simulation registration, replay, provenance, and confidence.
- `institute-policies.md` — policy registry and approval controls.
- `deployment-readiness.md` — required secrets and production safeguards.
- `acceptance-tests.md` — validation and release gates.
- `max-institute-command-plane.md` — owner-clarified BEMAX/ICVS institutional roles, current runtime boundary, and the first governed command-plane milestone.

Implementation must preserve provider independence, identity continuity, lineage, deterministic replay, governance approval, measurable confidence, monitoring, recovery, and audit exports. A checklist is not proof of runtime enforcement; use the [release-readiness checklist](release-readiness-checklist.md) and require deployment evidence before production claims.

## MAX Foundation WP00

The WP00 decisions preserve the repository and authority freeze in
[MAX-FOUNDATION-006](MAX-FOUNDATION-006.md) and its
[data and environment register](MAX-FOUNDATION-006-DATA.md).

- [MAX governance authority ADR](MAX-GOVERNANCE-AUTHORITY-ADR.md)
- [MAX repository ownership ADR](MAX-REPOSITORY-OWNERSHIP-ADR.md)
- [MAX shared foundation ADR](MAX-SHARED-FOUNDATION-ADR.md)
- [MAX data ownership ADR](MAX-DATA-OWNERSHIP-ADR.md)
- [MAX node identity ADR](MAX-NODE-IDENTITY-ADR.md)
- [Ecosystem architecture baseline](MAX-FOUNDATION-WP00-ARCHITECTURE-BASELINE.md)
- [Unresolved decision register](MAX-FOUNDATION-WP00-UNRESOLVED-DECISIONS.md)
- [WP-01 implementation readiness report](MAX-FOUNDATION-WP01-IMPLEMENTATION-READINESS.md)

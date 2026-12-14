# MAX Foundation WP00 Architecture Baseline

**Status:** INSPECTION/DOCUMENTATION BASELINE
**Scope:** max-portal and plnanetary-max
**max-portal:** `51d804d98c9a2b7c9c6f5283cff3b56f7314e814`
**Planetary:** `ed19a0654ef474778a315d95a2d603e45b1a7088`

This baseline updates the source freeze recorded in [MAX-FOUNDATION-006](MAX-FOUNDATION-006.md) and supplements it with named governance and ownership decisions. It is not a deployment or merge approval.

## Architecture

```mermaid
flowchart TD
  F[Founder / Principal / strategic command]
  G[MAX Governor]
  I[MAX-INSTITUTE]
  P[PORTAL-OS1 control plane]
  C[MAX-CORE portable contracts]
  M[MAX-MARKETPLACE]
  B[BEEMAX intelligence]
  RO[Resource-owning applications and adapters]
  N[Planetary MAX independent node]

  F -. strategic command .-> G
  G -->|ratified governance| P
  I -->|standards and research| G
  P --> C
  P --> B
  P --> M
  P --> RO
  RO -->|local auth/data/entitlements| RO
  N -. integration status OPEN .-> P
```

## Ownership classification

| Area | Classification |
|---|---|
| Governance doctrine | Governor ultimate authority; Founder identity remains distinct |
| Institutional authority | MAX-INSTITUTE within mandate |
| Internal operations | PORTAL-OS1 |
| Portable contracts | MAX-CORE |
| Customer realm | MAX-MARKETPLACE and customer data/adapters |
| Intelligence coordination | BEEMAX, delegated and evidence-preserving |
| Independent resources | Project/application owners |
| Planetary implementation | Independent node pending integration |

## Repository boundary

- `jurreaumax1354/max-portal`: Portal, Marketplace, MAX-CORE, Institute documents and implementation subsets.
- `jurreaumax1354/plnanetary-max`: independent Planetary implementation.
- Remaining components are mapped by source path in [MAX-REPOSITORY-OWNERSHIP-ADR.md](MAX-REPOSITORY-OWNERSHIP-ADR.md).

## Authority

Human decisions and release effects require explicit actor and scope. A merge is not an ecosystem governance ratification. The existing [Portal-OS1 architecture authority](../PORTAL_OS1_ARCHITECTURE_AUTHORITY.md) remains the implementation criterion.

## Open architecture decisions

The [unresolved register](MAX-FOUNDATION-WP00-UNRESOLVED-DECISIONS.md) marks each hold. No OPEN decision may be silently converted to a runtime default.

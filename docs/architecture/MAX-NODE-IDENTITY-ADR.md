# MAX-NODE-IDENTITY-ADR

**Status:** PROPOSED; several component identities remain OPEN.
**Snapshot:** 14 December 2026.

## Decision

Every ecosystem node and application must have a stable, canonical identity independent of a hostname, repository name or credential.

## Proposed identity classes

| Identity | Class | Current status |
|---|---|---|
| Portal-OS1 | Independent implementation identity | CONFIRMED by source and private control plane |
| MAX-MARKETPLACE | Independent application identity | CONFIRMED by source and public/customer realm |
| MAX-CORE | Shared portable contract identity | CONFIRMED as foundation implementation |
| MAX-INSTITUTE | Institutional identity | Source/UI/policy implementation; charter ratification OPEN |
| BEEMAX | Delegated intelligence identity | Implementation subsets; final BEMAX/BEMAX terminology OPEN |
| Planetary MAX | Independent implementation identity | CONFIRMED as separate implementation; integration status OPEN |
| MAX-SPORTS, MAX-GAMES, MAX-CHESS | Domain/application identities | Partial or implemented classifications; canonical namespace OPEN |
| MAX-REALITY, MAX-VIRTUAL, MAX-MATH | Registry/domain identities | OPEN owner and executor verification |

## Accessibility semantics

Discovering a node or capability must not imply a right to call, execute or read it. Each request must carry or resolve the caller identity, target identity, resource scope and active authorization.

## Cross-node trust

Trust boundaries are:

1. Portal staff and customer realms.
2. Portal and Marketplace application identities.
3. Resource-owning services and adapters.
4. Planetary MAX and all Portal nodes.

No trust is transitive. A Governor title, shared database or repository is not a node credential.

## Planetary status

Planetary is an independently identifiable node pending integration approval. No synchronization, role inheritance, D1 binding or mandatory dependency is authorized.

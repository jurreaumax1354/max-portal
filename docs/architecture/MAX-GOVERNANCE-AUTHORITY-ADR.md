# MAX-GOVERNANCE-AUTHORITY-ADR

**Status:** PROPOSED; ratification required for privileged or cross-repository effects.
**Snapshot:** 14 December 2026; max-portal `51d804d98c9a2b7c9c6f5283cff3b56f7314e814` and Planetary `ed19a0654ef474778a315d95a2d603e45b1a7088`.

## Context

The established architecture separates governance authority from implementation authority. Existing titles and credentials do not prove one another.

## Decision

1. **Founder / Principal / Commander** is the founder and strategic-command identity. Its human subject, scope and credentials are unverified and must not be inferred from any account or repository role.
2. **MAX Governor** retains ultimate ecosystem governance authority. Governor powers require an authenticated authorized actor, target scope, permission check and immutable audit record.
3. **MAX-INSTITUTE** provides institutional and architectural authority within its mandate: standards, research, policy and review. Institute review does not itself grant application credentials or release authority.
4. **PORTAL-OS1** is the authorized internal operating and change-control environment. It enforces staff permissions and operational decisions; it does not supersede Governor authority or resource-owner custody.
5. **BEEMAX** coordinates intelligence and orchestration within delegated permissions. A proposal or model output is evidence, not approval.
6. **MAX-CORE** supplies portable technical contracts and primitives. It does not issue staff identity, grant entitlements or approve release decisions.
7. **Independent project owners** retain local implementation, data, execution and release authority. No ecosystem-wide role transfer is implied.

## Universal governance rules

- Founder identity is distinct from Governor credentials.
- No new privileged role is introduced.
- Operator, Admin and Read Only roles do not inherit Governor authority.
- Overrides require reason, evidence and linked compensation; they cannot edit history or bypass resource permissions.
- Repository merge authority is separate from ecosystem governance authority.
- Discovery is not authorization.

## Decisions requiring explicit ratification

| Decision | Required ratification |
|---|---|
| Canonical contract ownership, version process or global schema | Institute and Governor |
| A privileged role, delegation or approval-right change | Governor |
| Planetary fork mandate or integration activation | Fork owner and Institute, with Governor if ecosystem authority changes |
| Shared data or migration compatibility | Both resource owners; Institute review; Governor for governed data policy |
| Production release or deployment | Named repository/operations owner under existing release gates |
| Cross-node trust or role mapping | Governor and affected node owners |

## Consequences

These rules preserve the existing doctrine while keeping unresolved identities and permissions visible. Future packages must carry actor, scope and audit requirements.

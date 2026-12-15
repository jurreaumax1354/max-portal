# MAX-REPOSITORY-OWNERSHIP-ADR

**Status:** PROPOSED; source and implementation boundary freeze.
**Snapshot:** 14 December 2026.

## Decision

Repository and implementation ownership is classified by source, not by public visibility or GitHub account.

| Component | Repository / source owner | Classification |
|---|---|---|
| MAX-CORE | `jurreaumax1354/max-portal`, `max-core/**` | Implemented; portable shared-contract foundation |
| PORTAL-OS1 | `jurreaumax1354/max-portal`, `apps/pages/**`, `apps/worker/**`, `portal-os/**` | Implemented internal control plane |
| MAX-MARKETPLACE | `jurreaumax1354/max-portal`, `apps/marketplace/**`, marketplace Worker paths | Independent customer-facing implementation |
| MAX-INSTITUTE | `jurreaumax1354/max-portal`, `docs/**`, Institute Worker and UI paths | Institutional policy and architectural authority |
| Planetary MAX | `jurreaumax1354/plnanetary-max`, a fork of `maxjurreau/plnanetary-max` | Independent implementation; integration OPEN |
| BEEMAX | `jurreaumax1354/max-portal`, `apps/worker/src/bemax/**`, `services/beemax-model/**` | Implemented coordination subsets |
| ICV / ICVS | `jurreaumax1354/max-portal`, `icvs/**`, registry and Worker paths | Implemented subsets; local execution owners |
| MAX-SPORTS | `jurreaumax1354/max-portal`, `services/sports-v2/**`, Sports Worker/routes | Partial implementation |
| MAX-GAMES / MAX-CHESS | `jurreaumax1354/max-portal` | MAX-GAMES partial; MAX-CHESS implemented in Marketplace |
| MAX-COMMERCE | `jurreaumax1354/max-portal`, distributed commerce paths | No independent service authority established |
| MAX-SIM | `jurreaumax1354/max-portal`, `apps/worker/src/max-sim.ts` | Portal read projection; Planetary cognitive SIM remains separate |
| MAX-REALITY / MAX-VIRTUAL / MAX-MATH | `jurreaumax1354/max-portal`, declarations or planned catalog entries | OPEN implementation owner verification |

## Boundaries

- The Portal and Marketplace are separate application identities sharing infrastructure only where explicitly configured.
- MAX-CORE must remain independently importable and must not depend on staff credentials or a deployed Portal.
- Planetary MAX has no demonstrated runtime dependency on or authority over max-portal.
- No canonical component exists merely because a module, registry entry or UI label references it.
- Cross-repository publication requires a new baseline and explicit integration approval.

## Consequences

The repository matrix is the implementation map. It does not appoint named maintainers or establish branch protection.

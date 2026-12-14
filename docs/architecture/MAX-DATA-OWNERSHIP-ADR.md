# MAX-DATA-OWNERSHIP-ADR

**Status:** PROPOSED with OPEN environment and custodian verification.
**Snapshot:** 14 December 2026.

## Decision

The Portal and Marketplace share production4 D1 configuration, but they do not share an owner for every table or a grant for every caller. Logical domain ownership remains:

| Domain | Owner / writer boundary |
|---|---|
| Portal kernel, approvals, governance, ICVS, research and internal telemetry | Portal-OS1 / Portal Worker |
| Marketplace catalog, customer accounts, sessions and deliveries | Marketplace application; Portal may project published catalog or read aggregates |
| Marketplace orders, reviews, library and download audit | Marketplace application |
| Chess customer notes | Marketplace application |
| Sports observations, entities and predictions | MAX-SPORTS implementation within Portal |
| Project ICV execution | Project ICV executor; receipt database is separate when configured |
| Test customer payments | Customer-payments test Worker and test D1 |
| Planetary local state | Planetary MAX implementation; no deployed Portal edge or D1 verified |

## Shared database risks

- Production and staging naming can mask a non-isolated service destination.
- The Marketplace staging binding targets a production-named `SPORTS_API`; live destination and authorization remain unverified.
- Migration ownership is the shared SQL chain, but applied/deployed state and rollbacks are unverified.
- Shared D1 is transport/storage coupling, not table-level authorization.
- Identity schemas 0012/0013 and the separate 0028 staff sessions require writer and migration verification.
- Cross-store ICV receipt adoption is prohibited until executor/receipt ownership is ratified.

## Environment and service boundaries

- Portal production: private Worker and production4 D1.
- Marketplace production: public Worker and the same production4 D1; only published catalog and customer data are exposed.
- Marketplace staging: staging D1, but the sports binding lacks an independently verified environment target.
- Project ICV: production1 D1 and executor identity.
- Test payments: separate test D1.
- Planetary: no verified D1 or Portal/KERNEL service binding.

## Marketplace-to-Portal sports binding

The binding is configured as `SPORTS_API → max-portal` and does not by itself prove the live environment, authorization or destination. Exercise no cross-environment call until this is verified.

## Consequences

No schema, migration, credential or binding change is permitted by WP00. Shared compatibility changes require both affected application owners and a restoration test.

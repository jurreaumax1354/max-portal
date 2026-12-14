# MAX-FOUNDATION-WP01 Implementation Readiness Report

**Status:** NOT READY for implementation until WP00 is ratified.
**Package:** MAX-FOUNDATION-WP01 — Versioned Portable Ecosystem Contracts

## Current decision

WP-01 is permitted to proceed only as a neutral, portable contract package in MAX-CORE after:

1. acceptance of the WP00 ADR set;
2. resolution or scoped exclusion of WP00-D02;
3. named core and Institute reviewers;
4. re-verification of the max-portal base SHA;
5. confirmation that no open PR overlaps the contract scope.

## Proposed scope

- Compare existing `max-core/contracts/**` exports and gateway/routing/workflow contracts.
- Add one neutral ecosystem contract version under `contracts/ecosystem/v1/` if no canonical path exists.
- Add typed MAX-CORE exports and language-neutral valid/invalid fixtures.
- Cover stable node identity, component identity, capability descriptors, contract versions, evidence, correlation and scope references.
- Preserve existing aliases and error shapes.

## Explicit exclusions

- No staff/customer identity issuance.
- No authorization or entitlement engine.
- No live enrollment or discovery binding.
- No database migration or credential change.
- No Portal or Planetary runtime integration.
- No deployment or merge by the contract package itself.

## Readiness gates

| Gate | Status |
|---|---|
| Governance authority documented | READY |
| Repository ownership mapped | READY |
| MAX-CORE/Portal responsibility separated | READY |
| Portal/Marketplace boundaries documented | READY |
| Shared D1 risks mapped | READY |
| Unresolved decisions visible | READY |
| Founder/Governor subject mapping | BLOCKED |
| Canonical contract owner | BLOCKED |
| Named core maintainer/reviewer | BLOCKED |
| Exact base SHA and PR overlap | BLOCKED until assignment |
| Merge/release authorization | BLOCKED |

## Minimum acceptance evidence

- Existing imports and fixtures remain passing.
- Existing contracts are compared, not duplicated.
- TypeScript and language-neutral fixtures agree on valid and invalid manifests.
- Unsupported major versions and ambiguous aliases are rejected.
- Optional additive fields remain compatible.
- A descriptor carries no authorization or entitlement.
- Independent consumers can validate fixtures without a running Portal.
- Verification records the tested SHA and commands.

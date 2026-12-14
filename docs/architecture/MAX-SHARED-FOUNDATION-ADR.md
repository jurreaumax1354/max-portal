# MAX-SHARED-FOUNDATION-ADR

**Status:** PROPOSED; implementation held until Foundation approval.
**Snapshot:** 14 December 2026.

## Decisions

### MAX-CORE

MAX-CORE owns portable ecosystem contracts, component identity schemas, capability definitions, version compatibility and shared interface types. It may define neutral data shapes and validation behavior, but it owns neither staff identity nor resource authorization.

Existing primitives include identity, state, events, runtime, simulation, registry and storage. Implementations must not duplicate them.

### PORTAL-OS1

PORTAL-OS1 owns the ecosystem control plane and operational registry, change-control register, Founder/Governor decision records and repository integration visibility. It may consume MAX-CORE but may not embed a second core contract model.

### MAX-INSTITUTE

MAX-INSTITUTE owns architectural standards, institutional policy and research/governance documentation. Its policy decisions inform ecosystem work and require Governor or resource-owner ratification where the effect is operational or privileged.

### Resource-owning applications

Each application or adapter owns authentication, authorization, data, execution permission and customer entitlements for the resources it controls. Shared schemas or databases do not transfer ownership.

## Universal accessibility semantics

**Status: OPEN**

No global `MAX_UNIVERSE_ACCESS` contract or owner is established. Registry discovery means an application is discoverable; it does not grant access. Customer, staff and node permissions remain local until an explicit contract and ratification are published.

## Independent application identity

Applications require independent identities for routing, credentials, entitlements and audit. The Portal and Marketplace may share D1 but must retain separate public/private entry-point contracts and caller scope.

## Cross-node trust

No implicit trust exists between Portal and Planetary nodes. A future bridge requires explicit node identity, transport authentication, authorization scope, replay handling, audit and rollback evidence.

## Consequences

WP-01 may implement only neutral, portable contracts after D02 and merge ratification. It must not add runtime enrollment, policy lookup, credentials or live integration.

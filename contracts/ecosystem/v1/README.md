<!-- coderabbit-ai-generated:v1 -->

# MAX ecosystem portable contracts v1.0.0

**Candidate for D02 review.** The wire contract identifier is `urn:max:ecosystem` and the explicit version is `{"major":1,"minor":0,"patch":0}`. [schema.json](schema.json) is the Draft 2020-12 source for the candidate. Its bundle ID is `urn:max:ecosystem:v1`; validate against the intended named definition, for example `urn:max:ecosystem:v1#/$defs/EcosystemNode`. The bundle root deliberately rejects instances so a caller cannot accidentally omit the definition. Never pick a definition based only on which one happens to validate.

| Definition (all version 1.0.0) | Meaning |
| --- | --- |
| `EcosystemNode` | Project qualified logical node identity, declared environment and administrative lifecycle. |
| `EcosystemComponent` | Registration descriptor with owner, component version, dependencies and contract references. |
| `EcosystemCapability` | Provider scoped metadata, input/output contracts, scope requirements and evidence. |
| `EcosystemDiscoveryRequest` / `EcosystemDiscoveryResponse` | Filter and retrieve bounded pages of metadata within a separately authorized audience. |
| `EcosystemVersionSupport` / `EcosystemCompatibility` | Exact version offers, optional deprecation and an explicit compatibility or unsupported response. |
| `EcosystemRequest` / `EcosystemResponse` | Addressed, correlated data messages with a versioned payload contract and explicit result or error. |
| `EcosystemEvidenceRef` / `EcosystemScopeRequirement` | Evidence labels and owner scoped authorization requirements. |

## Identity and discovery

Example repository declaration:

```json
{
  "identity": {"projectId":"example-project","nodeId":"example-source"},
  "kind":"repository",
  "contract":{"id":"urn:max:ecosystem","version":{"major":1,"minor":0,"patch":0}},
  "environment":"source",
  "lifecycle":"registered"
}
```

The owning project allocates stable case sensitive IDs. Node and component IDs are unique within their project and kind of reference (node vs. component); deployment instances and authenticated subjects are separate identities. Project registration uses that project's existing canonical ID where one exists. Use the canonical `ModuleManifest.id` or ICV registration ID for an existing component, with the local owner supplying the project qualifier. Resolve legacy aliases with the owning registry before producing portable metadata; never mint a second identity for an alias or accept an ambiguous alias. Component ownership, node ownership and capability provider relationships require source checks by any future registrar. Validate required dependencies and reject cycles among required edges before accepting a collection; individual descriptor validation cannot validate a graph. Nothing here registers a node or certifies deployment, operational readiness or health. Even `availability: "declared"` is a statement of intent.

Example metadata lookup:

```json
{"limit":10,"filter":{"capabilityId":"example-reports","environment":"local","nodeLifecycle":"registered"}}
```

Discovery filters are conjunctive. Node/component filters match exact qualified references. Capability IDs are scoped to each provider; when filtering by capability, return only matching capability metadata. Compatibility filters match an explicit shared version in the entry's supported contracts. Omitted filters still operate inside the discovery audience authorized by the owner. Pages must respect the requested limit (1 to 100), include only metadata that the recipient is authorized to see, and carry a source observation timestamp. Continuations, if implemented, must be opaque, scoped to the original query and audience, and independently reauthorized. An empty page establishes no capability or authority; an unknown capability must never fall back to a general executor. The TypeScript lookup only matches the exact provider, capability ID and version on one validated page. Missing or ambiguous matches return no declaration.

`effect: "metadata-only"` is the bundle's explicit accessibility declaration. It replaces the proposed `MAX_UNIVERSAL_ACCESS` flag, which could be mistaken for a switch that grants access. There is no global registry. Even a matching scope reference or an empty requirements list grants zero rights, including rights to fetch the evidence or protected resource. Placement on a page neither proves availability nor authorizes execution. Portal staff and Marketplace customer authority remain separate. Discovery publishers must redact sensitive references and metadata before emitting a page.

## Compatibility and message processing

For the same case sensitive contract ID, select the numerically highest exact major/minor/patch triple both peers explicitly offer. No implied patch or minor compatibility; offer any older triples you still support. A mismatched ID, no intersection or duplicates in one offer fail closed. A provider's deprecation notice follows the selected version as advisory metadata. Retired versions should be removed from the provider's offers; the helper reads no clock and does not enforce sunset policy. Select the negotiated contract explicitly when validating messages; an unrecognized contract/version must fail before payload use. While additive optional properties can be proposed in a new schema version, each v1.0.0 record is closed and validates only against its own shape.

Envelope contract references identify the payload contract, which must be validated separately. An `ok` response has a result and an `error` response has an error. Message IDs and correlation IDs are opaque and do not authenticate a party. A future transport must check authenticated sender, recipient, correlation, expiration, replay controls, and local authorization. Dates are UTC epoch milliseconds; an optional expiration is later than the associated issuance or observation. Schema validation is structural and alone cannot verify those relationships, freshness, trusted origin, registration, page limits relative to the request, or authority.

Evidence source names use `host/owner/repository`, with the full lowercase Git object ID. A verification result reports a claim made by the producer. An optional SHA-256 digest describes expected bytes; the format check does not authenticate or verify evidence. Avoid including sensitive data or secrets in identifiers, cursor contents, messages, descriptions or examples.

## TypeScript and Python

Import types and the pure negotiation/lookup helpers from the normal MAX-CORE entry point. Generate binding changes with `node scripts/generate-ecosystem-types.mjs`; CI tests check generation drift. TypeScript shape checks do not enforce patterns, numeric bounds, or contextual invariants. Validate decoded JSON against the appropriate definition before use. Payloads share the existing MAX-CORE `Json` type. Use finite JSON values, safe integers for IDs encoded as numbers or counters, and strings for larger numeric identifiers. Encode absent optional fields by omitting the property. Reject ambiguous duplicate JSON keys at ingress where the decoder supports this, and keep payload byte/depth limits at the consumer boundary.

[Shared examples and counterexamples](fixtures.json) run in Ajv and Python. From the repository root, run `uv run --no-project --with jsonschema==4.26.0 python scripts/check-ecosystem-schema.py` for the independent Python check. Python needs only the schema and a standards compliant validator; no Python runtime dependency ships with MAX-CORE. Planetary's identity dataclasses reference local tokens and roles; an independent adapter could project stable IDs, while its roles, tokens and policy implementation stay local.

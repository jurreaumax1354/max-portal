<!-- coderabbit-ai-generated:v1 -->

# MAX Global Catalogue · MAX-MII-WP001

Private research and planning baseline for the Founder and Portal-OS1. All MII dispositions, productisation ideas, channels and market profiles are recommendations or diligence records. This work grants no right to build, sell, publish or transact.

## Run and reproduce

Use Node 24 and a Git checkout containing the pinned evidence history.

```sh
node tools/catalogue/check.mjs
node --test tests/catalogue/integrity.test.mjs
node tools/catalogue/serve.mjs
node tools/catalogue/export.mjs > /tmp/max-global-catalogue.json
```

Open http://localhost:4178/ for the read-only explorer. It serves only the tracked editorial dataset, geographic index and path metadata, with no access to source contents, Portal APIs, customer records or private inventory. Keep it as a local review tool. The default inventory is pinned to the pre-work-package checkout; optionally pass a committed Git ref to check, serve or export a newer inventory. That does not silently update any historical evidence or review status. Catalogue CI needs full history because evidence is pinned to its original commit.

## Deliverable locator

| # | Deliverable | Authoritative view in the catalogue |
|---:|---|---|
| 1 | Existing Collection Inventory | Collection plus `artifacts` in the source inventory, with provenance links where an editorial record cites a path. |
| 2 | Global Application Frontier Report | Frontier interpretation below; Architecture, Demand, Products and Evidence give the research detail. |
| 3 | Global Architecture Master Register | Architecture: pattern, maturity, trade-off, disposition and linked examples. |
| 4 | Global Demand Map | Demand: segment, geography, buyer problem, alternatives, procurement, evidence and confidence. |
| 5 | Global Capability Map | Capability: registered modules and reuse limits. |
| 6 | Global Supply Map | Supply and gaps: current local capabilities joined to observed demand. |
| 7 | Global Supply-Gap Report | Supply and gaps filtered by status, with an explicit next gate per item. |
| 8 | Global Company and Product Intelligence Register | Companies and Products: commercial vendors, open projects, standards and MAX assets. |
| 9 | Global Distribution Channel Register | Distribution: routes, territory leads, payment and eligibility questions. |
| 10 | Geographic Market Register | Geographic markets: UN M49 country or area records, initial profiles and geographic groupings. |
| 11 | MAX MII Instantiation Priority Register | MII execution: all seven dispositions, ranked priorities and separate approval. |
| 12 | MAX Productization Opportunity Register | Revenue opportunities plus MII records with the PRODUCTIZE disposition. |
| 13 | IP and Rights Qualification Register | IP and rights: ownership, chain of title, use, clearance status and next gate. |
| 14 | Consolidated MAX Global Catalogue | Validated graph JSON and local explorer. |
| 15 | Evidence and Provenance Archive | Evidence records: Git revision/path or external locator, date and bounded claims. |
| 16 | Implementation Roadmap | Stewardship and staged decisions below. |
| 17 | Acceptance and Verification Report | Release of this local baseline, outstanding gates and catalogue integrity CI. |

## Frontier interpretation

- **AI and developer platforms:** adoption justifies screening supervised workflows and portable application factories first. Use current Portal and ICV permissions for task authority. Treat MCP and A2A as replaceable protocol candidates; pin a version and prove cancellation, fallback and inspectable audit evidence. [Eurostat enterprise AI](https://ec.europa.eu/eurostat/statistics-explained/index.php?title=Use_of_artificial_intelligence_in_enterprises) is adoption data for its enterprise population. [Stanford's AI Index](https://hai.stanford.edu/ai-index/2026-ai-index-report) provides a broader research comparator.
- **Enterprise, finance and commerce:** preserve the existing publication and order contracts. Test defined buyer problems and commercial recovery before investing in replacement back-office systems. [Eurostat cloud adoption](https://ec.europa.eu/eurostat/statistics-explained/index.php?title=Cloud_computing_-_statistics_on_the_use_by_enterprises) and [US Census retail series](https://www.census.gov/retail/index.html) are sector proxies.
- **Data, defensive security, identity and communications:** reuse existing identity boundaries, adopt provider-neutral contracts, and record retention, permissions and operational evidence. Review [NIST CSF](https://www.nist.gov/cyberframework) for defensive governance and [OpenID Connect](https://openid.net/developers/how-connect-works/) for interoperability.
- **Education, health and public services:** existing standards and tender systems establish interfaces and discovery points. They do not guarantee access to customer data, enrolment, clinical readiness or bid eligibility. Country rules and procurement terms need confirmation per channel.
- **Industry, robotics, simulation, edge, spatial and sovereign deployment:** run narrow offline experiments on authorised environments. The [IFR installation figures](https://ifr.org/ifr-press-releases/news/global-robot-demand-in-factories-doubles-over-10-years) measure equipment volumes; [ITU connectivity](https://www.itu.int/itu-d/reports/statistics/facts-figures-2025/) informs bandwidth and offline needs. Neither sizes MAX software revenue.
- **Media and emerging provenance:** credential formats such as [C2PA](https://spec.c2pa.org/specifications/specifications/2.3/specs/C2PA_Specification.html) can exchange assertions. Custody, authorship and distribution grants require independent Rights Review.

Demand records distinguish direct observations, proxies and hypotheses. A market total, growth forecast or addressable revenue remains unknown when the cited evidence cannot support it. Screen wider demand before proposing technology. Counts and identities in the source inventory measure tracked files, never product count, product readiness or ownership. Multiple paths with the same Git object are retained as separate custody locations.

## Preservation and unresolved evidence

The original Demand, Capability and Supply Maps, MAX-GIPS-WP001, KIPD-001/004/007/008/009/010 and MAX-REVENUE-001 retain their own unresolved references. The new demand/capability/supply views do not replace them. Related merged Revenue activation code and MAX-REVENUE-WP003 audit reports are separately attributed. The prior audit's Branch 2 contract issue is a historical finding; determine applicability using the exact branch and current contract before any integration.

Existing MAX module, topology, research/ICV, project, commercial and publication evidence is retained. The MAX SPORTS alias conflict is reconciled with the registered canonical identity, while planned registry metadata and partial runtime evidence remain separate. The dated first-playable-game tracker claim is superseded only for the local implementation; historical Chess masters and release evidence are separately unverified. Sample portfolio labels, revenue, art and release stages are fixtures.

No owner approved source library, original print masters, physical inventory, private IP agreements or production product rows were supplied for local verification. Follow the [existing private inventory contract](../engineering/PRIVATE_INVENTORY_RESEARCH.md) for an owner export and scoped grants; keep originals and private snapshots outside Git and this preview. Index authorised provenance and custody references separately. A file digest, repository presence or seller checkbox never establishes legal title.

## Stewardship and implementation roadmap

| Stage | Accountable teams | Exit evidence |
|---|---|---|
| P0 · Recover and reconcile | Founder designates custodians; BEEMAX coordinates read-only ICV discovery | Original packages and asset snapshots received with custody and scope. Record status, aliases and conflicting values side by side. |
| P0 · Qualify a commercial candidate | Rights Review and MAX-COMMERCE with Portal-OS1 | One independently cleared original; target country, channel terms, forecast assumptions and buyer intent recorded. Synthetic order, delivery and recovery exercised with the existing gates. |
| P1 · Test priority reuse | MAX-INSTITUTE, MAX-CORE and accountable domain teams | Comparative evidence for MAX-owned extension vs. an interchangeable interface. Validate MAX CHESS, Sports or one simulation scenario with bounded scope and recorded limitations. |
| P1 · Design authorised Portal handoff | Portal-OS1/Governor, BEEMAX and MAX-CORE | Versioned catalogue contract, protected server-side scoped access, explicit RBAC, source acknowledgements, audit and recovery. Reuse existing runtime, events, capability and project registries. |
| P2 · Review distribution and market fit | MAX-COMMERCE with channel and legal owners | Verify actual jurisdiction, language, data handling, payments, taxes, procurement and channel eligibility. MAX Marketplace receives only separately qualified offerings. |

BEEMAX triages evidence monthly and revisits maturity, market evidence and channel terms quarterly, before each material change, and when a licence or source expires. ICVs propose deltas within assigned permissions. MAX-INSTITUTE reviews technical claims, Rights Review checks ownership and permitted uses, and MAX-COMMERCE qualifies buyer and unit economics. Governor reviews authorised actions and keeps their audit history. The Founder retains final authority. This is a proposed operating cadence; no automation was scheduled.

To maintain the catalogue, use a stable ID and marketplace/provider IDs as aliases or source references. Add a pinned evidence row for each independently checkable claim. Preserve superseded claims and date their replacement. Edit the relevant record and run catalogue CI, review changed statuses and export a new version from a committed ref. For geographic refresh, compare keys and changes against the [UN M49 source](https://unstats.un.org/unsd/methodology/m49/overview/) and retain the snapshot date. Region membership never asserts channel or jurisdiction eligibility. Avoid importing customer details, credentials or signed agreements into the reviewed dataset. Production approval and execution remain separate from the catalogue.

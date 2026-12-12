<!-- coderabbit-ai-generated:v1 -->

# MAX ARCHITECTURE INTEGRATION AUDIT

**WP001 · baseline** `ec1a3eb082491ab10aa0e61cf006e029100747a0`

## Scope

Governor report for the specified baseline. Source inspection plus local synthetic tests, builds and shared Chromium smoke checks. No live account inspected.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:1ceee77889e85021486372c78a1330d2bcecd4bc84ed567a8fbbc1dc72d05ebd -->

## A. Executive summary

Continue development on the existing Portal, Worker, D1 and MAX-CORE contracts. Local tests support bounded execution, staff/customer separation and owner-scoped conversation. One targeted readback also confirmed that chat candidate IDs do not identify persisted memory nodes. No production change or contract change was made.

## B. Overall MAX architecture assessment

The architecture is integrated in specific paths. Domain replay, chat, projects and commerce have different authorities and persistence lifetimes. None of the evidence establishes system-wide autonomous improvement or production readiness.

## C. Repository and application structure

apps/pages and apps/marketplace are separate frontends. apps/worker contains distinct Portal and Marketplace entrypoints; customer identity and payments have their own Workers. Registries and OpenAPI describe boundaries; the binding and responsibility tables below identify their executable consumers.

## D. BEEMAX cognitive architecture assessment

The console connects owner-scoped history, keyword retrieval, evidence, inference and memory extraction. Semantic search is available as a library but is not injected in the traced chat path. Experience capture, offline evaluation and Governor decisions exist separately; there is no verified continuous promotion loop. See [cognitive processes](MAX-COGNITIVE-ARCHITECTURE-AUDIT.md) and [module and readback trace](BEEMAX-MODULE-INTEGRATION-MAP.md).

## E. ICVS and ICV capability assessment

Research and project routes check authority and active registration, fence writes by lease, bound retries and persist results. Four capability targets in the D1 resolver do not cover all eight JSON declarations. A demonstration result or model-generated review does not independently validate a research claim. See [execution trace](ICVS-ICV-CAPABILITY-AUDIT.md).

## F. MAX-CORE integration assessment

Identity, events, objects, simulation and provenance have concrete consumers, especially sports. The match service returns request-only replay evidence; cross-request durable provenance needs a separate round trip. See [core map](MAX-CORE-INTEGRATION-MAP.md).

## G. Portal-OS1 interface and HUD assessment

MainLayout already provides navigation and workspace; the standalone HUD and console reuse BemaxHud. MainLayout does not mount a persistent companion or provide workspace context. Pilot reuse there and retain existing routes. See [component and route inventory](PORTAL-OS1-UI-COMPONENT-AUDIT.md).

## H. Marketplace assessment

The local catalogue API served an empty page of results. Synthetic providers exercised sign-in, order settlement, entitlement, download and refund. The supplied payment adapter accepts test keys only. Production inventory, identity, settlement and delivery remain unverified. See [Marketplace audit](MARKETPLACE-APPLICATION-INTEGRATION-AUDIT.md).

## I. Test and verification results

The command ledger below records 494 root tests, 66 core tests, 23 Marketplace tests, seven offline model tests, builds, typechecks and nine Worker dry runs. A separate temporary test, npx --no-install vitest run apps/worker/test/wp001-readback.test.ts, reported “Test Files 1 passed (1); Tests 1 passed (1)”. Passing means the diagnostic observed a mismatch. Local health HTTP 200 says nothing about hosted inference.

## J. Critical defects and architectural risks

One qualifying owner message produced one returned candidate and one persisted node with the correct source-message ID, but zero owner-scoped rows for the returned ID. This is a consumer risk if the ID is treated as durable; the runtime type documents candidate semantics. Separately, both main schedules are paused; enabling the Portal timer activates multiple jobs. Preserve Governor control over changes to either boundary.

## K. Technical debt and missing integrations

Separate candidate/persistent IDs, optional provider bindings, overlapping navigation, divergent status labels, request-local provenance and missing approved export-to-learning lineage have different failure modes. The [debt register](MAX-TECHNICAL-DEBT-AND-GAPS.md) connects each to an owner decision or acceptance gate.

## L. Prioritised implementation roadmap

MAX-001–003: verify environment bindings and schedules, session revocation and ICV recovery, then the staging customer journey. MAX-004–006: reconcile memory identity, pilot the companion and verify durable core lineage. MAX-007–008: compare retrieval and evaluate an approved offline learning candidate. See [task dependencies and acceptance criteria](MAX-IMPLEMENTATION-ROADMAP.md).

## M. Recommended WORK PACKAGE 002

Take MAX-001 as a bounded staging readiness package. For each existing provider and executor, record the environment, responsible owner, budget, disabled/configured state, schedule and last synthetic success or explicit failure. Deliver a Governor-reviewed evidence matrix and recovery plan before enabling jobs or treating capabilities as available. The memory contract decision can proceed independently.

## N. Outstanding questions and Governor approval

Should clients receive a durable memory handle in addition to candidate IDs? Which staging providers, test transactions, data and spending limits are approved? Which recurring jobs should resume, with what recovery and rollback owner? No response-field redefinition, model promotion, schema migration, production sale, cron activation, merge or release is authorised by this audit.

<!-- /coderabbit-ai-generated:v1 -->

**Evidence vocabulary:** IMPLEMENTED = source exists; INTEGRATED = specific consumer/execution path identified; OPERATIONAL = observed running, qualified by environment; VERIFIED = the stated criterion passed; PLANNED = proposed only; BLOCKED = prerequisite missing in the examined configuration. No component is marked operational in production.

## Architecture and responsibility map

|Owner / area|Evidence and dependency boundary|Status|
|---|---|---|
|MAX / Governor|docs/architecture/beemax-foundational-architecture-v0.1.md describes a conceptual hierarchy; this work package assigns human authority. apps/worker/src/{access,staff-jwt,routes/staff-auth}.ts establish identity; route-specific guards, signed sessions, D1 approvals, workflow transitions and audit enforce bounded actions.|INTEGRATED; local RBAC VERIFIED. Browser role and ICV declaration cannot grant authority.|
|Portal-OS1|apps/pages/src/main.tsx → GovernorLayout → MainLayout or HUD; api/client.ts talks to Worker. Domain URLs coexist with legacy aliases. Portal is also the deployment host for several cognitive/domain service handlers.|OPERATIONAL local shell; consolidation PLANNED.|
|BEEMAX|index.ts dispatches console before compatibilityApi/bemaxApi; chat and approved command execution are separate. Workers AI selection needs account/token, model, budget checks and D1 neuron reservations. Optional BEEMAX_MODEL, INTELLIGENCE_GATEWAY and search paths have distinct prerequisites.|INTEGRATED; provider behavior VERIFIED with fixtures. Live inference unverified.|
|ICVS / ICVs|Root icvs/, registries/, services/icv-registry, Worker resolver, in-memory lifecycle and D1 project/research runtimes serve different roles. Projects consume research and pass dependencies to analysis, writing and review.|INTEGRATED bounded workflows; research BLOCKED in declared production config.|
|MAX-CORE / shared services|max-core package supplies identity, objects, simulation, replay; actual hosts include sports, proof worlds, Portal labs and API gateway. Root runtime/ is a workflow engine/topology validator; portal-os/ is Worker-consumed logic, not the frontend.|INTEGRATED by consumer, VERIFIED locally.|
|MAX applications|MAX-SPORTS uses services/sports-data, sports-accuracy, sports-v2 and sports-orchestrator behind Worker routes; MAX-SIM serves recorded trees and scenario labs. MAX-GAMES is a Portal workspace; MAX-CHESS is playable in Marketplace. MAX-MEDIA links to publishing projects and a store category. apps/selene_wanderer is a separate Flutter app, outside root npm workspaces.|IMPLEMENTED domain slices; no evidence of one independently deployed service per domain.|
|Marketplace|Separate React app and Worker; customer cookies, checkout, library grants and seller flows. SPORTS_API bridges read-only sports telemetry; staff review stays in Portal. Production configs share DB/migrations.|OPERATIONAL local catalogue query, VERIFIED synthetic purchase/refund. Real sales BLOCKED.|
|Specification trees|MAX-ARCHITECTURE/, FUTURE/, PLATFORM/, SOVEREIGNTIES/ contain tracked .gitkeep placeholders at baseline. docs/, openapi/, contracts/ carry actual plans and interface descriptions.|PLANNED areas. Names alone identify no deployable cognition or capability.|

## Runtime boundaries and persistence

Portal index.ts branches through gatewayApi, telemetry, console/legacy, kernel and routes/api.ts. The latter delegates workflows, research, projects, registry, simulation, sports, security, seller review, substrate and universe to their handlers. services/api-gateway is injected into this Worker, not evidence of an independent gateway deployment. Staff credentials or issued sessions and role guards protect staff actions; separately scoped automation and customer identities have different purposes. The Governor command grammar previews and confirms writes; a chat response cannot itself grant a capability.

D1 migrations in apps/worker/d1/migrations (51) define staff sessions, conversation messages/nodes, governance events, ICVs, assignments/results, project leases, sports observations/predictions and commerce state. Customer payments has separate migrations. Durable Objects isolate microkernel, product factory, spatial sessions and quota/reader state. Periodic index.ts work includes recovery, intelligence capture, compensation, escalations, sports ingestion and factory runs; both Portal and Marketplace schedules are paused in version control. Passing a handler test does not demonstrate timers or providers running.

## Worker entry points and declared bindings

Top-level configuration only. Optional Env interfaces, secret references and staging overrides are not evidence of bound production services. For example the Workers AI REST inference path requires CLOUDFLARE_API_TOKEN even where AI is declared; web search may use BEEMAX_WEB_SEARCH or configured Exa. Preserve credentials outside source.

| Wrangler config | Entrypoint | Top-level bindings |
|---|---|---|
| wrangler.beemax-model.toml | apps/worker/src/beemax-model-gateway.ts | — |
| wrangler.beemax-web.toml | apps/worker/src/bemax-web-gateway.ts | `WEB_DOMAIN_READER`, `BROWSER` |
| wrangler.customer-identity.toml | apps/customer-identity/src/index.ts | — |
| wrangler.customer-payments.toml | apps/customer-payments/src/index.ts | `DB` |
| wrangler.exa-search.toml | apps/worker/src/exa-web-gateway.ts | `EXA_SEARCH_QUOTA` |
| wrangler.marketplace.toml | apps/worker/src/marketplace-worker.ts | `SPORTS_API`, `DB`, `ASSETS` |
| wrangler.project-icv.toml | apps/worker/src/project-icv-gateway.ts | `DB` |
| wrangler.research-source.toml | apps/worker/src/research-source-gateway.ts | `WEB_DOMAIN_READER`, `BROWSER` |
| wrangler.toml | apps/worker/src/index.ts | `DB`, `MICROKERNEL_ACTOR`, `FACTORY_ACTOR`, `INSTANT_SPACE`, `EXA_SEARCH_QUOTA`, `WEB_DOMAIN_READER`, `RESEARCH_READER_QUOTA`, `AI`, `BROWSER`, `ASSETS` |

## Verification ledger

Ubuntu 26.04.1; Node 24.21.0, npm 11.19.0, baseline lockfile installed with npm ci --include=dev --no-audit --no-fund. Commands below ran from repository root. Vitest uses local Miniflare migrations and synthetic identities; remoteBindings false. Nothing deployed.

| Command | Result |
|---|---|
| `npm test` | PASS · 89 files / 494 tests; then 14 files / 66 MAX-CORE tests. Includes migration/rollback, staff RBAC, workflows, research, project, seller, synthetic commerce and provider fixtures. |
| `npm run typecheck` | PASS · All five workspaces completed. |
| `npm run build` | PASS · Both Vite applications built; chunk-size warnings. |
| `npm run openapi:lint` | PASS · Governance metadata validated for 91 operations; Spectral 15 warnings, zero errors. |
| `npm run test -w @max/marketplace` | PASS · 2 files / 23 tests. |
| `npm run build -w max-core` | PASS · Core emitted TypeScript package. |
| `npm run openapi:test-rules` | PASS · RBAC OpenAPI fixture checks completed. |
| `npm run openapi:runtime` | PASS · Runtime description bundled and linted. |
| `npx --no-install wrangler deploy --dry-run --config wrangler.beemax-model.toml` | PASS · bundle only |
| `npx --no-install wrangler deploy --dry-run --config wrangler.beemax-web.toml` | PASS · bundle only |
| `npx --no-install wrangler deploy --dry-run --config wrangler.customer-identity.toml` | PASS · bundle only |
| `npx --no-install wrangler deploy --dry-run --config wrangler.customer-payments.toml` | PASS · bundle only |
| `npx --no-install wrangler deploy --dry-run --config wrangler.exa-search.toml` | PASS · bundle only |
| `npx --no-install wrangler deploy --dry-run --config wrangler.marketplace.toml` | PASS · bundle only |
| `npx --no-install wrangler deploy --dry-run --config wrangler.project-icv.toml` | PASS · bundle only |
| `npx --no-install wrangler deploy --dry-run --config wrangler.research-source.toml` | PASS · bundle only |
| `npx --no-install wrangler deploy --dry-run --config wrangler.toml` | PASS · bundle only |

* Local Wrangler: npm run db:migrate:local; npm run dev:worker -- --local --var ENV:development --var ENVIRONMENT:development; GET /health returned 200. Marketplace migration attempt overlapped Portal's local DB migration and hit a duplicate migration/internal error. After Portal completed, npx wrangler d1 migrations apply DB --local --config wrangler.marketplace.toml succeeded, then npm run dev:marketplace-api and GET /api/products returned 200 with zero items.
* npm run dev:pages and npm run dev:marketplace; shared Chromium rendered BEEMAX Console, standalone HUD and local MAX-CHESS board. Observed error state with Portal API offline. This was not an authenticated production smoke test.
* Python 3.12: /tmp/wp-model/bin/python -m pytest services/beemax-model/tests/test_pipeline.py services/beemax-model/tests/test_training_contracts.py — first collection blocked by missing httpx; after installing the declared serve extra, **7 passed**, one dependency deprecation warning. This verifies offline contracts, not model performance.
* .github/workflows contains the active TypeScript, OpenAPI, MAX-CORE, Marketplace, Cloudflare and runtime e2e definitions. github/workflows has similarly named release and deployment recipes outside Actions discovery. Neither directory proves a hosted run. tests/playwright targets both frontends with separate configs; those standalone browser suites were not executed in the requested shared Preview session.

## Not verified

No production or staging deployment, tenant credentials, paid receipt, actual download issuer, live sports feed, licensed model checkpoint, real training run, unattended scheduled recovery, accessibility certification, sustained load or autonomous cognitive improvement. Mocked outcomes cannot fill these gaps. No repository code, routes, permissions, deployment settings or schemas changed.

## Supporting audits

- [Max Cognitive Architecture Audit](MAX-COGNITIVE-ARCHITECTURE-AUDIT.md)
- [Beemax Module Integration Map](BEEMAX-MODULE-INTEGRATION-MAP.md)
- [Icvs Icv Capability Audit](ICVS-ICV-CAPABILITY-AUDIT.md)
- [Max Core Integration Map](MAX-CORE-INTEGRATION-MAP.md)
- [Portal Os1 Ui Component Audit](PORTAL-OS1-UI-COMPONENT-AUDIT.md)
- [Marketplace Application Integration Audit](MARKETPLACE-APPLICATION-INTEGRATION-AUDIT.md)
- [Max Technical Debt And Gaps](MAX-TECHNICAL-DEBT-AND-GAPS.md)
- [Max Implementation Roadmap](MAX-IMPLEMENTATION-ROADMAP.md)

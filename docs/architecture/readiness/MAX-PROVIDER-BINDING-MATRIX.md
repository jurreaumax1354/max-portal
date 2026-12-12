<!-- coderabbit-ai-generated:v1 -->

# Provider Binding Matrix

WP002 · MAX-001 · source `6a7200c78187920e9ed74a0928be09f9b6ced10c`

## How to read the matrix

Declaration means a source contract/manifest exists. Configured and enabled describe only the **named environment in each cell**, not a deployed metadata dump. If no staging configuration is named, the staging setting is unknown or absent from source. Credential availability is independent of a variable name or credentialConfigured flag. Tests described as local used fixtures. Unknown means not attested; none of the production services were exercised.

| Service | Declared | Configured (source) | Enabled / gate | Credential available (hosted) | Successfully tested | Operational in staging | Operational in production |
|---|---|---|---|---|---|---|---|
| Marketplace storefront/catalogue | Worker + ASSETS + DB | Named staging config | Serving public GET | Public read: N/A | 8 hosted GETs; local customer fixture | Yes: public endpoints only | Unknown |
| Staff Portal / ASSETS / session | Worker + DB + ASSETS | Default only | Default production mode; staging unknown | Unknown | Local WP001 | Unknown | Unknown |
| Workers AI chat / AI binding | Native AI + REST adapter | Default REST model and zero-budget vars; no Portal staging block | Default selects workers-ai; gate needs account/token | Unknown | Local mock success, failure and missing credential | Unknown | Unknown |
| Owned BEEMAX_MODEL | Env interface + model gateway | Private Worker exists; caller binding absent | Conditional on provider config, private origin and token | Unknown | WP001 gateway fixtures | Unknown | Unknown |
| OpenAI inference via INTELLIGENCE_GATEWAY | Provider type + optional gateway | No gateway binding or provider list in root manifest | Requires enabled list entry, credentials, capabilities and budget | Unknown (gateway-owned) | No hosted test; generic router tests only | Unknown | Unknown |
| Gemini inference via INTELLIGENCE_GATEWAY | Provider type + optional gateway | No gateway binding or provider list in root manifest | Requires enabled list entry, credentials, capabilities and budget | Unknown (gateway-owned) | No hosted test; generic router tests only | Unknown | Unknown |
| Claude inference via INTELLIGENCE_GATEWAY | Provider type + optional gateway | No gateway binding or provider list in root manifest | Requires enabled list entry, credentials, capabilities and budget | Unknown (gateway-owned) | No hosted test; generic router tests only | Unknown | Unknown |
| local inference via INTELLIGENCE_GATEWAY | Provider type + optional gateway | No gateway binding or provider list in root manifest | Requires enabled list entry, credentials, capabilities and budget | Unknown (gateway-owned) | No hosted test; generic router tests only | Unknown | Unknown |
| Embedding / vector index | EmbeddingProvider + optional VectorSearch | No embedder injected in chat route | Not enabled on traced chat route | Unknown; fixture needs none | Local synthetic embedding/index (2 cases) | Unknown | Unknown |
| Brave / BEEMAX_WEB_SEARCH | Private Worker + optional service | Caller binding absent | Requires private binding and Brave key | Unknown | WP001 gateway fixtures | Unknown | Unknown |
| Exa / EXA_SEARCH_QUOTA | Private and embedded; quota DO | Portal default flag + DO | Flag true in default; usable only with key/quota | Unknown | WP001 Exa suite | Unknown | Unknown |
| BROWSER / WEB_DOMAIN_READER | Portal, private web and research configs | Native browser + per-host reader DO | Conditional on allowed domain, bindings and source policy | Managed binding, account access unknown | WP001 domain-reader suite | Unknown | Unknown |
| RESEARCH_SOURCE / RESEARCH_READER_QUOTA / research-icv | Private service or embedded reader | Default quota DO; source binding absent | Production research and embedded source false, daily limit 0 | Staff session and source authority unknown | Local fixture for research + three project ICVs | Unknown | Unknown |
| PROJECT_ICV_EXECUTOR: analysis, writing, review | Private service or embedded executor | Embedded default flags; private binding absent | Conditional on active registration, provider, approved session and budget | Unknown | Local connected-project fixture | Unknown | Unknown |
| ICVS_EXECUTOR | Optional Fetcher in Worker | No manifest binding | Conditional; no staged executor established | Unknown | No hosted receipt | Unknown | Unknown |
| ICVS_PUBLISHER | Optional Fetcher in Worker | No manifest binding | Conditional; no staged executor established | Unknown | No hosted receipt | Unknown | Unknown |
| ICVS_COMPENSATOR | Optional Fetcher in Worker | No manifest binding | Conditional; no staged executor established | Unknown | No hosted receipt | Unknown | Unknown |
| MICROKERNEL_ACTOR | Durable Object | Default Portal binding; staging Marketplace class export only | Default addressable in config; instance activity unknown | Managed; no separate provider token established | No hosted test | Unknown | Unknown |
| INSTANT_SPACE | Durable Object | Default Portal binding; staging Marketplace class export only | Default addressable in config; instance activity unknown | Managed; no separate provider token established | No hosted test | Unknown | Unknown |
| FACTORY_ACTOR | Durable Object | Default Portal binding; staging Marketplace class export only | Default addressable in config; instance activity unknown | Managed; no separate provider token established | No hosted test | Unknown | Unknown |
| SPORTS_API telemetry | Private service binding | Staging and prod both target max-portal | GET proxy requires service token | Unknown | Local success, absent service/token and exception | Unknown | Unknown |
| NFL/NBA/MLB/NHL ingestion | Optional feed URL per league | No feed URLs declared | Skip unset feeds; cron paused | Feed access unknown | No hosted feed test | Unknown | Unknown |
| Cloudflare Stream | Optional account/video/token config | No Stream vars declared | Conditional on configuration and staff role | Unknown | WP001 stream tests | Unknown | Unknown |
| CUSTOMER_IDENTITY / OIDC | Optional service + private Worker | No caller binding; placeholder issuer/client; check callback origin | Conditional on provider and redirect registration | Unknown | Local synthetic OIDC boundary | Unknown | Unknown |
| PAYMENTS / Stripe test | Optional service + private Worker | No caller binding; placeholder payment DB ID | Requires test secret and matching staging origin; actual funds excluded | Unknown | Local synthetic order and settlement | Unknown | Unknown |
| DOWNLOADS / signed grants | Optional service + HMAC | No issuer binding in store manifest | Requires active entitlement, secret and trusted issuer | Unknown | Local synthetic entitlement/refund/download | Unknown | Unknown |
| D1 / DB | Portal/store/project/payments manifests | Different targets, see readiness report | Public catalogue responds; other services unknown | Managed runtime bindings; control-plane access absent here | Local migration name match and fixture tests | Public catalogue query only; exact database not attested | Unknown |

## All Wrangler targets

Only bindings explicitly listed in each section appear here. Staging exports preserve DO class names; they are not service bindings. Asset routing may work without application code reading env.ASSETS directly. The native AI declaration does not supply the REST token required by the traced chat provider.

| Manifest / section | Worker | Entrypoint | Bindings → target | Configured variable names only |
|---|---|---|---|---|
| wrangler.beemax-model.toml / default | beemax-model-adapter | apps/worker/src/beemax-model-gateway.ts | — | — |
| wrangler.beemax-web.toml / default | beemax-web-search | apps/worker/src/bemax-web-gateway.ts | `browser → BROWSER`, `WEB_DOMAIN_READER → WebDomainReader` | — |
| wrangler.customer-identity.toml / default | customer-identity | apps/customer-identity/src/index.ts | — | `MARKETPLACE_ORIGIN`, `OIDC_CLIENT_ID`, `OIDC_ISSUER` |
| wrangler.customer-payments.toml / default | customer-payments-test | apps/customer-payments/src/index.ts | `DB → customer-payments-test` | `MARKETPLACE_ORIGIN` |
| wrangler.exa-search.toml / default | beemax-exa-search | apps/worker/src/exa-web-gateway.ts | `EXA_SEARCH_QUOTA → ExaSearchQuota` | — |
| wrangler.marketplace.toml / default | marketplace | apps/worker/src/marketplace-worker.ts | `assets → ASSETS`, `SPORTS_API → max-portal`, `DB → portal-os1-production4-db` | `ALLOWED_ORIGINS`, `ENVIRONMENT`, `MARKETPLACE_ORIGIN` |
| wrangler.marketplace.toml / staging | marketplace-worker-staging2 | apps/worker/src/marketplace-worker.ts | `SPORTS_API → max-portal`, `DB → portal--staging-db` | `ALLOWED_ORIGINS`, `ENVIRONMENT`, `MARKETPLACE_ORIGIN` |
| wrangler.project-icv.toml / default | portal-project-icv-executor | apps/worker/src/project-icv-gateway.ts | `DB → portal-os1-production1-db` | `BEEMAX_DAILY_FREE_NEURON_LIMIT`, `BEEMAX_MAX_BILLED_USD`, `BEEMAX_REASONING_MODEL`, `BEEMAX_REASONING_PROVIDER`, `ENV`, `ENVIRONMENT` |
| wrangler.research-source.toml / default | beemax-research-source | apps/worker/src/research-source-gateway.ts | `browser → BROWSER`, `WEB_DOMAIN_READER → WebDomainReader` | — |
| wrangler.toml / default | max-portal | apps/worker/src/index.ts | `ai → AI`, `browser → BROWSER`, `assets → ASSETS`, `DB → portal-os1-production4-db`, `MICROKERNEL_ACTOR → MicrokernelProcessActor`, `FACTORY_ACTOR → ProductFactoryActor`, `INSTANT_SPACE → InstantSpaceDurableObject`, `EXA_SEARCH_QUOTA → ExaSearchQuota`, `WEB_DOMAIN_READER → WebDomainReader`, `RESEARCH_READER_QUOTA → ResearchReaderQuota` | `ALLOWED_ORIGINS`, `BEEMAX_DAILY_FREE_NEURON_LIMIT`, `BEEMAX_HIDE_COST_ESTIMATES_IN_UI`, `BEEMAX_MAX_BILLED_USD`, `BEEMAX_REASONING_MODEL`, `BEEMAX_REASONING_PROVIDER`, `CLOUDFLARE_ACCOUNT_ID`, `ENV`, `ENVIRONMENT`, `EXA_SEARCH_ENABLED`, `ICVS_ENABLED`, `MAX_PROCESS_HEAP_BYTES`, `PROJECT_ICV_EMBEDDED_ENABLED`, `PROJECT_ICV_EXECUTOR_ENABLED`, `PROJECT_ORCHESTRATION_ENABLED`, `RESEARCH_READER_DAILY_LIMIT`, `RESEARCH_RUNTIME_ENABLED`, `RESEARCH_SOURCE_EMBEDDED_ENABLED` |

## Credential and dependency ownership

Cloudflare deploy/D1 metadata credentials are distinct from Worker runtime bindings. Logical owners: staff security for Governor/bootstrap, JWT, automation credentials and cursor signing; inference operator for Workers AI REST and model adapter credentials; search operator for Brave/Exa; identity operator for OIDC secret; payments operator for Stripe test credentials; delivery operator for signing and storage grants; sports/stream operators for service tokens. Named individuals, account scopes, rotation and hosted secret presence are unknown. CI references account ID and API token secret names; references do not prove provisioning. Do not use a deployment token as a provider token.

The OpenAI-compatible embedding implementation accepts an API key through its constructor. The route in apps/worker/src/routes/bemax-runtime.ts builds MemoryRetrievalService without vector search and its embed method throws. A configured chat model does not enable paid embeddings. Project registration selects only research/analysis/writing/review targets in icvs/capability-resolver.ts; names in registries/icvs/index.json do not confer executable handlers.

## Source consumer index

Direct env property reads in the audited Worker/customer/service TypeScript sources (one representative path per name). This includes configuration knobs as well as secrets. No values are reproduced.

| Name | Representative consumer |
|---|---|
| ALLOWED_ORIGINS | apps/worker/src/index.ts |
| AUTOMATION_CREDENTIALS | apps/worker/src/access.ts |
| BEEMAX_DAILY_FREE_NEURON_LIMIT | apps/worker/src/providers.ts |
| BEEMAX_MAX_BILLED_USD | apps/worker/src/providers.ts |
| BEEMAX_MODEL | apps/worker/src/providers.ts |
| BEEMAX_MODEL_ORIGIN | apps/worker/src/beemax-model-gateway.ts |
| BEEMAX_MODEL_TOKEN | apps/worker/src/beemax-model-gateway.ts |
| BEEMAX_POLICY_VERSION | apps/worker/src/bemax/providers/workers-ai-inference.ts |
| BEEMAX_REASONING_MODEL | apps/worker/src/providers.ts |
| BEEMAX_REASONING_PROVIDER | apps/worker/src/providers.ts |
| BEEMAX_WEB_SEARCH | apps/worker/src/bemax/web/search.ts |
| BRAVE_SEARCH_API_KEY | apps/worker/src/bemax-web-gateway.ts |
| BROWSER | apps/worker/src/bemax-web-gateway.ts |
| CF_STREAM_ACCOUNT_ID | apps/worker/src/stream.ts |
| CF_STREAM_API_TOKEN | apps/worker/src/stream.ts |
| CF_STREAM_CUSTOMER_CODE | apps/worker/src/stream.ts |
| CF_STREAM_VIDEO_UID | apps/worker/src/stream.ts |
| CLOUDFLARE_ACCOUNT_ID | apps/worker/src/providers.ts |
| CLOUDFLARE_API_TOKEN | apps/worker/src/providers.ts |
| CUSTOMER_IDENTITY | apps/worker/src/customer-auth.ts |
| DB | apps/worker/src/audit.ts |
| DEPARTMENT_CAPACITY | apps/worker/src/operations.ts |
| DOWNLOADS | apps/worker/src/marketplace.ts |
| DOWNLOADS_SECRET | apps/worker/src/marketplace-worker.ts |
| ENV | apps/worker/src/index.ts |
| ENVIRONMENT | apps/worker/src/index.ts |
| EXA_API_KEY | apps/worker/src/exa-web-gateway.ts |
| EXA_MONTHLY_SEARCH_LIMIT | apps/worker/src/exa-web-gateway.ts |
| EXA_SEARCH_ENABLED | apps/worker/src/exa-web-gateway.ts |
| EXA_SEARCH_QUOTA | apps/worker/src/exa-web-gateway.ts |
| FACTORY_ACTOR | apps/worker/src/index.ts |
| GOVERNOR_API_TOKEN | apps/worker/src/access.ts |
| ICVS_COMPENSATOR | apps/worker/src/execution.ts |
| ICVS_EXECUTION_SLOTS | apps/worker/src/factory.ts |
| ICVS_EXECUTOR | apps/worker/src/factory.ts |
| ICVS_PUBLISHER | apps/worker/src/factory.ts |
| INSTANT_SPACE | apps/worker/src/index.ts |
| INTELLIGENCE_GATEWAY | apps/worker/src/providers.ts |
| INTELLIGENCE_PROVIDERS | apps/worker/src/providers.ts |
| MARKETPLACE_ORIGIN | apps/worker/src/marketplace.ts |
| MARKETPLACE_SELLER_UPLOADS_ENABLED | apps/worker/src/marketplace-seller.ts |
| MICROKERNEL_ACTOR | apps/worker/src/kernel.ts |
| MLB_FEED_URL | apps/worker/src/scheduled.ts |
| NBA_FEED_URL | apps/worker/src/scheduled.ts |
| NFL_FEED_URL | apps/worker/src/scheduled.ts |
| NHL_FEED_URL | apps/worker/src/scheduled.ts |
| OIDC_CLIENT_ID | apps/customer-identity/src/index.ts |
| OIDC_CLIENT_SECRET | apps/customer-identity/src/index.ts |
| OIDC_ISSUER | apps/customer-identity/src/index.ts |
| PAYMENTS | apps/worker/src/marketplace.ts |
| PROJECT_ICV_ALLOW_BILLABLE_PROVIDER | apps/worker/src/project-icv-gateway.ts |
| PROJECT_ICV_EMBEDDED_ENABLED | apps/worker/src/embedded-project-icv.ts |
| PROJECT_ICV_EXECUTOR | apps/worker/src/routes/projects.ts |
| PROJECT_ICV_EXECUTOR_ENABLED | apps/worker/src/project-icv-gateway.ts |
| PROJECT_ICV_MODEL | apps/worker/src/project-icv-gateway.ts |
| PROJECT_ICV_PROVIDER_ID | apps/worker/src/project-icv-gateway.ts |
| PROJECT_ORCHESTRATION_ENABLED | apps/worker/src/index.ts |
| RESEARCH_EXECUTION_MODE | apps/worker/src/routes/workflows.ts |
| RESEARCH_READER_DAILY_LIMIT | apps/worker/src/research-reader-quota.ts |
| RESEARCH_READER_QUOTA | apps/worker/src/routes/research-runtime.ts |
| RESEARCH_RUNTIME_ENABLED | apps/worker/src/index.ts |
| RESEARCH_SOURCE | apps/worker/src/index.ts |
| RESEARCH_SOURCE_CATALOG | apps/worker/src/research-source-gateway.ts |
| RESEARCH_SOURCE_EMBEDDED_ENABLED | apps/worker/src/routes/research-runtime.ts |
| SPORTS_API | apps/worker/src/marketplace-worker.ts |
| SPORTS_TELEMETRY_TOKEN | apps/worker/src/marketplace-worker.ts |
| STAFF_CREDENTIALS | apps/worker/src/access.ts |
| STAFF_JWT_SECRET | apps/worker/src/staff-jwt.ts |
| STRIPE_SECRET_KEY | apps/customer-payments/src/index.ts |
| WEB_ALLOWED_DOMAINS | apps/worker/src/bemax-web-gateway.ts |
| WEB_DOMAIN_READER | apps/worker/src/bemax-web-gateway.ts |
| WORKFLOW_CURSOR_SIGNING_KEY | apps/worker/src/routes/security.ts |

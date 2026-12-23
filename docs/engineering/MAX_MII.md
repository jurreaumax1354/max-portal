<!-- coderabbit-ai-generated:v1 -->

# Run MAX MII in Portal-OS1

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:90858426c8bb16d81debe296887f5b0f05caac1c151d09c692e6c4dbb55d4cc1 -->

In Mission Control → **MAX Instantaneous Instantiation**, enter a command such as `MAX-GEOS BANG`. **Run MII** resolves the target on the Worker, checks dependencies once, continues wherever checks are independent and records the outcome. The suffix is case insensitive; existing bare commands still work. The separate BEEMAX command bar continues to preview ordinary routes.

The catalog combines declared modules, domains and infrastructure, source-backed profiles, ICV declarations, the report workflow definition and domain-qualified services such as `MAX-SPORTS:analytics BANG`. Exact runtime IDs use the corresponding kind prefix: `PROJECT:`, `WORKFLOW:`, `ICV:`, `CAPABILITY:`, `DIVISION:` or `PRODUCT:`. Suggestions show up to 12 visible records per runtime registry; older records remain accessible by exact ID. Project records retain existing requesting Governor scope; MII workflow lookup is limited to the creator.

For example, `MAX-SPORTS BANG` runs available local checks and records the declared but unregistered MAX-DATA dependency. `PROJECT:<id> BANG` reconciles the existing project lifecycle and leaves start and review under the project workflow’s authority. A retry with the same key replays its earlier receipt. After resolving a dependency, a new command checks the current state. An unavailable runtime registry never grants fallback access to a record.

<!-- /coderabbit-ai-generated:v1 -->

| Command | What runs | What remains |
| --- | --- | --- |
| `MAX-VIRTUAL` | Checks shared simulation and Portal project storage, then creates a private fictional proof world in loopback development or test. Open it in the existing World lab. | Broader virtual space integration and approval. |
| `MAX-SIM` or `simulation` | Exercises existing MAX-CORE physics and time transitions on a synthetic fixture and checks the scenario schema. | Durable domain scenarios and operational evidence. |
| `MAX-MARKETPLACE` | Checks Portal project, chess review and Marketplace commerce schema. Shows the recorded commercial priority. | Genuine WP003 evidence, physically isolated infrastructure and release authority. |
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:dee2f1ff6d5f261bb2e3565d14241aed490be5599a0fa725cd5efb3056ace97b -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:34bfcba2c4369008eda7c3b928f8d600a746982263afb8a8a6efa9fae4915ba0 -->

**`MAX-GEOS` or `geospatial intelligence`:** Runs and records a synthetic spatial supply and demand scenario through MAX-CORE after checking dependencies. The [reconstructed target](../architecture/MAX_GEOS.md) records the unverified canonical source, required contracts and outstanding evidence.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

## Maintain the execution references

The existing module index supplies declared identities. [MII policy](../../icvs/mii.ts) adds source references, known baselines, future-state acceptance criteria, dependencies and outstanding deltas where evidence is available. Unreconciled declarations remain blocked. Name matching is exact after trimming and case normalisation. Add aliases only when they identify a single declared space or capability.

The [Worker adapter](../../apps/worker/src/routes/mii.ts) maps named spaces to fixed checks and local actions. A command reconciles the selected target and its dependencies on demand. Update source and target references when implementation or approved requirements change. Prior receipts are historical observations; re-run the command for current observations. This does not scan Git repositories, install code or revisit receipts in the background. Architecture files, discovered metadata and a completed check never grant authority to invoke a provider or publish a release.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:68f942a9c47d01431c6c98de224524387b393e7524bbefebe1ae56762fdded9b -->

### One transformation lifecycle

Named commands and explicit SOURCE/TARGET pairs enter the [same MII lifecycle](../../apps/worker/src/mii-lifecycle.ts). The named command selects a frozen pair from the existing registry and identifies supplied declarations as unverified. MII reconciles both inputs, records one owner-scoped invocation before dispatch, executes its dependency graph and checkpoints outcomes under that ID. The named-command receipt remains a compatibility view of the same invocation. An idempotency key belongs to one input across both interfaces.

Mission Control’s shared execution history shows named runs, explicit snapshots and historical named receipts. Historical receipts stay readable without inventing missing snapshots. Open a current run by ID or resume unfinished work without creating another invocation. A repeated named command with the same key returns the original receipt after it completes. World creation is owner-scoped and idempotent, and the existing World lab quota still applies.

MAX spaces and external environments are targets of MII. Target registries, adapters, ICV workflows and domain services supply declarations, execute bounded operations or return evidence. Those components do not own an independent SOURCE-to-TARGET lifecycle. MII does not treat a target registration, diagram or adapter as permission to contact an external system or release a commercial offering.

<!-- /coderabbit-ai-generated:v1 -->

## Disposable preview

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a8639d236cd44137e45aa6bb7d549996ce6ef81fa610d57f6ca78e03742a4000 -->

From the repository root, start `node scripts/marketplace-local.mjs portal`, then `npm run dev:pages` and open `http://localhost:5173/portal/mission-control`. This preview uses in-memory D1 and denies outbound requests. Its fake staff session and demo worlds are local only.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:7d43cac41ce54df376f1800b471c3c71e378b541f291332e3793947c9b1f8bad -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e7420a0123853da6c5ca57c8b4ccf5e7d1c51e59d9685616dff7464ed3434845 -->

### Marketplace environment (WP002 through WP004)

Open the snapshot form and choose **Load MAX-MARKETPLACE environment**. Review the pinned baseline and target. Select local writes to install the internal Marketplace schema and run a synthetic customer session in one invocation. Without consent, read-only Portal checks still run. Resume with consent in the same local preview to finish the remaining authorised checks. A service restart discards both disposable databases and their histories. Export the receipt before shutdown.

The local launcher binds a separate customer Worker and an empty, independent D1 database. Only the Portal entry point listens on the preview port. The installer accepts only the fixed schema write and applies repository migrations to that disposable store. It never consumes snapshot SQL, provider URLs, production configuration, Portal sessions or seed listings. The synthetic exchange is internal to this fixture. Staff endpoints, provider execution, checkout and publication are outside the adapter contract.

Only a Governor in a loopback development/test Worker can submit or resume. The Worker matches the parsed Marketplace pair against the registered version before creating a run. Changing a requirement, authority, scope, or dependency requires a reviewed profile revision. General snapshots remain available to other registered operations. Inputs are references and declarations; observed source claims are not runtime proof. Resolve conflicting observed states in a new snapshot. The existing MII journal keeps a single successful checkpoint per requirement; ongoing attempts and older observations remain available. A storage retry reuses the installed schema.

The original 17 requirements assess the local environment and show the wider commercial and operational gaps. Passing schema probes for an origin does not import its products. Existing owner-scoped project review and private WP003 intake remain the only paths here for reviewed outputs. Genuine qualification, Founder release, publication, provider activation and hosted isolation are distinct external boundaries. A blocked authority entry never authorises its own execution on resume.

Run `node --test tests/integration/mii-marketplace.mjs` from the repository root for the isolated interruption and recovery test.

#### Supply, review and delivery (WP003)

The 23-requirement WP003 pair remains supported by JSON import. Existing WP002 pairs and history remain supported. The six additional checks operate on two synthetic packages, a rights boundary, a delivery drill, an enquiry schema probe and read-only inspection of the repository’s Wrangler binding declarations. The local readiness service reads only the two fixed configuration files and returns booleans, never credentials. This cannot establish what is hosted. Production database separation, staging isolation, provider agreements and service inventory, cancellation, booking, beneficiary and settlement authority still require separate evidence.

For actual private intake use the general snapshot form with a reviewed-project prerequisite for each registered origin and a commercial-intake requirement in exactly that scope. Set ref to the offering ID, outputKind to its type and supply to the reference contract in openapi/schemas/mii-snapshots.yaml. Use a version and the output ID and SHA-256 of the stored payload bytes from that actor’s approved project. Each gate can reference one same-origin reviewed output. Different bytes, foreign references and unregistered origins are rejected. Never submit original records, credentials or private payloads. Identity is scoped by environment, origin, offering, version and digest. A changed artifact or changed terms require a fresh assessment. The signed-in Governor sees references in owner-scoped history; no intake writes a listing, release or Factory registration.

Territory, use, delivery method, channel and validity interval (UTC epoch milliseconds, inclusive start and exclusive end) are restrictions, not permissions. Review decisions require custodian authentication outside the snapshot, a live matching grant and qualification, an independent reviewer and a matching evidence digest. A scoped review is bound to the origin, offering, producer, package, terms, gate and evidence. The preview has no custodian adapter, and cannot authenticate supplied decisions. Review status never replaces the nine WP003 gates, current publication evidence or the Founder’s artifact-specific release decision. Later stages remain held. The existing journal retains assessment attempts and successful local proofs; use a fresh run after evidence changes.

The delivery drill uses only the in-memory entitlement rehearsal and synthetic data. Each package audit records pre-entitlement denial, restricted channel, wrong customer, corrupt bytes, verified retry and post-revocation denial in that order, followed by synthetic origin attribution. No actual purchase, charge, transfer, payout or customer delivery occurs.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c189f14404b7caf54a6c37911c34362815ffce755a5848e785d29546f0913aa3 -->

#### Authority acquisition (WP004)

The WP004 24-requirement profile remains available by JSON import. Its last technical proof checks the request definitions and prerequisites. The Academy scope is a private draft reference, not a grant or an assertion of title. Separate reviewed-project commercial intakes with valid supply metadata receive their own packets; in-memory Games and Media demonstrations do not create candidates. All authority history uses the existing MII owner and run. Never send protected documents, customer details, credentials, original content or signing keys.

Open **Authority and evidence** after running. Each row identifies its purpose, responsible issuer role, dependencies and current revision. Read the same data using the existing Governor GET /api/mii/snapshots?run=ID. The packet scope binds the owner, run, both input digests, origin, environment, candidate, version, artifact, source and producer. The request ID selects the exact requirement, or one step of one gate. Responses to other runs or other origins cannot be transplanted.

Trust is external to operator input. With no authorised catalogue the engine only prepares requests. For an authorised local installation only, the launcher accepts MII_PUBLIC_PIN_FILE, a fixed private path outside the checkout to a JSON array of rehearsal pins (synthetic=true only from WP005 onwards). It is re-read on each authority operation. The Worker test binding MII_AUTHORITY_KEYS accepts the same JSON string. Pin fields: scope, request, issuer, role (issuerRole), publicKey (base64 raw Ed25519 public key), from, until (UTC epoch milliseconds), revoked and synthetic (booleans). Exactly one matching pin is required. The catalogue must be independently maintained and write-protected against submitters. Verifying an issuer’s real identity, mandate and private key custody is an external prerequisite. Use distinct identities and keys. Never install fixture keys for real decisions.

The delegation issuer and reviewer each require a pin with qualification containing reviewer ID (reviewer), role from the gate, ref, expiresAt and independent=true. This is an explicit qualification and conflict attestation by the trusted registry; a job title or the Governor session is insufficient. Independent screening must cover all contributors and beneficiaries beyond the identities visible to MII. Identify the custodian as custody subject, then the reviewer as delegation subject. Access and evidence must be signed by that custodian for the delegated subject and original source and digest; specify an approved read-only destination. The reviewing issuer and subject must match the delegate. Return a separate decision reference and reason code. Keep originals with their custodian; destination, retention and disclosure limits require an approved underlying instrument. MII authenticates the reference and digest claim, not unseen bytes.

Use the SignedResponse schema in openapi/schemas/mii-snapshots.yaml. All metadata references use opaque ASCII identifiers (letters, digits, colon, underscore, at sign, dot or hyphen), not URLs or free text. Set previous and parents exactly as displayed, preserving parent order. Sign UTF-8 bytes of the literal prefix max-mii-authority:v1: immediately followed by compact decision JSON with keys sorted lexicographically. Encode the detached signature as standard padded base64. Use a separate signing environment. Paste the envelope into Signed response with write consent, or POST resume, allowLocalWrites=true and response to the same snapshot endpoint. On conflict inspect current history; replay an identical signed response after interruption. A revoke references the previous accepted record with the same issuer and subject. Expired, withdrawn, replaced, untrusted or missing prerequisites prevent continued reliance. Re-read before relying on any observation.

The Founder panel accepts no approval by button or operator role. Reserved decisions require an explicitly pinned MAX-Founder issuer and founder role. Synthetic reserved decisions are rejected. No signed record executes a release, publication, provider call or deployment. Origin authority and Factory permission are distinct from registration. Contract records document readiness inputs, not operational service. Gate review remains separate from genuine WP003 verification and its current publication constraint. An accepted attestation does not remove a real-world blocker by itself.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:95054af43b9df8b0be63127789752651ca7d5f5f6fd69253b97b1d41ddb73889 -->

#### Trusted Marketplace intake (WP005)

The WP005 pair remains available. The Academy packet uses MAX-ACADEMY authority for this private draft; its lesson source remains MAX-CHESS. Historical WP004 packets retain their original scope. The four-origin table displays only records present in the current run; absent packets are not evidence of a missing project. A reviewed max-academy project has a private intake contract only. None of these interfaces gives MII an external executor.

Local pin files and MII_AUTHORITY_KEYS now authenticate synthetic responses only. Previously journaled decisions remain readable. To become eligible on a genuine path, an issuer must be enrolled out of band by the authorised registry operator. No client request registers a key. Never bind a test directory to the genuine service channel. The service bindings below are optional and absent in the disposable preview. Their deployment, registration, identity proofing and operational access require separate authorisation.

- MII_ISSUER_DIRECTORY: GET /issuers/{runId} returns an array of up to 512 Pin records. In addition to the WP004 fields, require synthetic=false, registration (opaque registry reference), origin, environment, offering, version and artifact (SHA-256) exactly matching the current scope. Use one mandate per issuer, request and scope. Return revoked=true or remove a mandate to stop reliance. Never enrol the same public key under different identities or mix test and genuine keys. For origin, Factory and Founder responses, subject is the exact offering, source is its source output ID and digest is its artifact SHA-256. The signed scope includes both snapshots, including declared terms and restrictions.
- MII_EVIDENCE: GET /evidence/{scope}/{gate}/{digest} returns one authorised, redacted Projection as UTF-8 JSON. The digest in custody, access, evidence and review decisions is the SHA-256 of the exact UTF-8 excerpt. Do not send protected originals. Projection.digest identifies the offering artifact, not the excerpt itself. A read requires the live origin, Factory, custody, access, evidence, delegation and review chain. Match source, custodian, approved destination and every term. Every excerpt must identify its commercial gate with the specific facts defined in icvs/mmos/verification.ts. Reference IDs are not independent proof of legal or market facts.
- MII_FACTORY_RECORDS: GET /factory/{scope} returns an independently maintained FactoryRecord for the approved release and listing. Only a current, non-synthetic published mapping matching the offering, operation, owner, creator, version, digest, release, price and currency can support WP003. No grant can publish a listing. The private Academy draft is excluded from this final verification path.

These are private Worker service contracts using the fixed internal origin https://mii.internal, never arbitrary network URLs. Missing bindings, timeouts, redirects, mismatched records and invalid responses cannot verify a gate. Read current state using the owner-scoped run endpoint or resume with signed responses. Trust and evidence are checked again on inspection; refreshing the run is necessary to observe expiry, withdrawal and supersession. Decisions and immutable terminal technical proofs are kept separately from live authorizations. A signed rejection or revocation remains visible in the owner journal. Replace changed prerequisite references before obtaining new dependent decisions. Receipt exports are point-in-time observations, not reusable grants.

The result includes scoped issuer registration metadata and key fingerprints, signed response history, current authenticated decision references, per-request resolution and next action, and per-gate verification with reasons. This overlay never changes a prior technical proof or automatically activates a commercial operation. Service operators remain responsible for authentic issuer enrolment, approved record preparation, revocation notification and safe custody.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:1f6bd6a186f52c5d7282fe86e073ae6162b87440d030d86067a3e4eff0d0df4b -->

#### Operational source onboarding (WP006)

The WP006 pair remains available. Existing pairs still validate. Binding presence alone no longer enables WP005 reads: an operator must install independently attested, scoped registrations. No registration or network address is accepted from the browser. Begin with the owner-scoped run and exact packet scope; it commits to both snapshots, run, owner and candidate. Changing origin, environment, version, artifact or invocation requires fresh authorisation.

1. The authorised installation operator configures private Worker service bindings on the three WP005 names. Services must admit only the approved calling Worker, validate the registration and scope against their own current policy on every read, and restrict outputs to authorised references or minimal projections. Do not expose these services publicly. No credentials, signing keys or protected originals belong in MII input, logs or receipts.
2. Independent administrators configure MII_SOURCE_ROOTS as a JSON array of {id, role, boundary, scope, publicKey, from, until, revoked, synthetic}. Roles verify and approve need distinct identities and raw Ed25519 public keys (canonical padded standard base64), different from the service key. Use UTC epoch milliseconds, one current entry per role/id/scope/boundary. The verifier must be independent of the owner, custodian and service. Verify administrative identity, key custody, mandate and permitted data out of band. Never promote test roots to genuine trust.
3. MII_SOURCE_REGISTRATIONS is a JSON array of {record, verifier, approver, verified, approved}. Use SourceRecord in icvs/mmos/sources.ts: exact boundary, scope, source ID, owner, custodian, origin, environment, offering, version, artifact digest, method service-binding-ed25519-v1, publicKey, permissions, from, until, registration, verification and approval references, synthetic, suspended and revoked. Use opaque identifiers only. The last two signature fields on the envelope are base64 signatures by the respective roots of UTF-8 prefix mii-source:verify: or mii-source:approve: followed by compact record JSON with lexicographically sorted keys and original array order. Both mandates must span the registration and have matching synthetic flags. Use discover plus issuers and each permitted request ID for the directory, discover plus exact gate names for evidence, discover plus factory for registration comparison. Evidence registrations may divide gates among custodians; overlapping scopes fail closed. Install one record for each other boundary. Maximum 256 entries per configuration array.
4. On authorised run inspection or resume the Worker challenges GET /ready and expects {source, boundary, synthetic, active:true} plus the WP007 scope fields below. Every GET uses X-MII-Challenge (fresh UUID), X-MII-Registration and X-MII-Scope. Return HTTP 200, at most 128 KiB UTF-8 JSON and X-MII-Signature (padded base64 Ed25519 over compact UTF-8 JSON array ["mii-source:v1",boundary,source,registration,scope,path,challenge,sha256]). Path excludes leading slash; lowercase SHA-256 covers the exact UTF-8 response. No redirects. Five-second timeout per fetch; retry via owner refresh/resume. Synthetic service data is discarded after transport checks. Signed issuer decisions still enter via the WP004 response channel. No unsolicited outreach or write to any source occurs.
5. Require revision and provenance IDs and revoked, withdrawn and superseded all false on projections and independent Factory records. Factory reads require accepted origin and Factory decisions. Check environment, registered=true, effectiveAt, observedAt, expiresAt, releaseAuthority=MAX-Founder and exact candidate binding. A registration match alone never confirms publication: releaseAuthorized, distributionAuthorized and published must be explicitly true alongside current Founder decisions, independently reviewed evidence and the WP003 mapping checks. Do not project protected excerpts before all WP005 access and review prerequisites. Preserve authorised originals at source. The service must return current revisions only and withdraw superseded records immediately.
6. Suspend or revoke a registration, revoke a root, withdraw a mandate or disable the private binding to stop reliance. Reload the run to reassess; no polling or background activation. Replace obsolete records atomically. The existing access audit stores changes in scoped observations including digests and decision references, not raw service bodies. The latest 20 changes are returned on inspection. Request verification concerns its own decision or excerpt only. Check the separate gate assessment. Historical receipts cannot authorise future work.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e325765f02f646dd22317e22b1015683db2d096033a85ca2dc932736b451b23b -->

#### Resolving genuine inputs (WP007)

Load the Marketplace pair in Mission Control, validate, inspect the owner run, then select the scoped candidate. The Worker derives mii.inputs.v1 from the existing requests and source receipts on every inspection and resume. Use candidate.scope, never an offering title, to associate records. It commits to the authenticated staff owner, invocation, both snapshots, origin, environment, artifact and candidate. The other origin manifests describe required input types, not enrolments. Factory and Marketplace are independent counterparties; neither inherits the originating project's mandate.

**Onboard a source.** Follow the WP006 installation protocol above. Use private Worker bindings by name as the only service references. Use the existing environment's approved secret store for protected binding configuration; inject MII_SOURCE_ROOTS and MII_SOURCE_REGISTRATIONS from separately administered configuration. Neither accepts private signing keys. Limit each registration to its actual subset of the permissions listed in inputs.bindings. The directory must include the exact request IDs, evidence services the permitted gate IDs. Never submit endpoint addresses, keys, credentials or protected originals in snapshots, decisions or UI. No endpoint or permission is provisioned by this feature.

**Compatibility change:** GET /ready must now also sign origin, environment, offering, version, artifact and the exact permissions array from its current policy. Scope mismatches leave activation pending. The nine stages show identity submission, independent verification, signed mandate, permission, private binding presence, endpoint authentication, scope check, activation and on-demand revalidation. Monitoring means revalidation on each inspection or resume, not background traffic. Synthetic stages are labelled rehearsal. Failures stop downstream activation. Use sourceHistory for changes, not past success as a permission.

**Receive and process.** Only a Governor owning this run may submit a signed reference under explicit write consent. The signatory, not the operator, needs the request-specific mandate. Use the WP004 SignedResponse contract above. Input IDs are request names within the packet scope. Copy exact parent hashes and previous revision from current inputs. To replace a conflicting decision, obtain a fresh authorised superseding envelope. Never paste a protected document. Original references, excerpt digests, role attestations and Factory decisions follow the signed channel; projections and current registration records are read exclusively through the approved private services. For each gate: attest custody, delegate independently, permit scoped access, attest the evidence reference, then record the independent review. The Worker reads the excerpt only after review and the origin and Factory decisions. This order prevents a dependency cycle. The release, distribution and publication decisions remain Founder-only.

**Recover.** A structurally valid envelope for a known scope and request has a fingerprint receipt. Unknown issuers are quarantined without saving the supplied contents. Known envelopes go under review; invalid or stale ones are rejected. A verified intake event authenticates the decision only; the current journal projection governs whether it is still usable. Synthetic input has a separate outcome. Use Refresh source and submission status after errors. Resubmit the identical signed envelope after interrupted intake or after fixing missing trust; if its parents changed, obtain an authorised replacement. Successful append and verdict share one D1 batch, fenced by staff session and decision history generation. The latest 256 submission events and 20 source observations are shown; previous records stay in access_audit. Replays cannot issue new authority. No quarantined document is automatically executed.

**Continue.** The same graph validator checks target and request dependencies. Missing lists are transitive decision prerequisites; unlocks are immediate outgoing edges. Independent means no missing parent decision, not connection or permission. Gate obligations include related operational inputs for planning. They do not amend the WP003 evaluator. Inspect inputs.requirements for residual checks. Technical checkpoints remain immutable; external acceptance still needs verified facts and authority. WP007 alone has no hosted verifier. Service reservations and settlement still require independent operational verification. No automatic release, provider operation, or deployment occurs.

#### Runtime readiness (WP008)

Load the Marketplace pair. The existing hosting-boundary node now waits for the isolated customer check. With explicit local write consent the preview checks the repository Worker declarations, hashes the bundled Marketplace Worker and the configuration, queries the Portal audit database and performs four batches of four public catalogue reads. Reusing a checkpoint preserves that measurement. Start a fresh invocation for changed local code or configuration. The synthetic sample does not test provider limits, production traffic, payments or sustained load.

The machine contract is icvs/mmos/runtime.ts (mii.runtime.v1). Service resource floors and availability, RPO, RTO, saturation and latency thresholds are proposed pilot assumptions, not commitments. Development has no hosting authority. The isolated-test preview denies outbound traffic; production and staging require separate evidence. Production D1 sharing, a staging dependency on the production-named Portal service and missing private bindings must be resolved and independently tested before launch. The checked-in payment adapter accepts test keys only.

**Private evidence.** Follow WP006 and WP007. Add only runtime:staging or runtime:production to the appropriate MII_EVIDENCE registration with discovery. The operator cannot select a URL. The current infrastructure, isolation, agreements and support decisions must all name the same source, exact scoped offering, destination runtime:<environment> and SHA-256 of the same projection. Infrastructure, security and provider issuers must be distinct and independent of the custodian. A request can have one current decision: supersede it and refresh dependent decisions to change environment or observation. Use GET /runtime/{scope}/{environment}/{sha256} with the existing signed challenge and exact body digest. The RuntimeEvidence type defines the projection; digest inside it identifies the candidate artifact, artifact identifies the deployed Worker, and configDigest the configuration. Use integer Unix milliseconds. Never supply secrets or original provider documents. Only metadata and checked references are permitted. Preview baselines and genuine observations are separate. Use the current owner inspection, not an archived receipt, to assess expiry or revocation.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:65ce0319968d133088a2b475959badb9c16f3864956ce0a0161d61e877516784 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:0772053600b2b5c0b76fd83cc7c257e84bc426f6493f8196cf1f95410b64ebdb -->

**Operations.** Per-service health samples must be at most five minutes old. Report availability and saturation in percent, latency as p95 milliseconds, and all other signals as failure counts in the sample window. Report a backlog breach as a queue failure. Escalate P1 to security and operations for containment, P2 to the service owner for investigation. Reference the incident audit, restore verified backups, recheck isolation, obtain independent review and record a healthy post-recovery sample. Treat absent or stale observations as unknown. Do not use a successful provider lookup as a health signal. Require region, processing, security, agreement, renewal, availability, incident support and limit evidence per service. Prices are optional references, never a spending mandate. Provider limits alone do not verify capacity. Require a non-synthetic, audited load and failover observation per service for the exact runtime and artifact within 24 hours: at least 60 seconds at the service floor, the specified burst and concurrency, and zero rejections. Use registryRef to identify the provider record inside the approved projection. Never place credentials or contract contents in a receipt.

#### Independent Marketplace (WP009)

Load the Marketplace pair from the Governor snapshot form. In the default disposable Portal preview, schema installation is a consent-gated root operation. Identity, chess and commerce verification now require the customer store, and customer and hosting checks consume those results. The Worker keeps the existing owner journal and request scopes. Old runs remain historical evidence; start the WP009 pair to exercise the new graph. Only legacy profile regression tests select the mixed-schema fixture.

**Domain ownership.** The frontend calls same-origin /api. Use scripts/marketplace-local.mjs for development or its portal argument for isolated testing. The public Marketplace Worker receives MARKETPLACE_DB, not DB. It adapts that binding to existing commerce functions only after checking the environment marker, disposable mode and absence of staff tables and bindings. No signing key for oversight enters the public Worker. Portal receives DB and private service handles, never MARKETPLACE_DB. The local bootstrap host can initialize a fixed disposable plan; it does not accept arbitrary SQL or provide database access to a caller. The Portal journal and customer service audit are physically separate. The production configuration still uses the legacy DB; no hosted cutover has occurred.

scripts/marketplace-schema.mjs partitions fresh D1 migrations. It splits 0006, reuses 0010, 0011, 0036, 0037, 0041, 0051, 0058 and 0059 and excludes legacy sovereign tokens from 0013. Marketplace owns customer_accounts, customer_sessions, login_challenges, customer_library, chess_reviews, wardrobe_products, wardrobe_variants, wardrobe_orders, wardrobe_order_items, marketplace_domain and marketplace_factory_refs. It also owns marketplace_creators, marketplace_releases, marketplace_orders, marketplace_reviews, marketplace_downloads, marketplace_download_audits, marketplace_seller_submissions and their events, marketplace_owner_submissions and their events, marketplace_offers, marketplace_offer_reviews, marketplace_listing_revisions, marketplace_listing_events, marketplace_opportunities and marketplace_opportunity_activity. Preserve the derived current-offer, current-listing and media views. Its own access_audit retains control admission and hold events. No Portal audit or historical grant is copied.

Portal owns staff, authorization, projects, workflow and MII history. Factory retains products, creator and release history for the legacy registration query, approvals, packages and provenance; this history is not the live customer catalogue. Factory publication against the isolated profile fails closed. The disposable projection accepts synthetic references only; release ID, offering ID and digest must match the pinned reference. No process imports a genuine release. Real distribution needs an authenticated MII_FACTORY_RECORDS comparison of the exact offering, origin, version, rights, artifact, withdrawal and authorization status, plus Founder approval and channel controls. Equal bytes do not imply equal mandates. Keep each project’s evidence source, registration and review delegation scoped to its own identity.

**Private contract.** marketplace.control.v1 is a separate Marketplace-owned private Worker with no public route. Portal-OS1 uses MARKETPLACE_CONTROL for read-only GET requests to marketplace.internal. The authenticated staff routes retain their existing access policy. MII inspection requires the owner Governor. Use separate protected MARKETPLACE_CONTROL_KEY values per environment, paired only between Portal and the private receiver. The synthetic preview creates a random in-memory credential for one hour. Endpoints check MARKETPLACE_CONTROL_UNTIL (epoch ms), explicit non-revocation, scope, method, URL, domain and a 30-second clock tolerance. X-MAC is base64 HMAC-SHA256 over the UTF-8 JSON tuple [caller, audience, environment, GET, exact URL, X-Time, X-Nonce]. No customer cookies or staff bearer tokens are forwarded. Accepted requests reserve a unique nonce in Marketplace access_audit (202 means admitted, not successful); the private binding returns a matching X-Request. Replays receive 409. Invalid credentials receive 403. Failures, unexpected responses or timeouts become 503 at the client. Read again with a fresh nonce after fixing the binding. Rotate or revoke both ends; do not reuse Portal, payment or download secrets.

| Fixed operation | Input | Output and restriction |
|---|---|---|
| /v1/inspect | No body or selectors | Schema ID, environment, owner and count of eight successful schema checks. No row data. |
| /v1/operations | No body or selectors | Existing Marketplace operations schema: products, creators, currencies, timestamp and source. Aggregate operational data only. |
| /v1/revenue | No body or selectors | Currency, paidMinor, refundedMinor, paidOrders. Portal adds its own product forecast. |

Legacy staff submission, publication, exception and opportunity mutation routes have no write mandate in this profile and return unavailable. The origin/source, Factory and authority interfaces retain their existing signed contracts. Keep MII status and evidence in the owner-only Portal API. Optional MAX-CHESS sharing (SharePosition and spatialContract) uses an explicit window, exact HUD origin and channel checks for position data only. The HUD is not a login, provider, catalogue or commerce prerequisite. Do not bind staging to production HUD or sports services for operational verification.

**Commerce and recovery.** Customer identities use the existing private OIDC adapter. Store only hashed session tokens in customer storage; require explicit expiry and logout. Only a customer’s accepted terms and matching confirmed payment may grant that customer’s access. Recheck holds and revocation at delivery; preserve audit and provider reconciliation history. Isolated scheduling is disabled. Do not wire legacy shared-table exception processing or the sandbox webhook into a hosted customer DB. The optional pilot tables for attempts, attempt events, manifests, retrievals, retrieval events and revocations need a separately approved migration with the Marketplace owner. Provider checkout_sessions belongs to the payments service. The legacy sandbox webhook joins orders and attempts and cannot serve as an independent settlement interface. Entitlement and delivery tests use synthetic adapters; cancellation, reservations and vendor settlement still need agreements.

**Cutover is blocked.** Staging declares no DB or sports service and retains prior Durable Object namespaces without active bindings. Production declarations are unchanged and still reference Portal. Both CI deployment paths check scripts/marketplace-boundary.py before any remote operation. This is a negative preflight, not a release grant. A new hosted adapter, access review and explicit approval are required. Preserve and classify legacy data before migration. Require separate D1, storage, credentials, audit, log sinks, identity callbacks, network grants and backups per environment. Obtain scoped export authority, an approved retention and deletion schedule, and legal hold decisions. Quiesce writers, snapshot, transfer approved records with origin lineage, reconcile counts, amounts, entitlements, holds, revocations and digests, invalidate old sessions, rehearse restore and compare before any traffic switch. Fail closed without current hold synchronization. Do not purge source data or resume legacy writes on failure. Reconcile post-cutover changes before an approved rollback. Verify monitoring, provider limits, private routing and revocation independently of Wrangler declarations.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

**Recovery.** Keep backups encrypted and environment-specific. Enforce approved retention and restricted deletion across all eight storage classes. In an isolated restore, compare the complete file manifest against a trusted digest inventory before opening data; verify schema identity, run identity, checkpoints, decisions, audit and staff/customer separation after restart. The Node integration test uses only disposable, closed databases and corrupts a copy. A successful local round trip does not establish production retention, failover or recovery objectives. Provider evidence, hosted verification, production authorization and commercial release remain separate. No deployment, agreement acceptance or incident notifications are performed.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:94d9b99b09e8538d977fcb5c85135d8ec4e00bedde0147689a7588460215c9aa -->

Run `npx vitest run tests/integration/mii.spec.ts apps/worker/test/proof-worlds.test.ts tests/rbac/openapi-contract.spec.ts` for representative command, World lab and API checks. Production deployment, hosted activation, live payments, public listings, migrations and external commitments require separate authorisation. The command layer grants none of them.

In the disposable preview, `ECOSYSTEM BANG` reconciles the declared targets and the first 12 eligible records from each visible runtime registry. The receipt identifies any truncated or unavailable registry; additional records can be addressed with an exact command. Shared prerequisites run once. Up to four ready checks run together, and independent observations continue after missing registrations or failed checks. The sweep can verify an existing MII proof world owned by the requesting Governor. Creating one still requires a separate `MAX-VIRTUAL BANG`.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:7fa8c92ee14f11f56c50e4a3aa9646cdd4e502e47a9e04db70b669bfb7e743f5 -->

The ecosystem receipt distinguishes the technical check from each target's remaining requirements and industry readiness. Use a fresh command after a dependency, contract or environment changes. The precision of a report depends on the evidence and adapters registered for each target; it is not a production readiness attestation. WP003 alone qualifies the candidate. In particular, synthetic demand and fulfillment and an unpublished listing cannot establish genuine qualification.

Directive 004 changed dispatch timing: once a check settles, the runner can refill that slot while unrelated checks are still active. It records dispatch count and peak concurrency separately. Each ecosystem target lists its local technical evidence and classifies remaining authority, implementation, dataset, binding and dependency gaps. Registering an ICV clears its observed registration gap without granting execution or removing the active-assignment requirement.

Before submitting genuine Academy evidence through the existing WP003 inspector, run `node scripts/review-academy-qualification.mjs PRIVATE-DRAFT.txt`. It checks the exact private draft against the current lessons, regenerates both solution sets and lists the records and roles needed for review. A matching draft does not establish approval or credit any gate. The Governor interface displays the same evidence requests.

<!-- /coderabbit-ai-generated:v1 -->


<!-- /coderabbit-ai-generated:v1 -->

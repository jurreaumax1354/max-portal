import { localSnapshotEnvironment, parseSnapshots, snapshotSchema, type Requirement, type SourceFact } from "./mii-snapshots.js";

// An input to the canonical engine. References describe the inspected baseline;
// only an adapter can supply a verified runtime result.
export function marketplaceEnvironment() {
  const scope = { environment: localSnapshotEnvironment, project: "MAX-MARKETPLACE" };
  const authority = { ref: "MAX-MII-WP002", issuer: "Portal-OS1", status: "observed" } as const;
  const envelope = { schema: snapshotSchema, scope, version: "wp002-v1" };
  const facts: SourceFact[] = [];
  const requirements: Requirement[] = [];
  function add(id: string, category: Requirement["category"], intent: string, dependsOn: string[],
    source: SourceFact["category"], ref: string, state: SourceFact["state"], detail: string,
    options: { check?: string; hold?: string; status?: SourceFact["provenance"]["status"] } = {}) {
    const project = options.check ?? scope.project;
    const owner = { ...scope, project };
    facts.push({ id: "source:" + id, scope: owner, requirement: id, category: source, state, detail,
      provenance: { ref, issuer: "jurreaumax1354/max-portal", status: options.status ?? "observed" } });
    requirements.push({ id, scope: owner, category, authority, intent, dependsOn, priority: 50,
      operation: options.check ? { kind: "registered-check", ref: project }
        : { kind: options.hold ? "manual" : "marketplace-environment", ref: id },
      acceptance: options.check ? "registered-check-passes" : options.hold ? intent : "local-marketplace-contract",
      ...(options.hold && { authorization: options.hold }) });
  }
  add("portal", "architecture", "Verify Portal project and review schema", [], "repository",
    "apps/worker/src/routes/projects.ts", "implemented", "Portal owns staff orchestration.", { check: "PORTAL-OS1" });
  facts[0].repository = { id: "jurreaumax1354/max-portal", branch: "coderabbit/marketplace-commerce-instantiation/cf4d5e60",
    commit: "ce6db3fe13bb40dea03a7717b33733520214f553", tree: "f1000fd1b6aa3b43381d4564cb06f1d22182647c", dirty: true };
  add("identity", "security", "Check distinct session contracts", [], "permission", "apps/worker/src/customer-auth.ts",
    "implemented", "Customer cookies are independent of staff credentials.", { check: "MAX-IDENTITY" });
  add("chess", "interoperability", "Check Chess review schema", [], "component", "apps/worker/src/chess-reviews.ts",
    "implemented", "Chess has a local review interface.", { check: "MAX-CHESS" });
  add("sports", "interoperability", "Check Sports game and prediction schema", [], "interface", "apps/worker/src/routes/mii.ts",
    "implemented", "Sports has separate local data contracts.", { check: "MAX-SPORTS" });
  add("commerce", "functional", "Verify local offer, order, library, submission and listing views", ["portal"], "data-contract",
    "apps/worker/d1/migrations/0059_marketplace_publications.sql", "implemented", "Enquiry revisions are separate from payable offers.", { check: scope.project });
  add("storage", "operational", "Install or reuse an isolated disposable Marketplace schema", ["commerce", "identity"],
    "infrastructure", "scripts/marketplace-local.mjs", "partial", "The baseline preview starts one Worker at a time.");
  add("catalogue", "functional", "Serve an empty catalogue without publishing", ["storage"], "implementation",
    "apps/worker/src/marketplace.ts", "implemented", "Existing customer Worker reads releases and listings.");
  add("isolation", "security", "Deny staff routes, anonymous private reads and foreign origins", ["storage"], "verification",
    "tests/acceptance/identity-isolation.spec.ts", "implemented", "Isolation test source exists; recheck the running instance.");
  add("customer", "functional", "Verify synthetic login, private account, empty library and orders, logout", ["isolation", "catalogue"],
    "integration", "apps/worker/src/customer-auth.ts", "partial", "A local identity fixture is needed for session verification.");
  add("supply", "interoperability", "Link approved origin outputs to governed Factory records", ["chess", "sports", "portal"],
    "workflow", "apps/worker/src/factory-registration.ts", "partial", "Private intake supports reviewed outputs. Academy is a paused candidate.",
    { hold: "Origin owners must provide approved output references and candidate-specific Factory authority." });
  add("rights", "legal", "Verify ownership, licence and attribution per output", ["supply"], "rights",
    "icvs/mii-readiness.ts", "unknown", "Accountability does not establish IP rights.",
    { status: "unknown", hold: "Custodians must authorise originals and independent reviewers need scoped delegations." });
  add("qualification", "commercial", "Verify all nine genuine WP003 gates", ["rights"], "commercial",
    "portal-os/revenue-activation.ts", "blocked", "Academy HELD 0/9. A published release is required for final qualification.",
    { hold: "Obtain genuine reviewed WP003 evidence including demand, approved quote, delivery and current publication." });
  add("release", "commercial", "Record specific approved artifact and version", ["rights"], "ownership",
    "icvs/mii-readiness.ts", "blocked", "MAX Founder retains release authority.", { hold: "Explicit MAX Founder release decision per artifact." });
  add("distribution", "commercial", "Verify approved channel and current listing", ["release"], "distribution",
    "apps/worker/d1/migrations/0059_marketplace_publications.sql", "unknown", "No authorised publication in this scope.",
    { hold: "Separate publication and channel approval; no listing from technical completion." });
  add("production", "security", "Verify dedicated hosted storage and restricted cross-space bindings", [], "defect",
    "wrangler.marketplace.toml", "nonconforming", "Production configuration shares Portal D1; staging references max-portal.",
    { hold: "Infrastructure authority for separate D1, approved migration set and governed staging and production bindings." });
  add("delivery", "operational", "Verify settlement, entitlements, delivery, revocation and recovery", ["production", "distribution"],
    "delivery", "tests/integration/marketplace-artifacts.spec.ts", "partial", "Synthetic tests cannot attest live fulfilment.",
    { hold: "Approved identity, payment and delivery providers plus independently reviewed fulfilment and recovery evidence." });
  add("services", "counterpart", "Verify service capacity, booking, cancellation and vendor settlement", [], "counterpart",
    "docs/architecture/max-marketplace-portal.md", "partial", "Enquiries do not prove service availability or settlement.",
    { status: "declared", hold: "Approved service inventory and reservation contracts, beneficiary mappings and settlement agreements." });
  return parseSnapshots({ ...envelope, kind: "source", id: "marketplace-baseline", facts,
    provenance: { ref: "tree:f1000fd1b6aa3b43381d4564cb06f1d22182647c", issuer: "max-portal", status: "observed" } },
    { ...envelope, kind: "target", id: "marketplace-environment", provenance: authority, requirements });
}

// Preserve the exact WP002 profile for historical replay and existing callers.
export function marketplaceSupplyEnvironment() {
  const { source, target } = marketplaceEnvironment();
  const tree = "1a955bf38dc6a6dc88e70910be3b99236a172a99";
  source.version = target.version = "wp003-v1";
  source.provenance.ref = "tree:" + tree;
  source.facts[0].repository!.tree = tree;
  const storage = source.facts.find(row => row.requirement === "storage")!;
  storage.state = "implemented";
  storage.detail = "WP002 verified a separate disposable database. Recheck on the current instance.";
  target.provenance.ref = "MAX-MII-WP003";
  const checks = [
    ["games-package", "Package synthetic Games output for private assessment", ["portal"], "icvs/mmos/supply.ts"],
    ["media-package", "Package synthetic Media output for private assessment", ["portal"], "icvs/mmos/supply.ts"],
    ["rights-boundary", "Verify evidence isolation and restrictions", ["games-package", "media-package"], "icvs/mmos/revenue-authority.ts"],
    ["delivery-drill", "Verify synthetic entitlement, byte integrity, retry and revocation", ["rights-boundary", "customer", "games-package", "media-package"], "icvs/mmos/entitlement-rehearsal.ts"],
    ["service-boundary", "Check service enquiry schema, separate from booking authority", ["storage"], "apps/worker/src/marketplace-opportunities.ts"],
    ["hosting-boundary", "Inspect configuration and provider gaps without contacting hosted resources", ["portal"], "wrangler.marketplace.toml"],
  ] as const;
  for (const [id, intent, dependencies, ref] of checks) {
    source.facts.push({ id: "source:" + id, scope: source.scope, requirement: id, category: "verification",
      state: "unknown", detail: "No WP002 verification of this complete check.",
      provenance: { ref, issuer: "jurreaumax1354/max-portal", status: "unverified" } });
    target.requirements.push({ id, scope: target.scope, category: "operational", intent,
      authority: target.provenance, dependsOn: [...dependencies], priority: 50,
      operation: { kind: "marketplace-environment", ref: id }, acceptance: "local-marketplace-contract" });
  }
  return parseSnapshots(source, target);
}

export function marketplaceAuthorityEnvironment() {
  const { source, target } = marketplaceSupplyEnvironment();
  const tree = "fb25e40960a1da1e1b464ba37905a46863b6f332";
  source.version = target.version = "wp004-v1";
  source.provenance.ref = "tree:" + tree;
  source.facts[0].repository!.tree = tree;
  target.provenance.ref = "MAX-MII-WP004";
  source.facts.push({ id: "source:acquisition", scope: source.scope, requirement: "acquisition",
    category: "permission", state: "partial", detail: "WP003 intake checks declarations but lacks authenticated issuer records.",
    provenance: { ref: "icvs/mmos/supply.ts", issuer: source.provenance.issuer, status: "observed" } });
  target.requirements.push({ id: "acquisition", scope: target.scope, category: "security",
    intent: "Prepare private authority requests and check the nine gate workflows without granting access.",
    authority: target.provenance, dependsOn: ["portal", "rights-boundary"], priority: 50,
    operation: { kind: "marketplace-environment", ref: "acquisition" }, acceptance: "local-marketplace-contract" });
  return parseSnapshots(source, target);
}

export function marketplaceTrustEnvironment() {
  const { source, target } = marketplaceAuthorityEnvironment();
  source.version = target.version = "wp005-v1";
  const tree = "d7263a694b0d7aa7de127448a3219256c3587eb4";
  source.provenance.ref = "tree:" + tree;
  source.facts[0].repository!.tree = tree;
  target.provenance.ref = "MAX-MII-WP005";
  const fact = source.facts.find(item => item.requirement === "acquisition")!;
  fact.detail = "WP004 prepared 59 requests. No authentic issuer decisions or evidence were present.";
  fact.provenance.ref = "tree:" + tree;
  const check = target.requirements.find(item => item.id === "acquisition")!;
  check.authority = target.provenance;
  check.intent = "Verify request preparation and expose live issuer and evidence dependencies without granting authority.";
  return parseSnapshots(source, target);
}

export function marketplaceSourceEnvironment() {
  const { source, target } = marketplaceTrustEnvironment();
  source.version = target.version = "wp006-v1";
  const tree = "917870b70d4e00129ad3d59c9d3321989baeb9ed";
  source.provenance.ref = "tree:" + tree;
  source.facts[0].repository!.tree = tree;
  target.provenance.ref = "MAX-MII-WP006";
  const fact = source.facts.find(item => item.requirement === "acquisition")!;
  fact.detail = "WP005 prepared 59 requests. No authentic issuer decisions or evidence were present.";
  fact.provenance.ref = "tree:" + tree;
  const check = target.requirements.find(item => item.id === "acquisition")!;
  check.authority = target.provenance;
  check.intent = "Prepare scoped requests and reconcile authorised source connections separately from qualification.";
  return parseSnapshots(source, target);
}

export function marketplaceInputEnvironment() {
  const { source, target } = marketplaceSourceEnvironment();
  source.version = target.version = "wp007-v1";
  const tree = "3c37479036c87e385cc3fe6a1f8e2f1322c90e0f";
  source.provenance.ref = "tree:" + tree;
  source.facts[0].repository!.tree = tree;
  target.provenance.ref = "MAX-MII-WP007";
  const fact = source.facts.find(item => item.requirement === "acquisition")!;
  fact.detail = "WP006: 16 local checks passed; 59 requests, three unavailable sources and nine unverified gates.";
  fact.provenance.ref = "tree:" + tree;
  const check = target.requirements.find(item => item.id === "acquisition")!;
  check.authority = target.provenance;
  check.intent = "Validate the scoped input graph, source binding stages and decision intake separately from commercial approval.";
  return parseSnapshots(source, target);
}

export function marketplaceRuntimeEnvironment() {
  const { source, target } = marketplaceInputEnvironment();
  const tree = "57f98ebbb1d349381028ee6a9dd482f37564e95b";
  source.version = target.version = "wp008-v1";
  source.facts[0].repository!.tree = tree;
  source.provenance.ref = "tree:" + tree;
  target.provenance.ref = "MAX-MII-WP008";
  const fact = source.facts.find(f => f.requirement === "hosting-boundary")!;
  fact.detail = "WP007: 16 local proofs, eight external holds. No authorised runtime or allocated capacity verified.";
  fact.provenance.ref = source.provenance.ref;
  const check = target.requirements.find(r => r.id === "hosting-boundary")!;
  check.dependsOn = ["portal", "customer"];
  check.intent = "Inspect configuration and benchmark disposable customer Worker and storage; never infer hosted readiness.";
  check.authority = target.provenance;
  return parseSnapshots(source, target);
}

export function marketplaceIndependentEnvironment() {
  const { source, target } = marketplaceRuntimeEnvironment();
  const tree = "c26390712a87165eb1456b779888d157fc6ea2c0";
  source.version = target.version = "wp009-v1";
  source.facts[0].repository!.tree = tree;
  source.provenance.ref = "tree:" + tree;
  target.provenance.ref = "MAX-MII-WP009";
  const edits: Record<string, [string[], string]> = {
    storage: [[], "Initialize the customer-only Marketplace migration set independently of Portal"],
    identity: [["storage"], "Verify staff and customer sessions in separate databases"],
    chess: [["storage"], "Verify customer review storage through the private Marketplace interface"],
    commerce: [["storage"], "Verify isolated commerce through the private Marketplace interface"],
    customer: [["catalogue", "isolation", "identity"], "Verify synthetic customer lifecycle in Marketplace-owned storage"],
    "hosting-boundary": [["portal", "customer", "commerce"], "Check domain bindings, customer runtime, private oversight and hosted isolation gaps"],
  };
  for (const item of target.requirements) {
    if (!edits[item.id]) continue;
    [item.dependsOn, item.intent] = edits[item.id];
    item.authority = target.provenance;
    const fact = source.facts.find(f => f.requirement === item.id)!;
    fact.provenance.ref = source.provenance.ref;
    fact.detail = "WP008 verified local functionality using separate D1 instances with mixed schemas. Independent domain proof required.";
  }
  return parseSnapshots(source, target);
}

export function marketplaceRevenueEnvironment() {
  const { source, target } = marketplaceIndependentEnvironment();
  const tree = "63b1bb14ec8856a96d02cd391a0b3ccbed7bc953";
  source.version = target.version = "wp010-v1";
  source.facts[0].repository!.tree = tree;
  source.provenance.ref = "tree:" + tree;
  target.provenance.ref = "MAX-MII-WP010";
  for (const fact of source.facts) {
    if (fact.detail.startsWith("WP008 verified local") || fact.requirement === "acquisition") {
      fact.detail = "WP009: independent local Marketplace, 16 local proofs. Academy held 0/9. No live revenue.";
      fact.provenance.ref = source.provenance.ref;
    }
    if (fact.requirement === "production") {
      fact.detail = "Production shares Portal D1. Staging Portal service removed; hosted isolation unverified.";
      fact.provenance.ref = source.provenance.ref;
    }
  }
  for (const r of target.requirements) {
    if (r.id === "delivery-drill") r.intent = "Rehearse entitlement, integrity, recovery and revocation for the pinned private Academy draft";
    if (r.id === "acquisition") r.intent = "Trace max-academy-endgame-study through current WP003 evidence and first revenue dependencies";
    if (r.id === "qualification") r.dependsOn = ["rights", "distribution", "acquisition"];
    if (r.id === "delivery") {
      r.dependsOn = ["production", "distribution", "qualification", "delivery-drill"];
      r.intent = "Require a genuine Academy customer order, payment, fulfilled entitlement and reconciled attributed settlement";
    }
    r.authority = target.provenance;
  }
  return parseSnapshots(source, target);
}

export function marketplaceOnboardingEnvironment() {
  const { source, target } = marketplaceRevenueEnvironment();
  const tree = "fd4898f5263c07c08f51e299a67c8afacf1d9992";
  source.version = target.version = "wp011-v1";
  source.provenance.ref = "tree:" + tree;
  source.facts[0].repository!.tree = tree;
  target.provenance.ref = "MAX-MII-WP011";
  const fact = source.facts.find(f => f.requirement === "acquisition")!;
  fact.provenance.ref = source.provenance.ref;
  fact.detail = "WP010: 16 local proofs, 8 holds. Academy 0/9; 14 requests lack sources and 45 await prerequisites. No verified revenue.";
  const intake = target.requirements.find(r => r.id === "acquisition")!;
  intake.authority = target.provenance;
  intake.intent = "Resolve Academy source mandates, evidence reference provenance and outstanding approvals for all nine gates";
  return parseSnapshots(source, target);
}

export function marketplaceDeveloperEnvironment(){
 const {source,target}=marketplaceOnboardingEnvironment();
 source.version=target.version="wp011-r2";
 source.provenance.ref="tree:15489bc9b24b1d21b07a4d744502d475494f214b";
 source.facts[0].repository!.tree=source.provenance.ref.slice(5);
 target.provenance.ref="MAX-MII-WP011-R2:58241";
 const fact=source.facts.find(f=>f.requirement==="acquisition")!;
 fact.provenance.ref=source.provenance.ref;
 fact.detail="WP010 fd4898f5263c07c08f51e299a67c8afacf1d9992 plus WP011 onboarding. 16 local proofs; eight holds. No hosted staging or sandbox authorization.";
 const intents:Record<string,string>={
 storage:"Initialize independent disposable customer D1, including transaction events and recovery controls",
 "hosting-boundary":"Verify independent signed oversight and sequenced event access; hold hosted staging until private bindings and delegated roles are approved",
 "delivery-drill":"Rehearse synthetic Academy fulfillment, refunds and reconciliation; never report a provider sandbox result from fixtures",
 production:"Require separate hosted approval, independent D1, approved delivery, identity and private controls. No R2, deployment, cards or spending",
 delivery:"Require verified payment and customer delivery. Stripe, PayPal Checkout, Square and Braintree remain unactivated pending independent sandbox verification"
 };
 for(const r of target.requirements){r.authority=target.provenance;if(intents[r.id])r.intent=intents[r.id]}
 return parseSnapshots(source,target);
}

export function marketplaceAcceptanceEnvironment() {
  const {source,target}=marketplaceDeveloperEnvironment();
  source.version=target.version="wp012-v1";
  source.provenance.ref="tree:3a050371919bc4fb4e4ddef644a6c0de0a7d8778";
  source.facts[0].repository!.tree=source.provenance.ref.slice(5);
  target.provenance.ref="MAX-MII-WP012:73192";
  const fact=source.facts.find(f=>f.requirement==="acquisition")!;
  fact.provenance.ref=source.provenance.ref;
  fact.detail="WP011-R2 e9e6235c591a8cede10b4ce39628c627dee2ca46339f020e3de8c152ad87a98d: 16 local proofs, eight holds. No hosted activation.";
  const intents:Record<string,string>={
    "hosting-boundary":"Verify signed catalogue and event reads, keep staff and BEEMAX compartmentalized",
    delivery:"Require independent sandbox buyer authorization, verified server capture, entitlement, delivery, refunds and settlement evidence for Stripe, PayPal, Square and Braintree",
    production:"Hold private staging for independent D1, scoped oversight, isolated delivery, account and deployment approvals. No cards, costs, R2 or live transactions"
  };
  for(const r of target.requirements){r.authority=target.provenance;if(intents[r.id])r.intent=intents[r.id]}
  return parseSnapshots(source,target);
}

export function marketplacePrivateGateEnvironment() {
  const { source, target } = marketplaceAcceptanceEnvironment();
  source.version = target.version = "wp013-v1";
  source.provenance.ref = "tree:7d54026307c916927e6a1c11085db91474f3f92f";
  source.facts[0].repository!.tree = source.provenance.ref.slice(5);
  const acquisition = source.facts.find(f => f.requirement === "acquisition")!;
  acquisition.provenance.ref = source.provenance.ref;
  acquisition.detail = "WP012 a8da60f3f79cbb3d3aee4d33f8a63a85956ff4512686c9c4bd2b1b8aeb3299d1: 16 local proofs, 59 requests. Synthetic checkout only.";
  target.provenance.ref = "MAX-MII-WP013:73193";
  const intents: Record<string,string> = {
    acquisition: "Reassess all Academy requests, independent mandates and staging observation authority without granting activation",
    "hosting-boundary": "Check signed oversight and domain isolation locally. Keep all six staging Workers and twelve migration groups offline",
    production: "Require infrastructure, isolation, provider, support and recovery evidence plus separate Founder direction. No R2, spending, cards or deployment",
    delivery: "Require approved sandbox account eligibility, signed payment reconciliation, entitlement, private delivery, refund and scoped staff and BEEMAX evidence"
  };
  for (const r of target.requirements) {
    r.authority = target.provenance;
    if (intents[r.id]) r.intent = intents[r.id];
  }
  return parseSnapshots(source, target);
}

// Founder direction sets the target, never an executable service grant.
export function marketplaceActivationEnvironment() {
  const { source, target } = marketplacePrivateGateEnvironment();
  source.version = target.version = "wp014-v1";
  const tree = "39efef0daf352fd939e0fe6dd8a8786d341a8723";
  source.provenance.ref = "tree:" + tree;
  source.facts[0].repository!.tree = tree;
  const acquisition = source.facts.find(f => f.requirement === "acquisition")!;
  acquisition.provenance.ref = source.provenance.ref;
  acquisition.detail = "WP013 157dd2beb1db811013eaeb809b08a82cdd0ab6c9cfea97bf7c115a7d22f86cf1: 16 local proofs, 59 requests. Hosted and sandbox checks outstanding.";
  target.provenance.ref = "MAX-MII-WP014:52814";
  const intents: Record<string, string> = {
    acquisition: "Recheck all Academy mandates. Founder permits private staging only; no release, paid services, public access or implied operator grants",
    "hosting-boundary": "Verify local independence and signed oversight. Require separate account, isolation, free limits, identity, recovery, staff and BEEMAX evidence for hosted acceptance",
    production: "Hold production. No production changes, R2, payment cards, paid upgrades or live transactions",
    delivery: "Require eligible no-card sandbox, authenticated capture and callback, private delivery, refund, revocation and audit. No revenue inference",
  };
  for (const requirement of target.requirements) {
    requirement.authority = target.provenance;
    if (intents[requirement.id]) requirement.intent = intents[requirement.id];
  }
  return parseSnapshots(source, target);
}

export function marketplaceOperationalEnvironment() {
  const { source, target } = marketplaceActivationEnvironment();
  source.version = target.version = "wp015-v1";
  const tree = "34d80847facff22b07548cdc9b3c74c509bcdfe8";
  source.provenance.ref = "tree:" + tree;
  source.facts[0].repository!.tree = tree;
  const acquisition = source.facts.find(f => f.requirement === "acquisition")!;
  acquisition.provenance.ref = source.provenance.ref;
  acquisition.detail = "WP014 eb88b3887d5a46d551f657e861381e6e000b05850ad063832edae9a953b6229c: 16 local proofs, 59 requests, private staging scope approved. No hosted proof.";
  target.provenance.ref = "MAX-MII-WP015:74126";
  for (const requirement of target.requirements) {
    requirement.authority = target.provenance;
    if (requirement.id === "hosting-boundary")
      requirement.intent = "Check independent operation locally. Hold activation for verified zero-cost account, private ingress, isolated D1, restricted OIDC testers, signed service access, scoped staff and BEEMAX grants, delivery and rollback";
    if (requirement.id === "delivery")
      requirement.intent = "Only after private hosted acceptance, require one no-card sandbox checkout with verified callback, deduplication, order, entitlement, delivery, audit, refund and revocation. Test only";
  }
  return parseSnapshots(source, target);
}

export function marketplaceQualificationEnvironment() {
  const { source, target } = marketplaceOperationalEnvironment();
  source.version = target.version = "wp016-v1";
  const tree = "368815b2c5f502e6de17382612c0baf479c12e5a";
  source.provenance.ref = "tree:" + tree;
  source.facts[0].repository!.tree = tree;
  const acquisition = source.facts.find(f => f.requirement === "acquisition")!;
  acquisition.provenance.ref = source.provenance.ref;
  acquisition.detail = "WP015 3c6bf50c7ee53fe2da4e4656e773899c4a0bdb6860302c6503f43e39eac14387: 16 local proofs, 59 requests. No commercial grants or verified transaction.";
  target.provenance.ref = "MAX-MII-WP016:81642";
  const intents: Record<string, string> = {
    acquisition: "Trace original evidence for one offering. Separate local implementation, operational readiness and scoped authority",
    qualification: "Require all nine current WP003 gates and independent review, including approved terms and current authorized publication. No release action",
    delivery: "Require genuine buyer, accepted payment, order-specific entitlement, independently verified fulfillment and reconciled net financial evidence. Exclude tests and sandbox",
  };
  for (const requirement of target.requirements) {
    requirement.authority = target.provenance;
    if (intents[requirement.id]) requirement.intent = intents[requirement.id];
  }
  return parseSnapshots(source, target);
}

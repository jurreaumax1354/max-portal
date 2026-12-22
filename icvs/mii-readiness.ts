import type { SpaceResult } from "./mii.js";

// Evidence labels, not claims of certification. The directive references the
// task instruction by title; the code below is its bounded implementation.
export const founderTrace = [
  { intent: "Preserve Governor authority and isolate consequential actions", source: "MAX BANG Completion and Acceleration Directive, A and H",
    interpretation: "Actor-owned receipts and loopback test/development for ecosystem execution.",
    implementation: "apps/worker/src/routes/mii.ts", verification: "tests/integration/mii.spec.ts" },
  { intent: "Continue independent work and reuse shared prerequisites", source: "MAX BANG Completion and Acceleration Directive, B and E",
    interpretation: "Ready checks run in bounded parallel batches; a terminal blocker does not suppress a read-only check.",
    implementation: "icvs/mii-execution.ts", verification: "tests/unit/mii-execution.spec.ts" },
  { intent: "Maintain readiness without mistaking synthetic passes for qualifications", source: "MAX BANG Completion and Acceleration Directive, C, D and F",
    interpretation: "Project technical evidence separately; industry and commercial evidence remain unverified until supplied.",
    implementation: "icvs/mii-readiness.ts", verification: "tests/integration/mii.spec.ts" },
  { intent: "Advance the first offering through independent release evidence", source: "MAX-MII Continuous Execution Directive 004, sections 2 and 9",
    interpretation: "Replay the exact private draft and prepare requests for WP003 reviewers. A matching draft does not supply approval.",
    implementation: "scripts/review-academy-qualification.mjs", verification: "tests/unit/academy-qualification.spec.mjs" },
  { intent: "Advance independent work as soon as its own dependencies settle", source: "MAX-MII Continuous Execution Directive 004, sections 3, 6 and 7",
    interpretation: "Refill an available slot without waiting for unrelated slow checks. Preserve actor scope and immutable receipts.",
    implementation: "icvs/mii-execution.ts", verification: "tests/unit/mii-execution.spec.ts" },
] as const;

export const forceDimensions = [
  "counterpart", "infrastructure", "operations", "standards", "legal", "regulatory", "ipProvenance",
  "products", "demand", "customers", "distribution", "fulfilment", "commercial",
] as const;

const categories = {
  architecture: "source-authority",
  implementation: "internal-implementation",
  contract: "legal-or-contract",
  infrastructure: "provider-or-infrastructure",
  evidence: "independent-evidence",
  approval: "authorised-approval",
} as const;

export function readiness(result: SpaceResult, prerequisites: readonly SpaceResult[] = []) {
  const { space, verification } = result;
  return {
    technical: verification.outcome,
    basis: "Local verification only; no industry, operating, legal or commercial approval inferred.",
    unverified: forceDimensions,
    source: space.future?.source ?? null,
    evidence: verification.outcome === "passed" ? {
      scope: "local-technical" as const,
      observation: verification.evidence,
      sources: space.baseline.sources,
    } : null,
    blockers: [
      ...space.delta.map(item => ({ category: item.category ?? categories[item.dependency], requirement: item.requirement })),
      ...prerequisites.filter(item => item.space.id !== space.id && item.verification.outcome !== "passed")
        .map(item => ({ category: "shared-dependency" as const, requirement: `${item.space.id}: ${item.verification.evidence}` })),
      ...(verification.outcome === "failed" ? [{ category: "provider-or-infrastructure" as const, requirement: verification.evidence }] : []),
      ...(verification.outcome === "blocked" && verification.boundary === "registration" && space.kind === "icv"
        && !space.delta.some(item => item.category === "missing-registration")
        ? [{ category: "missing-registration" as const, requirement: verification.evidence }] : []),
      ...(verification.outcome === "blocked" && verification.boundary === "authorization"
        ? [{ category: "authorised-approval" as const, requirement: verification.evidence }] : []),
    ],
  };
}

// Repository-local decision record for the existing WP003 workstream. This
// projection does not supply gate evidence, issue grants or authorise release.
export const academyQualification = {
  candidateId: "max-academy-endgame-study",
  title: "MAX Academy — Endgame Study",
  designation: {
    accountableOwner: "MAX Founder",
    authority: "Founder approval in this conversation — MAX-REVENUE-WP003-CONTINUATION-04",
    releaseAuthority: "MAX Founder",
    legalOwnershipVerified: false,
  },
  provenance: {
    lessonCommit: "d58e5d9e2bba5353543cfa973115b31d0554a14f",
    lessonSource: "apps/marketplace/src/chess/academyLessons.ts",
    draftSha256: "51f4de7f22dfab7315a41c8eb9c12cd68d90996510fe74203d98387a02910204",
    replayedSolutions: { mate: 4, stalemate: 1 },
  },
  technicalReadiness: "Private draft verified",
  evidenceReadiness: "Independent records and scoped reviewer appointments outstanding",
  status: "HELD",
} as const;

const academyEvidenceRequirements = ([
  { gate: "Ownership", status: "AUTHORITY_REQUIRED", reviewer: "Independent ownership reviewer",
    custodian: "MAX Founder (designation); original title and Factory record custodians unconfirmed",
    localBasis: "The Founder designated the accountable owner. The designation does not verify legal or IP ownership.",
    sources: [academyQualification.designation.authority, "apps/worker/d1/migrations/0040_project_factory_handoff.sql"],
    access: "Authorised original ownership record or owner-approved private projection; authenticated Portal access for the exact Factory project.",
    needed: "Supply the original legal or IP ownership record and obtain an independent review. The local Factory linkage already exists." },
  { gate: "Release", status: "MISSING", reviewer: "Independent QA and release verifier",
    custodian: "MAX Founder (release authority); final artifact custodian unconfirmed",
    localBasis: "Only the private study is verified. No signed release decision or final version is on record.",
    sources: ["MAX-CHESS-REMEDIATION-002/RELEASE-READINESS.md", "apps/worker/d1/proposals/marketplace-pilot/02_artifacts.sql"],
    access: "Scoped read access to the Factory release decision and approved artifact manifest.",
    needed: "Supply the final operation, version, QA record, digest and immutable custody, and record separate release approval." },
  { gate: "Rights", status: "MISSING", reviewer: "Independent rights and licensing reviewer",
    custodian: "Original rights holder and records custodian unconfirmed",
    localBasis: "The lesson source and chess.js dependency are traceable. Permission for the finished offering has not been verified.",
    sources: [academyQualification.provenance.lessonSource, "docs/engineering/PRIVATE_INVENTORY_RESEARCH.md", "package-lock.json"],
    access: "Owner-approved access to original grants. The private inventory projection requires a live Governor session and a scoped snapshot grant.",
    needed: "Inspect permissions for lesson text, diagrams and dependencies, including territory and channel limits." },
  { gate: "Demand", status: "MISSING", reviewer: "Independent market evidence reviewer",
    custodian: "Marketplace Operations for enquiries; original buyer evidence custodian unconfirmed",
    localBasis: "The repository provides enquiry history and synthetic fixtures. Neither supplies genuine demand for this candidate.",
    sources: ["apps/worker/d1/migrations/0059_marketplace_publications.sql"],
    access: "Authorised, minimised existing enquiry or private research records; no outreach authorised.",
    needed: "Obtain original dated buyer evidence linked to this offer, with market, segment and requested units." },
  { gate: "Distribution", status: "AUTHORITY_REQUIRED", reviewer: "Independent channel and rights reviewer",
    custodian: "Proposed Marketplace channel; accountable channel custodian unconfirmed",
    localBasis: "WP003 can assess an unpublished mapping. An approved channel, territories and supply have not been confirmed.",
    sources: ["portal-os/revenue-matrix.ts", "docs/engineering/PRIVATE_INVENTORY_RESEARCH.md"],
    access: "Approved private access to the channel decision and the original rights grants.",
    needed: "Verify audience, channel, rights territory and supply evidence against the final release." },
  { gate: "Delivery", status: "MISSING", reviewer: "Independent fulfilment reviewer",
    custodian: "Marketplace delivery and storage custodians; authorised recipient record not identified",
    localBasis: "A synthetic entitled account received the exact draft. No genuine delivery is on record.",
    sources: ["tests/integration/marketplace-artifacts.spec.ts", "apps/worker/d1/proposals/marketplace-pilot/02_artifacts.sql"],
    access: "Authorised minimised fulfilment audit and separately obtained recipient receipt for the final artifact.",
    needed: "Verify authorised delivery and independent receipt of the final version and digest." },
  { gate: "Quote", status: "MISSING", reviewer: "Independent commercial terms verifier",
    custodian: "Commerce and Finance records; candidate quote authority unconfirmed",
    localBasis: "The reviewed offer contract records terms. No approved Academy quote or costing was found.",
    sources: ["apps/worker/d1/migrations/0058_marketplace_reviewed_offers.sql", "portal-os/revenue-activation.ts"],
    access: "Authorised read access to the signed quote, cost evidence and corresponding offer revision.",
    needed: "Verify approved positive price, currency, costs, validity, delivery and refund terms." },
  { gate: "Marketplace", status: "AUTHORITY_REQUIRED", reviewer: "Independent Marketplace release verifier",
    custodian: "Marketplace Operations for listing records; MAX Founder retains release authority",
    localBasis: "The offline inspector holds unpublished mappings. The candidate has no verified current published listing.",
    sources: ["scripts/inspect-marketplace.mjs", "apps/worker/d1/migrations/0059_marketplace_publications.sql"],
    access: "Authorised release and listing references with a scoped offline Marketplace snapshot.",
    needed: "After separate release authorisation, independently verify the matching published listing and payable offer." },
  { gate: "Attribution", status: "MISSING", reviewer: "Independent creator and beneficiary records reviewer",
    custodian: "Marketplace creator register; original identity and beneficiary custodians unconfirmed",
    localBasis: "Git traces the lesson contribution. Creator credit and beneficiary authority have not been verified.",
    sources: ["apps/worker/d1/migrations/0006_ecosystem.sql", "docs/engineering/PRIVATE_INVENTORY_RESEARCH.md"],
    access: "Authorised private access to contributor, ownership and beneficiary records scoped to the exact offering.",
    needed: "Verify creator, owner, channel and beneficiary lineage against the approved release." },
] as const);

// Requirements only: no source identifier, data-access grant, appointment or review
// is supplied by this projection. Existing repository references may verify technical
// facts; they do not identify the required original for a genuine WP003 gate.
const academyReviewScope = {
  Ownership: {
    originalRecord: "Original instrument establishing legal or IP title to this offering; title register or original custodian not established.",
    minimumDisclosure: "Read the relevant title clauses or certified excerpt: record reference, applicable assets, rights holder, effective date, scope and signature verification.",
    independentOf: "Claimants, the designation issuer, and the evidence producer.",
    verify: "Trace the rights holder and scope to the lesson artifacts and offering ID; record legal title separately from accountable-owner designation.",
  },
  Release: {
    originalRecord: "Founder’s final release decision, QA sign-off and immutable artifact manifest for the same release. Factory and artifact contracts are located; original record IDs are unknown.",
    minimumDisclosure: "Read the decision and QA references, authority, decision time, release/version, digest, immutable generation and applicable limitations. Inspect final bytes only if separately approved.",
    independentOf: "Artifact authors, release operators, and release decision makers.",
    verify: "Match QA and signed Founder approval to the exact final version, digest and immutable generation. Exclude the unreleased draft.",
  },
  Rights: {
    originalRecord: "Original signed licences or permissions covering the offering’s lesson text, diagrams and dependencies; original holders and grant IDs are unknown.",
    minimumDisclosure: "Read only relevant signed clauses or certified excerpts: asset, holder, permissions, use/channel, territory, term, expiry and revocation reference.",
    independentOf: "Rights claimants, grant issuers, and licence negotiators.",
    verify: "Reconcile asset-level permissions and restrictions with the final release and proposed distribution, including expiry or revocation.",
  },
  Demand: {
    originalRecord: "Existing dated primary buyer evidence for this candidate. Marketplace enquiry records are a possible source; no original buyer record has been identified.",
    minimumDisclosure: "Read an authorised redacted original or extract with source reference, date, candidate, segment, market, requested quantity and commitment level; suppress contact data.",
    independentOf: "Lead generation, sellers submitting the evidence, and authors of the demand assessment.",
    verify: "Corroborate authentic buyer intent, date and candidate match; exclude fixtures, forecasts, duplicates and unrelated enquiries.",
  },
  Distribution: {
    originalRecord: "Original approved channel decision, territory rights and supply or fulfilment commitment. Marketplace is a proposed channel only; approval IDs are unknown.",
    minimumDisclosure: "Read only approval reference/date, authorised channel/audience, territories, associated rights references, availability and limits.",
    independentOf: "Route selection, rights negotiations, and channel commitments.",
    verify: "Match the approved channel to the final release, audience, territories, active rights and evidenced supply.",
  },
  Delivery: {
    originalRecord: "Existing genuine fulfilment audit event and independent recipient acknowledgement for the final bytes; Marketplace/storage are potential sources, with no matching IDs.",
    minimumDisclosure: "Read timestamped event and receipt references, scoped entitlement/recipient alias, release/version, digest and outcome. Exclude access tokens, customer contacts and payment data.",
    independentOf: "Delivery and storage operators, the evidence submitter, and the recipient acting as witness.",
    verify: "Corroborate authorised receipt from the independent acknowledgement against the same final release, bytes and retrieval audit.",
  },
  Quote: {
    originalRecord: "Approved candidate quote, supporting cost approval and matching offer revision; the Commerce/Finance and Marketplace contracts exist, but record IDs are unknown.",
    minimumDisclosure: "Read approval and revision references, price, currency, validated cost or approved aggregate, validity, delivery, exclusions, and refund terms.",
    independentOf: "Quote authors, pricing approvers, and commercial negotiators.",
    verify: "Match the signed current quote and positive price to its release and offer revision, with approved costs and terms.",
  },
  Marketplace: {
    originalRecord: "Current published listing revision and matching payable offer and release after separate authorisation. No genuine candidate publication ID is established.",
    minimumDisclosure: "Read a candidate-only snapshot projection: listing/revision ID and state, linked candidate/release/offer IDs, current price/currency and effective time. Exclude other customers and listings.",
    independentOf: "Listing submitters, release approvers, and publishing operators.",
    verify: "Confirm actual current publication, version and matching payable offer under WP003. Paused Factory and unpublished mappings are insufficient.",
  },
  Attribution: {
    originalRecord: "Original creator, contribution and verified owner/channel/beneficiary mapping tied to the approved release. Git contribution is traceable; original mapping IDs are unknown.",
    minimumDisclosure: "Read contribution references, role and identity aliases, mapping and approval references, scope and effective date. Exclude legal-ID copies, bank details and unrelated terms.",
    independentOf: "Creators, claimants, beneficiaries, and mapping authors.",
    verify: "Corroborate creator, owner, distribution and beneficiary lineage against the originals and the same release.",
  },
} as const satisfies Record<(typeof academyEvidenceRequirements)[number]["gate"], {
  originalRecord: string; minimumDisclosure: string; independentOf: string; verify: string;
}>;

export const academyReviewHandling = {
  access: "Read-only for exact approved records or certified, minimised excerpts; no listing, bulk export or authority to query an entire database.",
  destination: "Custodian-approved private workspace restricted to the named, approved reviewer and custodian; no destination is approved in this snapshot. No Git, public links or shared fixtures.",
  retention: "Keep originals with the custodian. Redact unrelated identities and secrets, record authorised reads, and retain or delete working excerpts under the custodian’s recorded schedule. No collection before approval.",
  reviewOutput: "Record candidate, gate, evidence reference/version and date, distinct review reference and date, decision and reasons, and grant/independence check. Return references and findings, not protected document bodies.",
} as const;

export const academyEvidenceRequests = academyEvidenceRequirements.map(request => ({
  ...request,
  reviewerDelegation: null,
  reviewScope: { candidateId: academyQualification.candidateId, gate: request.gate, ...academyReviewScope[request.gate] },
  progress: {
    originalRecordId: null,
    access: "not-established",
    evidenceReviewed: false,
    reviewerAppointed: false,
    reviewCompleted: false,
    gateVerified: false,
  },
} as const));

// Single candidate authorised by CONTINUATION-05. The product ID is reserved
// for private registration and is never eligible for ordinary Factory grants.
export const academyFactoryRegistration = {
  productId: academyQualification.candidateId,
  auditId: "factory-registration-" + academyQualification.candidateId,
  eventType: "factory_candidate_registered",
  details: JSON.stringify({
    version: 1,
    candidateId: academyQualification.candidateId,
    designation: academyQualification.designation,
    provenance: academyQualification.provenance,
    releaseAuthorised: false,
  }),
} as const;

export interface AcademyFactoryRow {
  productId: string | null;
  stage: string | null;
  productStatus: string | null;
  auditId: string | null;
  role: string | null;
  resource: string | null;
  eventType: string | null;
  details: string | null;
  registeredAt: string | null;
  hasRun: number;
  hasRelease: number;
}

export function academyFactoryState(row: AcademyFactoryRow | null) {
  return privateFactoryState(row, academyFactoryRegistration);
}

export function privateFactoryState(row: AcademyFactoryRow | null, expected: {
  productId: string; auditId: string; eventType: string; details: string;
}) {
  const registered = row?.productId === expected.productId && row.stage === "Idea"
    && row.productStatus === "Paused" && row.auditId === expected.auditId
    && row.role === "Governor" && row.resource === expected.productId
    && row.eventType === expected.eventType && row.details === expected.details
    && !!row.registeredAt && row.hasRun === 0 && row.hasRelease === 0;
  return {
    candidateId: expected.productId,
    state: registered ? "registered" as const
      : row && (row.productId || row.auditId || row.hasRun || row.hasRelease) ? "conflict" as const : "unregistered" as const,
    productId: registered ? row.productId : null,
    auditId: registered ? row.auditId : null,
    registeredAt: registered ? row.registeredAt : null,
    releaseAuthorised: false as const,
  };
}

import { inspectMarketplace,readMarketplace } from "../marketplace-domain";
import { contract, marketplaceDomains, type RuntimeProof } from "../../../../icvs/mmos/runtime.js";
import { academyQualification } from "../../../../icvs/mii-readiness.js";
import { requests } from "../../../../icvs/mmos/acquisition.js";
import { qualificationGates } from "../../../../portal-os/revenue-activation.js";
import { assessIntake, permitsUse, type IntakeAssessment } from "../../../../icvs/mmos/supply.js";
import { paymentReport } from "../../../../icvs/mmos/payment-evidence.js";
import { entitlementRehearsal } from "../../../../icvs/mmos/entitlement-rehearsal.js";
import { checkCommercialDelegation } from "../../../../icvs/mmos/revenue-authority.js";
import { dependencyOrder, localSnapshotEnvironment, type NodeResult } from "../../../../icvs/mii-snapshots.js";
import { sha256 } from "../access.js";
import type { Env } from "../types.js";

const content = (project: string) => JSON.stringify({ synthetic: true, project, version: "v1" });
function requireProof(value: unknown): asserts value {
  if (!value) throw Error("Marketplace supply drill failed");
}

// The fixtures have no Factory registration or independently authenticated review.
async function fixture(project: string, bytes = content(project), output = "fixture:" + project, version = "v1") {
  const digest = await sha256(bytes);
  const producer = output + ":producer";
  return assessIntake({
    origin: { environment: localSnapshotEnvironment, project }, offering: output, producer,
    artifacts: [{ output, digest, capability: "synthetic-read", projectId: output, reviewId: "fixture-only" }],
    supply: { output, digest, version, territory: "sandbox", usage: "test", channel: "private",
      delivery: "memory", from: 1, until: 60000,
      evidence: [{ gate: "rights", output, digest, producer, status: "synthetic", expires: 60000 }] },
  }, 10);
}

async function drill(row: IntakeAssessment, bytes = content(row.origin.project)) {
  const { supply, offering } = row;
  const terms = { offerId: offering, productId: offering, releaseId: offering + ":" + supply.version,
    creatorId: row.origin.project, revision: 1, priceMinor: 0, currency: "USD" };
  const stamp = { ...terms, source: "synthetic", ownerScope: "fixture-customer" };
  const event = { mode: "synthetic", state: "captured", at: 10, customer: stamp.ownerScope,
    offerId: offering, revision: 1, orderId: "fixture-order", sessionId: "fixture-session", attemptId: "fixture-attempt",
    eventId: "fixture-event", captureId: "fixture-only", amount: 0, currency: terms.currency } as const;
  const model = entitlementRehearsal({ ...terms, mode: "synthetic", extension: row.origin.project,
    capabilities: [supply.usage], opensAt: 1, expiresAt: supply.until, durationMs: 1000 }, {
    asOf: 10, reports: [], receipts: [], review: { ...stamp, id: "review", at: 2, expiresAt: 20 },
    order: { ...stamp, id: "snapshot", at: 5, acceptedAt: 5, version: 1, reviewId: "review", status: "pending", orderId: event.orderId },
  }, event.attemptId, event.sessionId);
  const audit: string[] = [];
  const attempt = async (buyer: string, bytes: string, at: number, channel = supply.channel) => {
    const outcome = !permitsUse(supply, { ...supply, channel }, at) ? "RESTRICTED"
      : !model.permits(buyer, event.orderId, supply.usage, at) ? "DENIED"
      : await sha256(bytes) !== supply.digest ? "CORRUPT" : "BYTES_VERIFIED";
    audit.push(outcome);
    return outcome;
  };
  requireProof(await attempt(event.customer, bytes, 8) === "DENIED");
  requireProof(model.provision(event, 10) === "PROVISIONED" && model.provision(event, 10) === "REPLAY");
  requireProof(await attempt(event.customer, bytes, 11, "public") === "RESTRICTED");
  requireProof(await attempt("other", bytes, 11) === "DENIED");
  requireProof(await attempt(event.customer, bytes + "!", 12) === "CORRUPT");
  requireProof(await attempt(event.customer, bytes, 13) === "BYTES_VERIFIED");
  requireProof(model.decide("fixture-reviewer", "REVOKED", 14));
  requireProof(await attempt(event.customer, bytes, 15) === "DENIED");
  return [terms.releaseId, ...audit, "Synthetic attribution: " + terms.creatorId + " / " + supply.digest];
}

// The existing offline lineage model requires a positive unit amount.
// This sentinel is never a quote and never reaches checkout or a database.
function financeDrill(candidate: string) {
  const terms = { offerId: candidate, releaseId: "fixture-only", productId: candidate, creatorId: "synthetic",
    ownerScope: "fixture", revision: 1, currency: "USD", priceMinor: 1 };
  const review = { ...terms, at: 1, expiresAt: 10, source: "Marketplace review", id: "review" };
  const order = { ...terms, at: 3, acceptedAt: 2, source: "Marketplace order", reviewId: review.id,
    id: "order", orderId: "order", version: 1, status: "paid" as const };
  const line = { minor: terms.priceMinor, currency: terms.currency, orderId: order.id };
  const input = { review, order, asOf: 10, reports: [{ ...order, source: "Revenue projection" }],
    receipts: [
      { ...line, at: 5, kind: "settlement", source: "Settlement line", id: "line", parentId: "capture" },
      { ...line, at: 6, kind: "payout", source: "Payout", id: "payout", parentId: "line" },
      { ...line, at: 7, kind: "bank", source: "Bank receipt", id: "bank", parentId: "payout" },
    ] as const };
  const event = { orderId: order.id, eventId: "event", sessionId: "fixture", captureId: "capture",
    at: 4, currency: terms.currency, amount: terms.priceMinor, state: "captured" as const };
  const match = paymentReport(input, event.sessionId, [event]);
  requireProof(!match.issues.length && !match.lineage.exceptionCount);
  requireProof(paymentReport(input, event.sessionId, [event, event]).issues.includes("Duplicate event"));
  requireProof(paymentReport({ ...input, receipts: input.receipts.slice(0, 2) }, event.sessionId, [event]).lineage.exceptionCount > 0);
  requireProof(paymentReport(input, event.sessionId, [event, { ...event, eventId: "refund", at: 8,
    state: "refunded", refunded: event.amount }]).issues.includes("Refund requires net reconciliation"));
  return "Synthetic only: capture → settlement → payout → bank matched; duplicate, missing bank and refund held. No revenue.";
}

export async function supplyCheck(env: Env, op: string, parents: readonly NodeResult[], assessRuntime = false, version = ""): Promise<NodeResult | undefined> {
  const academy = ["wp010-v1", "wp011-v1", "wp011-r2", "wp012-v1", "wp013-v1","wp014-v1","wp015-v1","wp016-v1"].includes(version);
  const pass = (evidence: string, extra: Partial<NodeResult> = {}): NodeResult => ({
    requirementId: op, observedAt: new Date().toISOString(), state: "passed", gap: "SATISFIED",
    disposition: "executed", evidence, ...extra,
  });
  if (op === "acquisition") {
    const rows = requests(true);
    dependencyOrder(rows.map(row => ({ id: row.id, dependsOn: row.needs })));
    requireProof(qualificationGates.every(g => rows.filter(row => row.gate === g).length === 5));
    return pass(rows.length + " scoped requests prepared. No access, verification, registration or release granted.");
  }
  if (op === "games-package" || op === "media-package") {
    const intake = await fixture(op === "games-package" ? "MAX-GAMES" : "MAX-MEDIA");
    requireProof(intake.gates.length === 9 && intake.gates.every(row => !row.verified && row.disposition !== "VERIFIED"));
    return pass("Synthetic package only. WP003 HELD; no Factory registration or release.", { intake });
  }
  if (op === "rights-boundary") {
    const [games, media] = parents.map(row => row.intake);
    requireProof(games && media && games.origin.project !== media.origin.project);
    const terms = games.supply;
    requireProof(permitsUse(terms, terms, 10) && !permitsUse(terms, terms, terms.until));
    for (const key of ["channel", "territory", "usage", "delivery"])
      requireProof(!permitsUse(terms, { ...terms, [key]: "other" }, 10));
    const mixed = await assessIntake({ ...games, producer: "fixture", supply: { ...terms, evidence: media.supply.evidence } }, 10)
      .then(() => true, () => false);
    requireProof(!mixed && checkCommercialDelegation(null, null, { scope: games.offering, action: "publish" }, 10) === "founder-required");
    return pass("Rejected mixed origins, expired terms, out-of-scope uses and automatic publication. No rights established.");
  }
  if (op === "delivery-drill") {
    const packages = parents.flatMap(row => row.intake ? [row.intake] : []);
    requireProof(packages.length === 2);
    const deliveryAudit = (await Promise.all(packages.map(row => drill(row)))).flat();
    if (academy) {
      requireProof(env.MARKETPLACE_DOMAIN === "isolated-test" && env.MII_INSTALL);
      const response = await env.MII_INSTALL.fetch("https://local.invalid/private-study",
        { redirect: "manual", signal: AbortSignal.timeout(5000) });
      const bytes = await response.text();
      requireProof(response.ok && await sha256(bytes) === academyQualification.provenance.draftSha256);
      const study = await fixture("MAX-ACADEMY", bytes, academyQualification.candidateId, "private-draft");
      deliveryAudit.push(financeDrill(study.offering), ...await drill(study, bytes));
    }
    return pass("Synthetic only: unentitled and revoked access denied, corrupted bytes rejected, retry verified. No real delivery.",
      { deliveryAudit });
  }
  if (op === "service-boundary") {
    if (env.MARKETPLACE_DOMAIN) {
      requireProof(await inspectMarketplace(env));
      return pass("Marketplace-owned enquiry schema confirmed by private control. No booking or settlement approval.");
    }
    await env.DB.prepare("SELECT o.customer_id,a.stage,a.version FROM marketplace_opportunities o JOIN marketplace_opportunity_activity a ON o.id=a.opportunity_id LIMIT 0").all();
    return pass("Portal enquiry and activity columns present. Capacity, confirmed booking, cancellation, beneficiary and settlement contracts unverified.");
  }
  if (op === "hosting-boundary") {
    if (!env.MII_INSTALL) return { ...pass("Disposable configuration inspection binding missing."), state: "blocked", disposition: "waiting", gap: "BLOCKED" };
    const response = await env.MII_INSTALL.fetch("https://local.invalid/readiness", { redirect: "manual", signal: AbortSignal.timeout(30000) });
    const facts = await response.json<Record<string, unknown>>();
    requireProof(response.ok && ["shared", "stagingPortal", "identity", "payments", "downloads"].every(k => typeof facts[k] === "boolean"));
    const evidence = "Repository declarations only: shared production D1=" + facts.shared + ", staging Portal reference=" +
      facts.stagingPortal + ", identity=" + facts.identity + ", payments=" + facts.payments + ", downloads=" + facts.downloads +
      ". Provider agreements, deployment and hosted operation unverified.";
    if (!assessRuntime) return pass(evidence);
    const market = env.MII_MARKETPLACE;
    requireProof(market && typeof facts.artifact === "string" && typeof facts.configDigest === "string" &&
      [facts.artifact, facts.configDigest].every(v => /^[a-f0-9]{64}$/.test(v)));
    let domains: RuntimeProof["domains"];
    if (env.MARKETPLACE_DOMAIN) {
      const hosted = facts.dependencies as NonNullable<RuntimeProof["domains"]>["hosted"];
      requireProof(Array.isArray(hosted?.production) && hosted.production.length && Array.isArray(hosted.staging) && hosted.staging.length);
      const staffTables = await env.DB.prepare("SELECT count(*) n FROM sqlite_schema WHERE name IN ('customer_accounts','marketplace_orders','customer_sessions','customer_library')").first<number>("n");
      requireProof(staffTables === 0 && !env.MARKETPLACE_DB && await inspectMarketplace(env));
      domains = { manifest: marketplaceDomains, hosted, local: [
        "Portal D1: no customer accounts, sessions, orders or library; no Marketplace D1 binding.",
        "Authenticated private inspection: eight Marketplace schema checks; domain marker matched, no staff schema.",
      ] };
    }
    if(["wp012-v1","wp013-v1","wp014-v1","wp015-v1","wp016-v1"].includes(version)){
      const catalogue=await readMarketplace(env,"catalogue");
      requireProof(domains && catalogue.ok && Array.isArray(await catalogue.json()));
      domains!.local.push("Signed catalogue inspection verified in isolation. Provider settlement unverified.");
    }
    if(version==="wp011-r2"||["wp012-v1","wp013-v1","wp014-v1","wp015-v1","wp016-v1"].includes(version)){
      const feed=await readMarketplace(env,"events/0");
      const page=await feed.json<{events:{seq:number;environment:string}[];next:number}>();
      requireProof(domains && feed.ok && Array.isArray(page.events) && page.events.length===page.next &&
        page.events.every((e,i)=>e.seq===i+1 && e.environment===env.MARKETPLACE_DOMAIN));
      domains!.local.push("Private signed event feed verified: "+page.next+" local transitions. Hosted staging not activated.");
    }
    const samples: number[] = [];
    const started = Date.now();
    const concurrency = 4;
    for (let batch = 0; batch < 4; batch++) {
      await Promise.all(Array.from({ length: concurrency }, async () => {
        const start = Date.now();
        const result = await market.fetch("https://marketplace.invalid/api/products?limit=1",
          { redirect: "manual", signal: AbortSignal.timeout(5000) });
        requireProof(result.status === 200 && Array.isArray((await result.json<{ items: unknown[] }>()).items));
        samples.push(Date.now() - start);
      }));
    }
    const elapsedMs = Date.now() - started;
    const healthy = await env.DB.prepare("SELECT COUNT(*) AS n FROM access_audit").first<number>("n");
    requireProof(typeof healthy === "number" && healthy > 0);
    return pass(evidence, { runtimeProof: {
      contract, domains, runtime: "Miniflare", environment: "isolated-test", application: "MAX-MARKETPLACE",
      artifact: facts.artifact, version: academy ? version : domains ? "wp009-v1" : "wp008-v1", configuration: facts.configDigest,
      checks: { productionConfig: facts.productionConfig === true, stagingConfig: facts.stagingConfig === true,
        productionDatabaseSeparate: facts.shared === false, stagingDatabaseSeparate: facts.stagingSeparate === true,
        stagingServiceSeparate: facts.stagingPortal === false, customerIdentityBound: facts.identity === true,
        paymentsBound: facts.payments === true, downloadsBound: facts.downloads === true },
      storage: "Local D1: journal query and customer catalogue reads passed",
      capacity: "CAPACITY_NOT_VERIFIED",
      benchmark: { kind: "synthetic", concurrency, requests: samples.length, elapsedMs, errors: 0,
        requestsPerSecond: elapsedMs ? Math.floor(samples.length * 1000 / elapsedMs) : null,
        p95Ms: samples.sort((a,b) => a-b)[Math.ceil(samples.length * 0.95) - 1] },
    } });
  }
}

import { operations } from "./marketplace-operations.mjs";
import { academyEvidenceRequests, academyFactoryRegistration, academyFactoryState, academyQualification, academyReviewHandling } from "../icvs/mii-readiness.ts";
import { factoryRegistrationQuery } from "../services/factory/registration-query.ts";
import { inspectPortfolio } from "./marketplace-portfolio.mjs";
// Private offline comparison only. Never mint evidence or change a gate.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const portfolio = args[0] === "--portfolio";
const [snapshot, packet, timestamp] = portfolio ? args.slice(1) : args;
const length = args.length - Number(portfolio);
if (!(length === 3 && /^\d+$/.test(timestamp)) && !(portfolio && length === 1 && snapshot)) {
  throw new Error("Usage: node scripts/inspect-marketplace.mjs [--portfolio] SNAPSHOT.sqlite PACKET.json EPOCH_MS | --portfolio SNAPSHOT.sqlite");
}
const evaluator = fileURLToPath(new URL("./rehearse-revenue.sh", import.meta.url));
const assessment = packet && JSON.parse(execFileSync("bash", [evaluator, "--activation", packet, timestamp], {
  encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
}));
const db = new DatabaseSync(snapshot, { readOnly: true });
try {
  db.exec("PRAGMA trusted_schema=OFF; BEGIN");
  if (portfolio) {
    console.log(JSON.stringify(inspectPortfolio(db, assessment || null), null, 2));
    // This view inventories evidence; it never signifies a qualification or launch decision.
    process.exitCode = 2;
  } else {
    compare();
  }
} finally {
  db.close();
}

function compare() {
  const monitoring = operations(db);
  const query = readFileSync(new URL("./marketplace-evidence.sql", import.meta.url), "utf8");
  const records = db.prepare(query).all().map(row => ({
    ...row, observations: JSON.parse(row.observations),
  }));
  const releases = new Map(records.filter(r => r.kind === "release").map(r => [r.reference, r]));
  const candidate = assessment.offerings.find(o => o.id === academyFactoryRegistration.productId);
  const factoryAcademy = candidate ? inspectFactory(candidate) : null;
  const checks = assessment.offerings.filter(o => o.route === "marketplace").map(o => {
    const listing = o.catalogue;
    const row = releases.get(listing?.releaseId);
    const discrepancies = [];
    if (!row) discrepancies.push("No corresponding payable release in snapshot");
    else {
      if (row.digest !== o.trace.assetDigest) discrepancies.push("Asset digest mismatch");
      if (row.slug !== listing.slug || row.observations.creator !== listing.creator)
        discrepancies.push("Listing or creator slug mismatch");
      if (row.price_minor !== listing.priceMinor || row.currency !== listing.currency)
        discrepancies.push("Catalogue price mismatch");
      const published = db.prepare("SELECT unixepoch(?) * 1000 AS ms").get(row.published_at).ms;
      if (row.withdrawn_at !== null || published === null || published > assessment.asOf ||
          listing.status !== "published") discrepancies.push("Current publication not established");
      const offer = row.observations;
      if (!offer.currentOffer) discrepancies.push("Offer unavailable in checkout view");
      if (monitoring.pilot === "present" && (!offer.artifactVersion || offer.artifactDigest !== o.trace.assetDigest))
        discrepancies.push("Missing or mismatched current delivery artifact");
      if (offer.qualification !== "eligible" || offer.startsAt > assessment.asOf || offer.endsAt <= assessment.asOf ||
          row.currency !== "USD" || row.price_minor <= 0 || row.price_minor > 99999999)
        discrepancies.push("No current paid pilot offer");
    }
    const capacity = { requested: o.demandUnits, available: o.supplyUnits, reserved: false };
    if (o.kind === "service") discrepancies.push("Service booking and fulfilment are not established by virtual checkout");
    return { id: o.id, kind: o.kind, capacity, releaseId: listing?.releaseId, requirements: o.qualification.requirements,
      evaluatorBlockers: o.blockers, discrepancies };
  });
  console.log(JSON.stringify({ mode: assessment.mode, asOf: assessment.asOf,
    scope: "Offline observations only; no approval or proof of settlement",
    launchAuthority: assessment.launchAuthority, checks, records, monitoring, ...(factoryAcademy && { factoryAcademy }) }, null, 2));
  if (factoryAcademy?.blockers.length || monitoring.attention || !checks.length || checks.some(c => c.discrepancies.length || c.evaluatorBlockers.length))
    process.exitCode = 2;
}

function inspectFactory(candidate) {
  const expected = academyFactoryRegistration;
  const registration = academyFactoryState(db.prepare(factoryRegistrationQuery).get(expected.productId, expected.auditId));
  const blockers = [];
  if (registration.state !== "registered") blockers.push("Private Factory registration is missing or conflicts with the canonical record");
  else if (candidate.project !== registration.productId) blockers.push("WP003 project reference does not match the registered Factory product");
  // The registered digest is a private draft, not a final release digest.
  blockers.push("Founder release authorisation is not recorded by private registration");
  return {
    ...registration,
    designation: registration.state === "registered" ? academyQualification.designation : null,
    provenance: registration.state === "registered" ? academyQualification.provenance : null,
    qualificationStatus: academyQualification.status,
    reviewHandling: academyReviewHandling,
    gates: academyEvidenceRequests.map(({ status, ...request }) => ({
      ...request, evidenceStatus: status,
      suppliedPacketDisposition: candidate.qualification.requirements.find(
        item => item.gate === (request.gate === "Ownership" ? "owner" : request.gate.toLowerCase()),
      ).disposition,
    })),
    blockers,
  };
}

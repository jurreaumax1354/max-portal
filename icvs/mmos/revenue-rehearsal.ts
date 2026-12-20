import { matrixVersion } from "../../contracts/revenue/rehearsal";
import { assessMatrix } from "../../portal-os/revenue-matrix";
import { commercialRehearsal } from "./commercial";
import { reconcileExercise, type Movement } from "./finance";
import { checkCommercialDelegation } from "./revenue-authority";
import { revenueExceptions } from "./revenue-exceptions";
import { departments, roles } from "./roster";

export type SettlementCase = "missing" | "matched" | "in-transit" | "mismatch";
type Selection = { settlement?: SettlementCase; deliveryDigest?: string; demandId: string; capabilityId: string; channelId: string; consent: boolean };

export function revenueRehearsal(input: unknown, asOf: number, selection?: Selection, includeExceptions = false) {
  const opportunities = assessMatrix(input, asOf);
  const brief = {
    version: matrixVersion,
    mode: "synthetic-rehearsal",
    asOf,
    demandSignals: opportunities.length,
    readyForReview: opportunities.filter(row => row.status === "ready-for-review").length,
    actualRevenue: null,
    launchAuthority: "founder-required",
  } as const;
  const noFinance = (reference: string) => includeExceptions
    ? { exceptionSummary: revenueExceptions(reference) } : {};
  if (!selection) return { brief, opportunities, ...noFinance(matrixVersion) };
  if (typeof selection.consent !== "boolean") throw new Error("Explicit fixture consent required");
  const opportunity = opportunities.find(row => row.demand.id === selection.demandId);
  const match = opportunity?.matches.find(candidate => candidate.capability.id === selection.capabilityId);
  const channel = match?.routes.find(route => route.id === selection.channelId);
  if (!opportunity || !match || !channel || match.blockers.length || channel.blockers.length)
    throw new Error("Select a qualified match and a current channel");
  const { capability: c } = match;
  const offer = { ...c.release, priceMinor: c.quote.priceMinor, currency: c.quote.currency, expires: c.quote.expiresAt };
  const desk = commercialRehearsal(offer);
  const delegated = (index: number, evidence: string) => {
    const unit = departments[index].slice(0, 3);
    const action = roles[index];
    const scope = opportunity.demand.id;
    const id = "training:I" + unit.slice(1);
    if (checkCommercialDelegation(
      { id, unit, qualification: { ref: "fixture-training", expiresAt: offer.expires } },
      { id: "fixture-grant", principalId: id, scope, action, validFrom: asOf, expiresAt: offer.expires, revoked: false },
      { action, scope },
      asOf,
    ) !== "within-routine-scope") throw new Error("Fixture delegation held");
    return { actor: id, department: unit, at: asOf, evidence };
  };

  desk.reviewRelease(delegated(2, c.evidence.ref), c.rights.ref, c.qa.ref);
  desk.approveOffer(delegated(3, c.release.terms), offer.version);

  if (channel.kind === "partner") {
    const diligence = delegated(7, channel.review.ref);
    desk.partner(diligence, channel.id, "prospect");
    desk.partner(diligence, channel.id, "qualified");
    desk.partner(diligence, channel.id, "proposal");
    return {
      brief, opportunities, ...noFinance(selection.demandId),
      clientJourney: {
        ...desk.report(asOf), selection, disposition: "Founder agreement decision required",
        finance: null,
      },
    };
  }

  desk.plan(delegated(4, opportunity.demand.evidence.ref), asOf, 0, opportunity.demand.evidence.ref);
  desk.reviewCampaign(delegated(14, channel.review.ref), 0);
  const lead = "rehearsal-lead";
  desk.consent(delegated(5, "fixture-consent"), lead, selection.consent);
  if (!selection.consent) return {
    brief, opportunities, ...noFinance(selection.demandId),
    clientJourney: { ...desk.report(asOf), selection, disposition: "Suppressed by consent", finance: null },
  };

  desk.qualify(delegated(6, opportunity.demand.evidence.ref), lead);
  const orderId = "rehearsal-order";
  desk.observeOrder(delegated(9, "fixture-order-snapshot"), orderId, lead, offer);
  desk.open(delegated(8, "fixture-support-request"), "delivery-check", orderId, lead,
    asOf + Math.min(3600_000, offer.expires - asOf));
  desk.update(delegated(8, "fixture-support-triage"), "delivery-check", "D10");

  const { currency, priceMinor } = offer;
  const actor = delegated(10, "fixture-financial-evidence").actor;
  const common = { orderId, currency, actor };
  const receipt: Movement = { ...common, id: "fixture-capture", kind: "capture", minor: priceMinor };
  const movements = [receipt];
  const settlement = selection.settlement ?? "missing";
  if (!["missing", "matched", "in-transit", "mismatch"].includes(settlement))
    throw new Error("Unknown settlement fixture");
  if (settlement !== "missing") {
    if (!priceMinor) throw new Error("No settlement on a free order");
    movements.push(
      { ...common, kind: "settlement", id: "fixture-settlement", minor: priceMinor },
      { ...common, kind: "payout", id: "fixture-payout", settlementId: "fixture-settlement", minor: priceMinor },
    );
    if (settlement !== "in-transit") {
      movements.push({
        ...common, kind: "bank", id: "fixture-bank", payoutId: "fixture-payout",
        minor: settlement === "matched" ? priceMinor : priceMinor === 1 ? 2 : priceMinor - 1,
      });
    }
  }
  const order = { ...common, priceMinor, owner: lead, assetDigest: c.release.digest };
  const provider = { captureId: receipt.id, orderId, currency, captured: priceMinor, refunded: 0 };
  const finance = priceMinor > 0
    ? reconcileExercise(order, movements, provider)
    : null;
  const financialBrief = finance && {
    currency,
    capturedMinor: finance.captured,
    refundedMinor: finance.refunded,
    bankMatchedMinor: finance.bankMatched,
    close: finance.matched ? "matched" : "held",
    issues: finance.issues,
    discrepancyMinor: finance.discrepancy,
    settlementMinor: finance.settlement,
    payoutMinor: finance.providerPayout,
    deliveryCheck: finance.delivery(lead, selection.deliveryDigest ?? c.release.digest),
  };
  const attribution = {
    orderId, demandId: opportunity.demand.id, capabilityId: c.id, channelId: channel.id,
    release: offer.operationId, version: offer.version, campaignEvidence: opportunity.demand.evidence.ref,
  };
  const deliveryCase = { id: "delivery-check", dueAt: Math.min(asOf + 3600_000, offer.expires) };
  if (financialBrief?.deliveryCheck === "verified") {
    desk.update(delegated(9, "fixture-digest-match"), "delivery-check", "D09");
    desk.update(delegated(8, "fixture-support-resolution"), "delivery-check", "resolve");
  } else if (financialBrief?.deliveryCheck === "failed") {
    desk.update(delegated(9, "fixture-digest-mismatch"), "delivery-check", "D15");
  }
  return {
    brief, opportunities,
    ...(includeExceptions ? { exceptionSummary: finance
      ? revenueExceptions(orderId, order, movements, provider, finance)
      : revenueExceptions(orderId) } : {}),
    clientJourney: {
      ...desk.report(asOf), selection, attribution,
      support: {
        ...deliveryCase,
        owner: financialBrief?.deliveryCheck === "failed" ? "D15" : financialBrief ? "D09" : "D10",
        resolved: financialBrief?.deliveryCheck === "verified",
      },
      disposition: financialBrief?.deliveryCheck === "failed" ? "Delivery mismatch; governance review required"
        : finance?.matched ? "Synthetic receipts matched; independent review required"
        : finance ? "Financial close pending settlement evidence" : "Free order; check delivery separately",
      finance: financialBrief,
    },
  };
}

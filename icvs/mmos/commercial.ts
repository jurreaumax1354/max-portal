import type { ReleasePackage } from "../releases";

type Offer = Pick<
  ReleasePackage,
  "operationId" | "digest" | "priceMinor" | "currency"
> & { version: string; terms: string; expires: number };
type Review = {
  actor: string;
  department: string;
  evidence: string;
  at: number;
};
type PartnerState =
  | "prospect"
  | "qualified"
  | "proposal"
  | "agreement-reviewed"
  | "onboarded"
  | "renewal"
  | "terminated";
const partnerSteps: Record<PartnerState, PartnerState[]> = {
  prospect: ["qualified", "terminated"],
  qualified: ["proposal", "terminated"],
  proposal: ["agreement-reviewed", "terminated"],
  "agreement-reviewed": ["onboarded", "terminated"],
  onboarded: ["renewal", "terminated"],
  renewal: ["agreement-reviewed", "terminated"],
  terminated: [],
};

function ref(value: string) {
  if (typeof value !== "string" || !/^[A-Za-z0-9._:-]{1,160}$/.test(value))
    throw new Error("Expected an opaque fixture reference");
  return value;
}
function amount(value: number) {
  if (!Number.isSafeInteger(value) || value < 0)
    throw new Error("Invalid minor units");
  return value;
}

// One synthetic offer cohort per rehearsal. Department/actor claims are fixture
// inputs only; never use this model as a session, payment or approval authority.
export function commercialRehearsal(input: Offer) {
  const offer = { ...input };
  [offer.operationId, offer.version, offer.digest, offer.terms].forEach(ref);
  if (
    !/^[A-Z]{3}$/.test(offer.currency) ||
    !Number.isSafeInteger(offer.expires)
  )
    throw new Error("Invalid fixture offer");
  amount(offer.priceMinor);
  const history: (Review & { action: string; subject: string })[] = [];
  const leads = new Map<string, { consent: boolean; qualified: boolean }>();
  const orders = new Map<string, string>();
  const partners = new Map<string, PartnerState>();
  type Queue = "D09" | "D10" | "D11" | "D15";
  const cases = new Map<
    string,
    { order: string; owner: Queue; due: number; closed: boolean }
  >();
  let reviewer: string | undefined;
  let approved = false;
  let campaign:
    | { author: string; start: number; budget: number; reviewed: boolean }
    | undefined;

  function record(
    r: Review,
    department: string,
    action: string,
    subject: string,
  ) {
    if (
      r.department !== department ||
      !Number.isSafeInteger(r.at) ||
      r.at < (history[history.length - 1]?.at ?? 0)
    )
      throw new Error("Invalid role or time");
    history.push({
      actor: ref(r.actor),
      department,
      at: r.at,
      evidence: ref(r.evidence),
      action,
      subject: ref(subject),
    });
  }
  function eligible(at: number) {
    if (!approved || at >= offer.expires) throw new Error("Offer unavailable");
  }
  return {
    reviewRelease(r: Review, rights: string, qa: string) {
      if (reviewer) throw new Error("Already reviewed");
      record(r, "D03", `rights:${ref(rights)} qa:${ref(qa)}`, offer.version);
      reviewer = r.actor;
    },
    approveOffer(r: Review, version: string) {
      if (
        !reviewer ||
        approved ||
        reviewer === r.actor ||
        version !== offer.version ||
        r.at >= offer.expires
      )
        throw new Error("Offer review required");
      record(r, "D04", "offer reviewed", version);
      approved = true;
    },
    plan(r: Review, start: number, budgetMinor: number, audienceStudy: string) {
      eligible(start);
      if (campaign || !Number.isSafeInteger(start) || start < r.at)
        throw new Error("Invalid calendar");
      amount(budgetMinor);
      record(r, "D05", "draft campaign", audienceStudy);
      campaign = {
        author: r.actor,
        start,
        budget: budgetMinor,
        reviewed: false,
      };
    },
    reviewCampaign(r: Review, ceilingMinor: number) {
      if (
        !campaign ||
        campaign.reviewed ||
        campaign.author === r.actor ||
        campaign.budget > amount(ceilingMinor)
      )
        throw new Error("Campaign review blocked");
      eligible(r.at);
      record(r, "D15", "review only; no activation", offer.version);
      campaign.reviewed = true;
    },
    consent(r: Review, lead: string, granted: boolean) {
      if (typeof granted !== "boolean")
        throw new Error("Explicit consent required");
      record(r, "D06", granted ? "opt in" : "suppress", lead);
      leads.set(lead, { consent: granted, qualified: false });
    },
    qualify(r: Review, lead: string) {
      const entry = leads.get(lead);
      if (!entry?.consent || entry.qualified)
        throw new Error("Lead unavailable");
      record(r, "D07", "qualify opportunity", lead);
      entry.qualified = true;
    },
    observeOrder(r: Review, order: string, lead: string, snapshot: Offer) {
      eligible(r.at);
      if (
        !leads.get(lead)?.qualified ||
        orders.has(order) ||
        (Object.keys(offer) as (keyof Offer)[]).some(
          (k) => snapshot[k] !== offer[k],
        )
      )
        throw new Error("Check attribution, duplicate or price drift");
      record(r, "D10", `order observed:${lead}`, order);
      orders.set(order, lead);
    },
    partner(r: Review, id: string, next: PartnerState) {
      if (next === "agreement-reviewed" && r.actor !== "MAX")
        throw Error("Reserved review");
      const current = partners.get(id);
      if (current ? !partnerSteps[current].includes(next) : next !== "prospect")
        throw new Error("Invalid partner lifecycle");
      record(r, next === "agreement-reviewed" ? "D01" : "D08", next, id);
      partners.set(id, next);
    },
    open(r: Review, id: string, order: string, lead: string, due: number) {
      if (
        cases.has(id) ||
        orders.get(order) !== ref(lead) ||
        !Number.isSafeInteger(due) ||
        due <= r.at
      )
        throw new Error("Invalid support request");
      record(r, "D09", `case for:${order}`, id);
      cases.set(id, { order, owner: "D09", due, closed: false });
    },
    update(
      r: Review,
      id: string,
      next: Queue | "resolve" | "draft" | "feedback",
    ) {
      const item = cases.get(id);
      if (!item || item.closed !== (next === "feedback"))
        throw new Error("Case unavailable");
      if (next === "draft" || next === "resolve" || next === "feedback") {
        if (item.owner !== "D09") throw new Error("Await specialist handoff");
        record(r, "D09", next, id);
        if (next === "resolve") item.closed = true;
      } else {
        if (!["D09", "D10", "D11", "D15"].includes(next))
          throw new Error("Invalid queue");
        record(r, item.owner, `route:${next}`, id);
        item.owner = next;
      }
    },
    report(at: number) {
      if (
        !Number.isSafeInteger(at) ||
        at < (history[history.length - 1]?.at ?? 0)
      )
        throw new Error("Invalid report time");
      const audience =
        campaign?.reviewed && at >= campaign.start && at < offer.expires
          ? [...leads.values()].filter((x) => x.consent).length
          : 0;
      const overdue = [...cases]
        .filter(([, c]) => !c.closed && c.due <= at)
        .map(([id, c]) => `${c.owner} overdue case ${id}`);
      return {
        synthetic: true,
        offer: { ...offer },
        audience,
        leads: leads.size,
        converted: new Set(orders.values()).size,
        orders: orders.size,
        overdue,
        partnerships: [...partners],
        history: history.map((x) => ({ ...x })),
      };
    },
  };
}

export function commercialScenario() {
  const offer = {
    operationId: "sample",
    digest: "a".repeat(64),
    version: "v1",
    terms: "demo",
    priceMinor: 1200,
    currency: "USD",
    expires: 100,
  };
  const desk = commercialRehearsal(offer);
  let at = 0;
  const step = (department: string) => ({
    department,
    actor: "demo-" + department,
    evidence: "receipt-" + ++at,
    at,
  });
  desk.reviewRelease(step("D03"), "rights-demo", "qa-demo");
  desk.approveOffer(step("D04"), offer.version);
  desk.plan(step("D05"), 6, 0, "audience-study");
  desk.reviewCampaign(step("D15"), 0);
  desk.consent(step("D06"), "sample-lead", true);
  desk.qualify(step("D07"), "sample-lead");
  desk.observeOrder(step("D10"), "sample-order", "sample-lead", offer);
  desk.open(step("D09"), "sample-case", "sample-order", "sample-lead", 12);
  desk.update(step("D09"), "sample-case", "D11");
  desk.partner(step("D08"), "sample-supplier", "prospect");
  desk.partner(step("D08"), "sample-supplier", "qualified");
  at = 12;
  const report = desk.report(at);
  return {
    order: Object.freeze({
      orderId: "sample-order",
      owner: "sample-lead",
      assetDigest: offer.digest,
      priceMinor: offer.priceMinor,
      currency: offer.currency,
    }),
    supportReport: () => desk.report(at),
    recoverCase() {
      desk.update(step("D11"), "sample-case", "D09");
      desk.update(step("D09"), "sample-case", "resolve");
      return desk.report(at);
    },
    summary: `Synthetic: ${report.converted}/${report.leads} converted · ${report.partnerships.length} supplier · campaign offline`,
    exceptions: report.overdue,
  };
}

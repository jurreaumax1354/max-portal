// Local exercise: one synthetic digital order and a dedicated payout.
// No credential, grant, provider command or production decision is issued.
import { refundPosition } from "./refunds";
export interface ExerciseOrder {
  orderId: string;
  owner: string;
  currency: string;
  priceMinor: number;
  assetDigest: string;
}

export interface Movement {
  id: string;
  orderId: string;
  actor: string;
  currency: string;
  minor: number;
  kind:
    | "capture"
    | "refund"
    | "fee"
    | "adjustment"
    | "settlement"
    | "payout"
    | "bank";
  // Refund decisions are reviewed independently. Bank receipts identify a payout.
  approval?: { id: string; reviewer: string };
  payoutId?: string;
  settlementId?: string;
  // Signed provider corrections are additive. Never edit an existing entry.
  corrects?: string;
  reason?: string;
}

function requireEvidence(valid: unknown, reason: string): asserts valid {
  if (!valid) throw new Error(reason);
}

export function reconcileAmounts(
  input: Pick<ExerciseOrder, "orderId" | "currency" | "priceMinor">,
  receipts: readonly Movement[],
  provider?: {
    captureId: string;
    orderId: string;
    currency: string;
    captured: number;
    refunded: number;
  },
) {
  const order = { ...input };
  requireEvidence(
    order.orderId.trim() &&
      /^[A-Z]{3}$/.test(order.currency) &&
      Number.isSafeInteger(order.priceMinor) &&
      order.priceMinor > 0,
    "Invalid order",
  );

  const journal = new Map<string, Movement>();
  const approvals = new Set<string>();
  const replayed = new Set<string>();
  const feeBalances = new Map<string, number>();
  let captureId: string | undefined;
  let settlement: Movement | undefined;
  let adjustments = 0;
  let captured = 0,
    refunded = 0,
    fees = 0;
  let payout: Movement | undefined;
  let bank: Movement | undefined;
  for (const r of receipts) {
    requireEvidence(
      r.orderId === order.orderId &&
        r.currency === order.currency &&
        r.id.trim() &&
        r.id === r.id.trim() &&
        r.actor.trim() &&
        Number.isSafeInteger(r.minor) &&
        (r.kind === "adjustment" ? r.minor !== 0 : r.minor > 0),
      "Invalid movement",
    );
    const prior = journal.get(r.id);
    if (prior) {
      requireEvidence(
        prior.actor === r.actor &&
          prior.kind === r.kind &&
          prior.minor === r.minor &&
          prior.payoutId === r.payoutId &&
          prior.settlementId === r.settlementId &&
          prior.corrects === r.corrects &&
          prior.reason === r.reason &&
          prior.approval?.id === r.approval?.id &&
          prior.approval?.reviewer === r.approval?.reviewer,
        "Conflicting evidence",
      );
      replayed.add(r.id);
      continue;
    }
    journal.set(r.id, r);
    if (r.kind === "refund" || r.kind === "adjustment") {
      requireEvidence(
        r.approval !== undefined &&
          r.approval.id.trim() &&
          r.approval.reviewer.trim() &&
          r.approval.reviewer.trim() !== r.actor.trim() &&
          !approvals.has(r.approval.id.trim()),
        "Independent approval required",
      );
      approvals.add(r.approval.id.trim());
    }
    switch (r.kind) {
      case "capture":
        requireEvidence(
          !captured && r.minor === order.priceMinor,
          "Check capture",
        );
        captured = r.minor;
        captureId = r.id;
        break;
      case "refund":
        refunded += r.minor;
        break;
      case "fee":
        fees += r.minor;
        feeBalances.set(r.id, r.minor);
        break;
      case "adjustment": {
        requireEvidence(
          r.reason?.trim() && r.corrects && feeBalances.has(r.corrects),
          "Unexplained adjustment: reference an earlier fee",
        );
        const outstanding = feeBalances.get(r.corrects)! - r.minor;
        requireEvidence(
          Number.isSafeInteger(outstanding) && outstanding >= 0,
          "Invalid fee correction",
        );
        feeBalances.set(r.corrects, outstanding);
        adjustments += r.minor;
        requireEvidence(
          Number.isSafeInteger(adjustments),
          "Invalid adjustment total",
        );
        break;
      }
      case "settlement":
        requireEvidence(!settlement, "Duplicate settlement");
        settlement = r;
        break;
      case "payout":
        requireEvidence(!payout, "Duplicate payout");
        payout = r;
        break;
      case "bank":
        requireEvidence(!bank, "Duplicate bank receipt");
        bank = r;
        break;
      default:
        throw new Error("Unknown movement");
    }
  }
  requireEvidence(
    refunded <= captured && Number.isSafeInteger(fees),
    "Check refund and fees",
  );
  const remaining = captured ? refundPosition(captured, refunded).remaining : 0;
  const net = remaining - fees + adjustments;
  requireEvidence(Number.isSafeInteger(net), "Invalid settlement total");
  const issues: string[] = [];
  if (!captureId) issues.push("Missing capture");
  if (!provider) issues.push("Missing provider refund evidence");
  else if (
    provider.captureId !== captureId ||
    provider.refunded !== refunded ||
    provider.orderId !== order.orderId ||
    provider.currency !== order.currency ||
    provider.captured !== captured
  )
    issues.push("Provider refund discrepancy");
  if (settlement ? settlement.minor !== net : net !== 0)
    issues.push(
      settlement ? "Settlement mismatch" : "Missing provider settlement",
    );
  if (payout) {
    if (
      !settlement ||
      payout.settlementId !== settlement.id ||
      payout.minor !== settlement.minor
    )
      issues.push("Unmatched payout");
    if (!bank) issues.push("Payout in transit");
  } else if (settlement || net !== 0) issues.push("Missing payout");
  if (
    bank &&
    (!payout || payout.id !== bank.payoutId || bank.minor !== payout.minor)
  )
    issues.push("Bank mismatch");
  const exceptions: string[] = [];
  if (!captured) exceptions.push("Unresolved order");
  if (refunded && refunded < captured)
    exceptions.push("Partial refund exception");
  if (
    net !== (payout?.minor ?? 0) ||
    (bank &&
      (!payout || bank.payoutId !== payout.id || bank.minor !== payout.minor))
  ) {
    exceptions.push("Finance discrepancy");
  }
  if ((!bank || !settlement) && (payout || net !== 0 || settlement))
    exceptions.push("Missing settlement evidence");
  const bankMatched =
    payout && bank && payout.id === bank.payoutId && payout.minor === bank.minor
      ? bank.minor
      : null;
  const discrepancy = bank ? net - bank.minor : null;
  requireEvidence(
    discrepancy === null || Number.isSafeInteger(discrepancy),
    "Invalid discrepancy",
  );
  const history = structuredClone(Array.from(journal.values()));
  for (const entry of history) {
    if (entry.approval) Object.freeze(entry.approval);
    Object.freeze(entry);
  }
  return {
    provider: provider ? Object.freeze({ ...provider }) : null,
    orderValue: order.priceMinor,
    remaining,
    adjustments,
    settlement: settlement?.minor ?? null,
    bankAmount: bank?.minor ?? null,
    discrepancy,
    issues: Object.freeze(issues),
    matched: issues.length === 0,
    replayed: [...replayed],
    captured,
    refunded,
    fees,
    net,
    providerPayout: payout?.minor ?? null,
    bankMatched,
    exceptions,
    journal: Object.freeze(history),
  };
}

export function reconcileExercise(
  input: ExerciseOrder,
  receipts: readonly Movement[],
  provider?: Parameters<typeof reconcileAmounts>[2],
) {
  const order = { ...input };
  requireEvidence(order.owner.trim() && /^[a-f0-9]{64}$/.test(order.assetDigest), "Invalid order");
  const amounts = reconcileAmounts(order, receipts, provider);
  const { captured, refunded } = amounts;
  return {
    ...amounts,
    // A partial refund retains access only in this illustrative policy.
    delivery(customer: string, observedDigest?: string) {
      if (customer !== order.owner || captured <= refunded) return "denied";
      if (observedDigest === undefined) return "eligible";
      return observedDigest === order.assetDigest ? "verified" : "failed";
    },
  };
}

export function financeScenario(
  order: ExerciseOrder = {
    orderId: "synthetic-order",
    owner: "customer-a",
    assetDigest: "a".repeat(64),
    priceMinor: 1200,
    currency: "USD",
  },
) {
  const { orderId } = order;
  const source = { orderId, currency: "USD", actor: "synthetic-finance" };
  const report = reconcileExercise(order, [
    { ...source, id: "capture-1", kind: "capture", minor: 1200 },
    {
      ...source,
      id: "refund-1",
      kind: "refund",
      minor: 300,
      approval: { id: "decision-1", reviewer: "synthetic-reviewer" },
    },
    { ...source, id: "fee-1", kind: "fee", minor: 40 },
    { ...source, id: "payout-1", kind: "payout", minor: 860 },
  ]);
  const exceptions = [...report.exceptions];
  if (report.delivery(order.owner, "b".repeat(64)) === "failed")
    exceptions.push("Failed delivery");
  return {
    summary: `Synthetic ${orderId} · USD minor units: ${report.captured} captured, ${report.refunded} refunded, ${report.fees} fees, ${report.providerPayout} provider payout. Bank settlement unknown.`,
    exceptions,
  };
}

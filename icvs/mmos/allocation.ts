// Preflight for a synthetic allocation worksheet, never a posting or a bank receipt.
// Person references must ultimately be supplied by an independent custodian.
export function checkAllocation(
  payout: {
    id: string;
    currency: string;
    minor: number;
    makerPerson: string;
    reviewerPerson: string;
  },
  rows: readonly {
    orderId: string;
    settlementId: string;
    payoutId: string;
    currency: string;
    minor: number;
  }[],
) {
  const ids = new Set<string>();
  const orders = new Set<string>();
  if (
    !payout.id.trim() ||
    !payout.makerPerson.trim() ||
    !payout.reviewerPerson.trim() ||
    payout.makerPerson.trim() === payout.reviewerPerson.trim()
  )
    throw Error("Independent review required");
  if (
    !/^[A-Z]{3}$/.test(payout.currency) ||
    !Number.isSafeInteger(payout.minor) ||
    payout.minor <= 0
  )
    throw Error("Invalid payout");
  let total = 0;
  for (const row of rows) {
    if (
      row.currency !== payout.currency ||
      row.payoutId !== payout.id ||
      !row.orderId.trim() ||
      !row.settlementId.trim() ||
      orders.has(row.orderId.trim()) ||
      ids.has(row.settlementId.trim()) ||
      !Number.isSafeInteger(row.minor) ||
      row.minor <= 0
    )
      throw Error("Invalid allocation");
    ids.add(row.settlementId.trim());
    orders.add(row.orderId.trim());
    total += row.minor;
  }
  if (total !== payout.minor) throw Error("Allocation discrepancy");
  return {
    allocated: total,
    bankConfirmed: false,
    personAttestation: "unverified",
  } as const;
}

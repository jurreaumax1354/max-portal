// Only the Governor receipt review writes this action. Until receipts can be
// authoritatively scoped to orders, a held receipt denies clearance for this
// store. This neither assigns the receipt to an order nor changes its history.
export const commercialClearance =
  "NOT EXISTS(SELECT 1 FROM access_audit WHERE action='commerce.exception.review:PERMANENT_HOLD')";

export async function hasCommercialClearance(
  db: D1DatabaseSession,
): Promise<boolean> {
  try {
    const row = await db.prepare(`SELECT ${commercialClearance} AS clear`)
      .first<{ clear: number }>();
    return row?.clear === 1;
  } catch {
    return false;
  }
}

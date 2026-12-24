import {
  assess,
  checkSharedCapacity,
  economicSnapshot,
  feedback,
  orderProjection,
  releaseProjection,
} from "../../../portal-os/economic-intelligence";

// Private local caller only. No customer data, checkout, settlement or publication.
export async function economicReport(db: D1Database, input: unknown) {
  const snapshot = economicSnapshot.parse(input);
  const seen = new Set<string>();
  const traces = [];
  for (const opportunity of snapshot.opportunities) {
    const trace = assess(snapshot, opportunity);
    const { blockers, channel } = trace;
    const { marketplace, offerId } = opportunity;
    let release = null;
    let outcome = null;
    if (channel?.type === "marketplace") {
      if (!marketplace) throw new Error("Missing Marketplace identity");
      const row = await db
        .prepare(
          `SELECT id,slug,product_id,creator_id,price_minor,currency,withdrawn_at,
         CASE WHEN artifact='sample-only' OR digest='sample-only' OR download_ref='sample-only'
         THEN 1 ELSE 0 END AS preview FROM marketplace_releases WHERE id=?`,
        )
        .bind(offerId)
        .first();
      if (row) {
        release = releaseProjection.parse(row);
        if (
          release.product_id !== marketplace.productId ||
          release.creator_id !== marketplace.creatorId
        )
          throw new Error("Marketplace identity mismatch");
      }
      if (!release || release.withdrawn_at || release.preview)
        blockers.push("Release unavailable");
      if (marketplace.orderId) {
        if (
          !release ||
          release.preview ||
          trace.demand.environment !== "virtual"
        )
          throw new Error("Invalid order attribution");
        const order = orderProjection.parse(
          await db
            .prepare(
              "SELECT id,release_id,price_minor,currency,status,created_at FROM marketplace_orders WHERE id=?",
            )
            .bind(marketplace.orderId)
            .first(),
        );
        if (order.release_id !== release.id || seen.has(order.id))
          throw new Error("Invalid order attribution");
        seen.add(order.id);
        // A withdrawal or new catalogue price cannot rewrite a historical order.
        outcome = feedback(order);
      }
    } else if (marketplace)
      throw new Error("Marketplace order requires Marketplace channel");
    traces.push({ ...trace, release, outcome });
  }
  checkSharedCapacity(traces);
  return {
    mode: snapshot.mode,
    traces: traces.map((trace) => {
      // A local snapshot cannot establish MAX REVENUE eligibility or a
      // customer-reviewed Marketplace offer. Keep historical feedback visible.
      if (snapshot.mode === "local-review")
        trace.blockers.push("Authoritative commercial qualification required");
      const qualified = trace.blockers.length === 0;
      return {
        ...trace,
        qualified,
        handoff: qualified
          ? {
              channelId: trace.channel!.id,
              offerId: trace.opportunity.offerId,
              path: trace.release ? `/product/${trace.release.slug}` : null,
            }
          : null,
      };
    }),
  };
}

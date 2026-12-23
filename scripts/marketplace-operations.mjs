// Private offline observations only. No customer IDs, provider references, tokens or staff notes.
export function operations(db) {
  const rows = sql => db.prepare(sql).all();
  const tables = new Set(rows("SELECT name FROM sqlite_master WHERE type='table'").map(r => r.name));
  const pilot = ["marketplace_attempts", "marketplace_attempt_events",
    "marketplace_retrievals", "marketplace_retrieval_events", "marketplace_manifests", "marketplace_revocations"];
  const installed = pilot.filter(name => tables.has(name));
  const incomplete = installed.length > 0 && installed.length !== pilot.length;
  const exceptions = rows(`
    SELECT o.id AS orderId, o.release_id AS releaseId, o.status, o.created_at AS createdAt,
      CASE
        WHEN o.status='paid' AND o.price_minor>0 AND o.provider_ref IS NULL THEN 'missing-payment-reference'
        WHEN o.status='paid' AND l.release_id IS NULL THEN 'missing-library-record'
        WHEN o.status='pending' AND o.checkout_started_at IS NOT NULL AND o.provider_ref IS NULL THEN 'checkout-unconfirmed'
        WHEN o.status='pending' THEN 'awaiting-payment'
        WHEN o.status='failed' THEN 'payment-failed'
        WHEN o.status='refunded' THEN 'refund-recorded'
      END AS reason
    FROM marketplace_orders o LEFT JOIN customer_library l
      ON l.customer_id=o.customer_id AND l.release_id=o.release_id
    WHERE reason IS NOT NULL ORDER BY o.created_at,o.id`);
  const reviews = rows(`SELECT id,action,created_at FROM access_audit
    WHERE action GLOB 'commerce.exception.review:*' ORDER BY rowid`);
  const hold = reviews.some(r => r.action === "commerce.exception.review:PERMANENT_HOLD");
  // Creator attribution is historical. Never substitute the current listing's
  // creator or treat an order's face value as a beneficiary balance.
  const payoutReview = rows(`
    SELECT o.id AS orderId,o.release_id AS releaseId,o.status,o.currency,
      o.price_minor AS orderFaceMinor,
      CASE WHEN o.review_ref_hash IS NOT NULL AND
        json_extract(o.accepted_terms,'$.releaseId') IS o.release_id AND
        json_extract(o.accepted_terms,'$.priceMinor') IS o.price_minor AND
        json_extract(o.accepted_terms,'$.currency') IS o.currency AND
        json_type(o.accepted_terms,'$.creatorId')='text' AND
        length(trim(json_extract(o.accepted_terms,'$.creatorId')))>0
        THEN json_extract(o.accepted_terms,'$.creatorId') END AS reviewedCreator
    FROM marketplace_orders o WHERE o.price_minor>0 AND o.status IN ('paid','refunded')
    ORDER BY o.created_at,o.id`).map(row => ({
      ...row, payableMinor: null,
      blockers: [
        ...(hold ? ["store-hold"] : []),
        ...(row.status === "refunded" ? ["refund-recorded"] : []),
        ...(!row.reviewedCreator ? ["missing-or-inconsistent-reviewed-attribution"] : []),
        "beneficiary-unverified", "net-settlement-unverified",
      ],
    }));
  const attempts = installed.length && !incomplete ? rows(`
    SELECT a.order_id AS orderId,a.state,a.checked,count(e.order_id) AS events,
      max(e.recorded_at) AS lastEvent
    FROM marketplace_attempts a LEFT JOIN marketplace_attempt_events e USING(order_id)
    GROUP BY a.order_id ORDER BY a.order_id`) : null;
  const retrievals = attempts ? rows(`
    SELECT r.order_id AS orderId,e.stage,count(*) AS events,max(e.recorded_at) AS lastEvent
    FROM marketplace_retrievals r JOIN marketplace_retrieval_events e USING(grant_hash)
    GROUP BY r.order_id,e.stage ORDER BY r.order_id,e.stage`) : null;
  return {
    hold, reviews, exceptions, attempts, retrievals, payoutReview,
    pilot: incomplete ? "partial" : attempts ? "present" : "absent",
    attention: hold || incomplete || payoutReview.some(row => !row.reviewedCreator) ||
      exceptions.some(e => !["awaiting-payment","refund-recorded"].includes(e.reason)) ||
      !!attempts?.some(a => a.state !== "linked") ||
      !!retrievals?.some(e => e.stage.startsWith("ARTIFACT_") || e.stage === "ACCESS_WITHDRAWN"),
    downloadAudit: rows(`SELECT release_id,event_type,count(*) AS events,max(created_at) AS lastEvent
      FROM marketplace_download_audits GROUP BY release_id,event_type ORDER BY release_id,event_type`),
    sellers: rows(`SELECT s.id AS submissionId,s.status,s.rights_confirmed AS rightsDeclared,
      count(e.submission_id) AS events,max(e.created_at) AS lastEvent,
      EXISTS(SELECT 1 FROM marketplace_current_listings l WHERE l.source='seller'
        AND l.submission_id=s.id) AS currentlyListed
      FROM marketplace_seller_submissions s LEFT JOIN marketplace_seller_submission_events e ON s.id=e.submission_id
      GROUP BY s.id ORDER BY s.id`),
    payoutEligibility: "Unverified: seller-to-beneficiary mapping and settlement evidence required",
  };
}

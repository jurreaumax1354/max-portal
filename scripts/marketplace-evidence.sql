-- Staff inspection of an authorised offline snapshot only. Observations are
-- neither approvals nor settlement. Never infer ownership from creator credit.
-- Enquiries are revision-specific; they cannot be attributed to payable releases.
WITH orders AS (
  SELECT release_id, count(*) AS total,
         sum(status='pending') AS pending, sum(status='failed') AS failed,
         sum(status='paid' AND price_minor=0) AS free,
         sum(status='paid' AND price_minor>0) AS paid, sum(status='refunded') AS refunded,
         sum(accepted_terms IS NOT NULL) AS reviewed
  FROM marketplace_orders GROUP BY release_id
), resolutions AS (
  SELECT release_id, count(*) AS resolved
  FROM marketplace_download_audits WHERE event_type='RESOLVED_SUCCESS' GROUP BY release_id
), interests AS (
  SELECT listing_id, revision, count(*) AS enquiries
  FROM marketplace_opportunities GROUP BY listing_id, revision
)
SELECT 'release' AS kind, r.id AS reference, r.digest, r.slug,
       r.published_at, r.withdrawn_at, r.price_minor, r.currency,
       json_object('productId',r.product_id,'creatorId',c.id,'creator',c.slug,
         'offerId',o.id,'revision',o.revision,'qualification',o.qualification,
         'currentOffer',v.release_id IS NOT NULL,
         'artifactVersion',json_extract(v.terms,'$.artifactVersionId'),
         'artifactDigest',json_extract(v.terms,'$.byteDigest'),
         'startsAt',o.starts_at,'endsAt',o.ends_at,
         'orders',coalesce(t.total,0),'reviewedOrders',coalesce(t.reviewed,0),
         'pending',coalesce(t.pending,0),'failed',coalesce(t.failed,0),
         'free',coalesce(t.free,0),'paidNonzero',coalesce(t.paid,0),
         'refunded',coalesce(t.refunded,0),'successfulResolutions',coalesce(d.resolved,0)) AS observations
FROM marketplace_releases r JOIN marketplace_creators c ON c.id=r.creator_id
LEFT JOIN marketplace_offers o ON o.release_id=r.id
LEFT JOIN marketplace_current_offers v ON v.release_id=r.id
LEFT JOIN orders t ON t.release_id=r.id LEFT JOIN resolutions d ON d.release_id=r.id
UNION ALL
SELECT 'enquiry', l.listing_id, l.source_digest, l.listing_id,
       l.published_at, e.at, l.price_minor, l.currency,
       json_object('revision',l.revision,'attribution',l.attribution,
         'source',l.source,'submissionId',l.submission_id,
         'current',EXISTS(SELECT 1 FROM marketplace_current_listings v
                          WHERE v.listing_id=l.listing_id AND v.revision=l.revision),
         'enquiriesReceived',coalesce(i.enquiries,0))
FROM marketplace_listing_revisions l
LEFT JOIN marketplace_listing_events e ON e.listing_id=l.listing_id AND e.revision=l.revision AND e.event='withdrawn'
LEFT JOIN interests i ON i.listing_id=l.listing_id AND i.revision=l.revision
ORDER BY kind, reference, published_at;

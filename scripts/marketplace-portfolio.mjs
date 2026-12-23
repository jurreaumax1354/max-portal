import { academyFactoryRegistration, academyFactoryState } from "../icvs/mii-readiness.ts";
import { factoryRegistrationQuery } from "../services/factory/registration-query.ts";

// The caller owns the authorised, already-open read-only snapshot and transaction.
// Keep source identities typed. Listings refer to a submission by (source, id);
// they do not link to a payable release or a Factory product in the current schema.
export function inspectPortfolio(db, assessment) {
  const products = db.prepare("SELECT id, stage, status FROM products ORDER BY id").all();
  const releases = db.prepare(`SELECT r.id, r.product_id AS productId, r.slug, r.published_at AS publishedAt,
      r.withdrawn_at AS withdrawnAt, o.id AS offerId, o.revision AS offerRevision,
      o.qualification AS offerState, r.price_minor AS priceMinor, r.currency
    FROM marketplace_releases r LEFT JOIN marketplace_offers o ON o.release_id = r.id ORDER BY r.id`).all();
  const submissions = db.prepare(`
    SELECT 'owner' AS source, id, category, status FROM marketplace_owner_submissions
    UNION ALL SELECT 'seller', id, category, status FROM marketplace_seller_submissions
    ORDER BY source, id`).all();
  const listings = db.prepare(`SELECT l.listing_id AS id, l.revision, l.source, l.submission_id AS submissionId,
      EXISTS(SELECT 1 FROM marketplace_current_listings v WHERE v.listing_id = l.listing_id AND v.revision = l.revision) AS current
    FROM marketplace_listing_revisions l ORDER BY l.listing_id, l.revision`).all();
  const { productId, auditId } = academyFactoryRegistration;
  const academyFactory = academyFactoryState(db.prepare(factoryRegistrationQuery).get(productId, auditId));
  const productIds = new Set(products.map(row => row.id));
  const releaseById = new Map(releases.map(row => [row.id, row]));
  return {
    scope: "Snapshot observations only. An intake record, Factory stage, release row, offer state or packet disposition is not genuine verification or release authority.",
    launchAuthority: "founder-required",
    academyFactory,
    products,
    releases,
    submissions,
    listings,
    suppliedPacket: assessment && {
      mode: assessment.mode,
      asOf: assessment.asOf,
      offerings: assessment.offerings.map(offering => {
        const release = releaseById.get(offering.catalogue?.releaseId);
        return {
          id: offering.id,
          project: offering.project,
          projectMatchesFactoryId: productIds.has(offering.project),
          suppliedReleaseId: offering.catalogue?.releaseId ?? null,
          releaseLink: !release ? "unresolved" : release.productId === offering.project ? "matched" : "project-mismatch",
          gateDispositions: offering.qualification.requirements.map(({ gate, disposition }) => ({ gate, disposition })),
          blockers: offering.blockers,
        };
      }),
    },
  };
}

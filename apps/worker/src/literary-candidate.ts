// Staff-side metadata only. The directive is not an artifact or title deed.
import { releaseQualification } from "../../../portal-os/revenue-activation.js";
import { reviewers } from "../../../icvs/mmos/supply.js";
import { localSnapshotEnvironment, parseSnapshots, snapshotSchema } from "../../../icvs/mii-snapshots.js";
import { literaryProductId } from "./factory-authority.js";

const directive = "MAX-MII-WP016:74127";
const missing = {
  owner: "Legal title and assignment chain for this work",
  release: "Final edition bytes, editorial sign-off and explicit Founder release",
  rights: "Permissions for text, quotations, illustrations, formats, territories and term",
  demand: "Genuine dated demand for this edition",
  distribution: "Approved channel, territory and distribution decision",
  delivery: "Independently corroborated delivery of the exact approved edition",
  quote: "Founder price, currency, approved costs, quote validity and refund terms",
  marketplace: "Separate publication authorization and current matching listing",
  attribution: "Verified authorship, contributions and beneficiary allocation",
};
const assessment = releaseQualification(null, 0, "evidence-intake", { project: "MAX-MEDIA", ownerId: null, marketplace: true });
export const literaryCandidate = {
  productId: literaryProductId,
  title: "THE UNIFICATION OF DUALITIES",
  subtitle: "The Many Worlds of One Self",
  authorAttribution: "MAX JURREAU",
  production: "MAX-MEDIA-UD001",
  category: "Digital Books / Literary Works",
  edition: "Complete short-form literary edition",
  description: "The Many Worlds of One Self brings together a prologue, eighteen short-form chapters and an epilogue by MAX JURREAU, followed by a provenance and editorial record.",
  sections: ["Prologue", ...Array.from({ length: 18 }, (_, i) => "Chapter " + (i + 1)), "Epilogue", "Provenance and editorial record"],
  provenance: { directive, basis: "Founder-supplied metadata only; chapter headings and text not inspected" },
  source: { filename: "Download Your Complete 18-Chapter Short-Form Manuscript.docx", format: "DOCX", sha256: null, assetRef: null, status: "AWAITING_ORIGINAL" },
  ownership: "UNVERIFIED", rights: "UNVERIFIED", releaseAuthorised: false, distributionAuthorised: false,
  priceMinor: null, currency: null, visibility: "PRIVATE", publication: "UNPUBLISHED",
  qualification: { authority: "MAX-REVENUE-WP003", status: "HELD", gates: assessment.requirements.map(({gate, disposition}) =>
    ({ gate, disposition, required: missing[gate], reviewerRole: reviewers[gate] })) },
} as const;

export const literaryRegistration = {
  productId: literaryProductId, title: literaryCandidate.title, division: "max-media",
  description: "Private literary edition. Source and commercial review pending.",
  auditId: "factory-registration-" + literaryProductId, eventType: "factory_candidate_registered",
  details: JSON.stringify({ version: 1, ...literaryCandidate }),
};

export function literarySnapshots() {
  const scope = { project: "MAX-MARKETPLACE", environment: localSnapshotEnvironment };
  const authority = { ref: directive, issuer: "MAX-Founder", status: "observed" };
  const envelope = { schema: snapshotSchema, scope, version: "ud001-v1" };
  return parseSnapshots({
    ...envelope, kind: "source", id: "ud001-source",
    provenance: { ref: "tree:9e6c12cea913a08714683241427692d98debe1c3", issuer: "max-portal", status: "observed" },
    facts: [{ id: "source:book", requirement: "book", scope, category: "provenance",
      detail: "Metadata supplied for MAX-MEDIA-UD001. No DOCX bytes available.", state: "partial", provenance: authority }],
  }, {
    ...envelope, kind: "target", id: "ud001-private", provenance: authority,
    requirements: [
      { id: "book", scope, category: "commercial", intent: "Register only the private paused literary candidate",
        priority: 50, dependsOn: [], authority, operation: { kind: "marketplace-environment", ref: literaryProductId },
        acceptance: "local-marketplace-contract" },
      { id: "original", scope, category: "operational", intent: "Verify original DOCX and editorial record",
        priority: 50, dependsOn: ["book"], authority, operation: { kind: "manual", ref: "source-review" },
        authorization: "Original DOCX required for SHA-256, contents and private asset custody",
        acceptance: "Original verified privately" },
      { id: "qualification", scope, category: "commercial", intent: "Maintain the separate WP003 hold",
        priority: 50, dependsOn: ["original"], authority, operation: { kind: "manual", ref: "wp003" },
        authorization: "Nine independently verified gates and separate publication authority required",
        acceptance: "All nine gates verified" },
    ],
  });
}

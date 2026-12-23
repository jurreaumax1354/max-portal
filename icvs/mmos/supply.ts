import type { Scope, Supply } from "../mii-snapshots";
import { qualificationGates, releaseQualification } from "../../portal-os/revenue-activation";
import { checkCommercialDelegation, type CommercialGrant, type CommercialPrincipal } from "./revenue-authority";

type Gate = typeof qualificationGates[number];
type Artifact = { output: string; digest: string; capability: string; projectId: string; reviewId: string };
export type Intake = { origin: Scope; offering: string; producer: string; artifacts: Artifact[]; supply: Supply };
export const reviewers = {
  owner: "policy-review", release: "release-check", rights: "policy-review", demand: "research-brief",
  distribution: "scope-review", delivery: "fulfillment-watch", quote: "offer-parity",
  marketplace: "release-observer", attribution: "reconciliation-match",
} as const satisfies Record<Gate, string>;

// Only a trusted custodian adapter may supply authenticated decisions. The
// snapshot transport cannot supply these, even for an approved project.
type Decision = {
  principal: CommercialPrincipal; grant: CommercialGrant; ref: string; evidenceDigest: string;
  independent: boolean; decision: "accept" | "reject"; at: number;
};
export async function reviewScope(input: Intake, gate: Gate) {
  const { evidence, version, output, digest, territory, usage, channel, delivery, from, until } = input.supply;
  const claim = evidence.find(row => row.gate === gate);
  const bytes = new TextEncoder().encode(JSON.stringify([input.origin.environment, input.origin.project,
    input.offering, input.producer, version, output, digest, territory, usage, channel, delivery, from, until,
    gate, claim?.output, claim?.digest, claim?.producer, claim?.expires]));
  return "wp003:" + Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    b => b.toString(16).padStart(2, "0")).join("");
}
export function permitsUse(terms: Supply, request: Pick<Supply, "territory" | "usage" | "channel" | "delivery">, at: number) {
  return terms.from <= at && at < terms.until && terms.territory === request.territory &&
    terms.usage === request.usage && terms.channel === request.channel && terms.delivery === request.delivery;
}

export async function assessIntake(input: Intake, now: number,
  trusted: ReadonlyMap<string, Decision> = new Map()) {
  const { origin, offering, supply, artifacts, producer } = input;
  const matches = (row: Pick<Supply, "output" | "digest">) =>
    artifacts.some(item => item.output === row.output && item.digest === row.digest);
  if (!matches(supply) || supply.evidence.some(row => !matches(row)))
    throw Error("Artifact or evidence outside the reviewed origin or digest mismatch");
  // No listing or release can be supplied by a private intake. Use WP003's
  // actual disposition for missing release evidence, even for reviewed claims.
  const wp003 = releaseQualification(null, now, "evidence-intake", {
    project: origin.project, ownerId: null, marketplace: true,
  });
  const gates = await Promise.all(wp003.requirements.map(async ({ gate, disposition }) => {
    const scope = await reviewScope(input, gate);
    const claim = supply.evidence.find(row => row.gate === gate);
    const role = reviewers[gate];
    const review = claim?.review;
    const decision = review && trusted.get(review.delegation);
    const state = () => {
      if (!claim) return "missing";
      if (claim.status === "disputed" || review?.decision === "reject") return "disputed";
      if (claim.expires <= now || supply.until <= now) return "expired";
      if (claim.status === "synthetic") return "synthetic";
      if (!review) return "declared";
      if ([producer, claim.producer].includes(review.reviewer) || review.ref === claim.output ||
          review.at > now || review.at < supply.from || supply.from > now) return "conflict";
      if (!decision || decision.grant.id !== review.delegation || decision.principal.id !== review.reviewer ||
        !decision.independent || decision.ref !== review.ref || decision.decision !== review.decision ||
        decision.evidenceDigest !== claim.digest || decision.at !== review.at ||
        decision.grant.validFrom > review.at || checkCommercialDelegation(decision.principal, decision.grant,
          { scope, action: role }, now) !== "within-routine-scope")
        return "delegation-required";
      return "reviewed";
    };
    return { gate, role, evidence: state(), disposition, verified: false };
  }));
  // Review progress is a projection of scoped decisions, never a release grant.
  // A review can finish even though the authoritative release packet is absent.
  const pending = (...required: Gate[]) => gates
    .filter(row => required.includes(row.gate) && row.evidence !== "reviewed")
    .map(row => row.gate + ": " + row.evidence);
  const evidenceGaps = pending("owner", "demand", "quote");
  const rightsGaps = [...evidenceGaps, ...pending("rights", "distribution", "attribution")];
  const stages = [
    ["SOURCE OUTPUT", "Origin", "Reviewed project output and digest"],
    ["PRIVATE INTAKE", "Governor", "Origin-scoped package and evidence references"],
    ["EVIDENCE REVIEW", "Independent reviewers", "Custodian originals and authenticated decisions"],
    ["RIGHTS REVIEW", "Rights reviewer", "Ownership, licensing, permitted use, channel and duration"],
    ["COMMERCIAL QUALIFICATION", "MAX-REVENUE-WP003", "All nine gates including current publication evidence"],
    ["FOUNDER RELEASE", "MAX Founder", "Exclusive decision for the exact artifact version"],
    ["DISTRIBUTION", "Authorised channel", "Release decision, distribution permission and authorised listing"],
    ["DELIVERY", "Fulfilment", "Entitlement, current rights, verified bytes and delivery receipt"],
    ["ATTRIBUTION", "Independent reviewer", "Creator, beneficiary and fulfilment lineage"],
  ].map(([stage, authority, prerequisite], index) => {
    const gaps = index === 2 ? evidenceGaps : index === 3 ? rightsGaps : undefined;
    const status = index < 2 ? "REFERENCED" : gaps?.length === 0 ? "REVIEWED" : "HELD";
    return { stage, authority, prerequisite, status,
      blockers: status !== "HELD" ? [] : gaps ?? [prerequisite] };
  });
  return { origin, offering, producer, artifacts, supply, gates, stages, qualification: "HELD", release: "NOT_GRANTED" } as const;
}
export type IntakeAssessment = Awaited<ReturnType<typeof assessIntake>>;

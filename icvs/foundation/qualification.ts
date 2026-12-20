import { stableJson } from "../../max-core/state/value.js";
import type { Catalogue, Plan, Scope } from "./contracts.js";
import { discover, requiredCapabilities } from "./discovery.js";

// Supplied by the supervisor, independently of the catalogue being evaluated.
// Canonical strings pin reviewed content; they are not signatures.
export type Review = {
  authority: string;
  observer: string;
  identities: { id: string; declaration: string; revoked: boolean }[];
  observations: string[];
  grants: string[];
  leases: {
    id: string;
    binding: string;
    from: number;
    until: number;
    revoked: boolean;
  }[];
};

function unique<T extends { id: string }>(rows: T[], id: string) {
  const matches = rows.filter((r) => r.id === id);
  return matches.length === 1 ? matches[0] : undefined;
}

export function inspectCandidates(
  cat: Catalogue,
  plan: Plan,
  step: string,
  scope: Scope,
  review: Review,
) {
  const assessed = discover(cat, plan, step, scope, true);
  const target = plan.steps.find((s) => s.id === step)!;
  const needs = requiredCapabilities(target, true);
  const participants = new Set([
    ...cat.units.map((u) => u.id),
    ...cat.bindings.map((b) => b.provider),
  ]);
  return assessed.map((c) => {
    const u = c.unit;
    const identity = unique(review.identities, u.id);
    const grant = c.mandate;
    const evidence = needs.map((n) => {
      const matches = cat.bindings.filter(
        (b) => b.unit === u.id && b.capability === n,
      );
      const binding = matches.length === 1 ? matches[0] : undefined;
      const lease = binding && unique(review.leases, binding.id);
      const observations = binding
        ? cat.readiness.filter(
            (o) => o.binding === binding.id && o.revision === binding.revision,
          )
        : [];
      const observation =
        observations.length === 1 ? observations[0] : undefined;
      const status = !binding
        ? "missing or ambiguous"
        : !lease || lease.binding !== stableJson(binding)
          ? "unreviewed"
          : lease.revoked
            ? "revoked"
            : !Number.isSafeInteger(lease.from) ||
                !Number.isSafeInteger(lease.until) ||
                scope.now < lease.from ||
                scope.now >= lease.until
              ? "expired or not yet valid"
              : "current";
      const ready =
        !!observation &&
        review.observations.includes(stableJson(observation)) &&
        observation.observer === review.observer &&
        observation.ready === true &&
        observation.checked <= scope.now &&
        observation.expires > scope.now &&
        observation.slots > 0;
      return { capability: n, binding, lease, status, observation, ready };
    });
    const result = (state: string, reason: string, eligible = false) => ({
      unit: u,
      grant,
      evidence,
      state,
      reason,
      eligible,
    });
    if (u.lifecycle !== "active")
      return result(u.lifecycle.toUpperCase(), "Registration is inactive");
    if (identity?.revoked)
      return result("REVOKED", "Owner withdrew this identity");
    if (!identity || identity.declaration !== stableJson(u) || !u.owner.trim())
      return result(
        "INCOMPATIBLE",
        "Identity declaration changed or has no owner",
      );
    if (
      !review.authority ||
      !review.observer ||
      review.authority === review.observer ||
      [review.authority, review.observer, scope.actor].some((id) =>
        participants.has(id),
      ) ||
      scope.actor === review.authority ||
      scope.actor === review.observer
    )
      return result("DENIED", "Independent authority and observer required");
    if (c.stage === "REGISTERED") return result("INCOMPATIBLE", c.reason);
    const invalid = evidence.find((e) => e.status !== "current");
    if (invalid)
      return result(
        "UNAVAILABLE",
        invalid.capability + ": binding " + invalid.status,
      );
    if (c.stage === "QUALIFIED" || evidence.some((e) => !e.ready))
      return result("UNAVAILABLE", "Missing, stale or conflicting readiness");
    if (
      !grant ||
      grant.issuer !== review.authority ||
      grant.supervisor !== review.authority ||
      !review.grants.includes(stableJson(grant))
    )
      return result(
        "DENIED",
        "Mandate or permissions absent, revoked or outside independent review",
      );
    return result(
      "ELIGIBLE",
      "Separate supervisor decision required for each transition",
      true,
    );
  });
}

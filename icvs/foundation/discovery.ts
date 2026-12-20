import { stableJson } from "../../max-core/state/value.js";
import {
  capabilities,
  bindingContract,
  validatePlan,
  type Binding,
  type Catalogue,
  type Mandate,
  type Plan,
  type Scope,
  type Unit,
} from "./contracts.js";

export type Stage =
  "REGISTERED" | "QUALIFIED" | "AVAILABLE" | "AUTHORIZED" | "EXECUTABLE";
export type Candidate = {
  unit: Unit;
  stage: Stage;
  reason: string;
  mandate?: Mandate;
  bindings?: Binding[];
};
const has = <T>(list: readonly T[], needed: readonly T[]) =>
  needed.every((item) => list.includes(item));

/** Local policy evaluation only. Records must come from trusted callers, not model output or browser claims. */
export function requiredCapabilities(
  step: Plan["steps"][number],
  requireHandoff: boolean,
) {
  const needs = step.needs.map((n) => n.capability);
  if (
    requireHandoff &&
    step.parents.length &&
    !needs.includes("handoff.accept")
  )
    needs.push("handoff.accept");
  return needs;
}
export function discover(
  cat: Catalogue,
  plan: Plan,
  stepId: string,
  scope: Scope,
  requireHandoff = false,
): Candidate[] {
  validatePlan(plan);
  if (
    scope.role !== "Governor" ||
    !scope.actor ||
    !Number.isSafeInteger(scope.now)
  )
    return [];
  const revision = stableJson(plan);
  const step = plan.steps.find((s) => s.id === stepId);
  if (!step) throw Error("Unknown plan step");
  if (
    new Set(cat.units.map((unit) => unit.id)).size !== cat.units.length ||
    new Set(cat.bindings.map((binding) => binding.id)).size !==
      cat.bindings.length ||
    new Set(cat.mandates.map((mandate) => mandate.id)).size !==
      cat.mandates.length
  )
    throw Error("Ambiguous catalogue");
  const needs = requiredCapabilities(step, requireHandoff);
  const modules = needs.map((n) => capabilities[n].module);
  const perms = needs.map((n) => capabilities[n].permission);
  const knowledge = step.needs.flatMap((n) => n.knowledge);
  return cat.units
    .filter((u) => u.capabilities.some((c) => needs.includes(c.id)))
    .map((unit): Candidate => {
      const stop = (stage: Stage, reason: string) => ({ unit, stage, reason });
      if (unit.lifecycle !== "active" || unit.environment !== scope.environment)
        return stop("REGISTERED", "Inactive registration or wrong environment");
      if (
        !needs.every((id) =>
          unit.capabilities.some((c) => c.id === id && c.version === 1),
        ) ||
        !has(unit.knowledge, knowledge)
      )
        return stop(
          "REGISTERED",
          "Capability combination, version or knowledge is incompatible",
        );
      if (!has(unit.modules, modules) || !has(cat.modules, modules))
        return stop("REGISTERED", "Required MAX module is unavailable");
      const bindings = needs.map((id) => {
        const c = bindingContract(id, scope.environment);
        const matches = cat.bindings.filter(
          (b) =>
            b.unit === unit.id &&
            b.unitVersion === unit.version &&
            b.capability === id &&
            b.version === 1 &&
            b.environment === scope.environment &&
            b.provider.trim() &&
            b.input === c.input &&
            b.output === c.output &&
            b.verifier === c.verifier &&
            b.permission === c.permission &&
            b.trust ===
              (scope.environment === "synthetic-local"
                ? "synthetic"
                : "reviewed-local"),
        );
        return matches.length === 1 ? matches[0] : undefined;
      });
      if (!bindings.every((b): b is Binding => !!b))
        return stop("QUALIFIED", "Missing or ambiguous trusted binding");
      if (
        !bindings.every((b) => {
          const observations = cat.readiness.filter(
            (r) =>
              r.binding === b.id &&
              r.revision === b.revision &&
              r.observer !== b.provider &&
              r.observer !== unit.id &&
              cat.observers.includes(r.observer) &&
              Number.isSafeInteger(r.checked) &&
              Number.isSafeInteger(r.expires) &&
              r.checked <= scope.now &&
              scope.now < r.expires,
          );
          return (
            observations.length === 1 &&
            observations[0].ready &&
            Number.isSafeInteger(observations[0].slots) &&
            observations[0].slots > 0
          );
        })
      )
        return stop(
          "QUALIFIED",
          "Executor has no independent current readiness and capacity",
        );
      const mandates = cat.mandates.filter(
        (m) =>
          m.unit === unit.id &&
          m.unitVersion === unit.version &&
          m.actor === scope.actor &&
          m.plan === plan.id &&
          m.planRevision === revision &&
          m.step === step.id &&
          m.purpose === plan.objective &&
          m.supervisor === unit.supervisor &&
          m.environment === scope.environment &&
          cat.issuers.includes(m.issuer) &&
          !m.revoked &&
          Number.isSafeInteger(m.from) &&
          Number.isSafeInteger(m.until) &&
          m.from <= scope.now &&
          scope.now < m.until &&
          has(m.permissions, perms) &&
          has(m.capabilities, needs) &&
          has(m.modules, modules) &&
          has(m.knowledge, knowledge),
      );
      if (mandates.length !== 1)
        return stop(
          "AVAILABLE",
          "No unambiguous current mandate matches scope and permissions",
        );
      const mandate = mandates[0];
      if (scope.environment !== "synthetic-local")
        return {
          unit,
          mandate,
          bindings,
          stage: "AUTHORIZED",
          reason: "Real execution is disabled in WP004",
        };
      return {
        unit,
        mandate,
        bindings,
        stage: "EXECUTABLE",
        reason: "Supervised synthetic fixture only",
      };
    })
    .sort((a, b) =>
      a.unit.id < b.unit.id ? -1 : a.unit.id > b.unit.id ? 1 : 0,
    );
}

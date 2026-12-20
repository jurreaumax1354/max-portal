// Offline Worker conformance boundary. Deliberately not registered with the router.
import { stableJson } from "../../../../max-core/state/value.js";
import {
  record,
  resume,
  type Checkpoint,
} from "../../../../icvs/foundation/coordination.js";
import type {
  Catalogue,
  Scope,
} from "../../../../icvs/foundation/contracts.js";
import {
  inspectCandidates,
  type Review,
} from "../../../../icvs/foundation/qualification.js";

type Command = Exclude<Parameters<typeof record>[1], { kind: "redirect" }>;

// Trusted supervisor input, never parsed from a client request or plan.
// The saved head is an external reference copy, not part of the draft.
export type Decision = {
  actor: string;
  supervisor: string;
  head: string;
  command: string;
  reviewSnapshot: string;
  unit: string;
  attempt: number;
  issued: number;
  expires: number;
  resource: "sample-table@1";
  senders: string[];
};

export function supervise(
  checkpoint: Checkpoint,
  action: Command,
  scope: Scope,
  catalogue: Catalogue,
  review: Review,
  decision: Decision,
) {
  if (
    scope.environment !== "synthetic-local" ||
    scope.role !== "Governor" ||
    decision.actor !== scope.actor ||
    decision.supervisor !== review.authority ||
    decision.resource !== "sample-table@1" ||
    decision.reviewSnapshot !== stableJson(review) ||
    decision.head !== stableJson(checkpoint) ||
    decision.command !== stableJson(action) ||
    !Number.isSafeInteger(decision.issued) ||
    !Number.isSafeInteger(decision.expires) ||
    decision.issued > scope.now ||
    scope.now >= decision.expires ||
    decision.expires - decision.issued > 10
  )
    throw Error("Missing, stale or mismatched supervisor decision");
  const view = resume(checkpoint, catalogue, scope);
  const step = checkpoint.plan.steps.find((s) => s.id === action.step);
  const task = view.work.get(action.step);
  if (!step || !task || view.successor) throw Error("Unknown or closed step");
  const assigning = action.kind === "assign";
  const unit = assigning ? action.unit : task.unit;
  const attempt = task.attempt + Number(assigning);
  if (
    !unit ||
    decision.unit !== unit ||
    decision.attempt !== attempt ||
    attempt > 2
  )
    throw Error("Assignment fence or retry limit");
  const candidate = inspectCandidates(
    catalogue,
    checkpoint.plan,
    step.id,
    scope,
    review,
  ).find((c) => c.unit.id === unit);
  if (!candidate?.eligible || !candidate.grant)
    throw Error("Ineligible candidate");
  if (step.parents.length) {
    const senders = step.parents.map((id) => {
      const sender = view.work.get(id)?.unit;
      if (
        !inspectCandidates(catalogue, checkpoint.plan, id, scope, review).some(
          (c) => c.unit.id === sender && c.eligible,
        )
      )
        throw Error("Unavailable handoff sender");
      return sender;
    });
    if (
      senders.some((id) => !id || id === unit) ||
      stableJson(senders) !== stableJson(decision.senders) ||
      !candidate.grant.capabilities.includes("handoff.accept") ||
      !candidate.grant.permissions.includes("receive:evidence")
    )
      throw Error("Forbidden handoff");
  }
  if (!assigning && action.kind !== "fail" && task.stage === "RUNNING") {
    const start = checkpoint.events
      .slice()
      .reverse()
      .find((e) => e.kind === "start" && e.step === step.id);
    if (!start || scope.now - start.at >= 20)
      throw Error("Timed out; reconcile interruption first");
  }
  const next = record(checkpoint, action, catalogue, scope);
  const work = resume(next, catalogue, scope).work.get(step.id)!;
  return {
    checkpoint: next,
    receipt: {
      mode: "supervised-synthetic",
      actor: scope.actor,
      supervisor: review.authority,
      plan: checkpoint.plan.id,
      revision: stableJson(checkpoint.plan),
      sequence: next.events.length,
      at: scope.now,
      step: step.id,
      unit,
      attempt,
      mandate: work.mandateRef,
      bindings: candidate.evidence.map(
        (e) => e.binding!.id + "@" + e.binding!.revision,
      ),
      action: action.kind,
      state: work.stage,
      parents: work.parents ?? [],
    },
  };
}

import { copyJson } from "../../max-core/state/value.js";
import {
  validatePlan,
  type Catalogue,
  type Plan,
  type Scope,
} from "./contracts.js";
import { discover } from "./discovery.js";
import { verifyFixture } from "./verification.js";
import type { Receipt, ReceiptScope } from "./fixtures.js";

type Action =
  | { kind: "assign"; step: string; unit: string }
  | { kind: "handoff"; step: string; parents: string[] }
  | { kind: "start"; step: string }
  | {
      kind: "fail";
      step: string;
      reason: "failed-fixture" | "handoff-failed" | "interrupted";
    }
  | { kind: "complete"; step: string; receipt: Receipt }
  | { kind: "verify"; step: string }
  | { kind: "reject-evidence"; step: string }
  | { kind: "redirect"; successor: string };
export type Event = Action & { sequence: number; at: number };
export type Checkpoint = { version: 1; plan: Plan; events: Event[] };
type Work = {
  stage:
    "PROPOSED" | "ASSIGNED" | "RUNNING" | "FAILED" | "COMPLETED" | "VERIFIED";
  attempt: number;
  unit?: string;
  bindingRefs?: string[];
  mandateRef?: string;
  parents?: string[];
  receipt?: Receipt;
  reason?: string;
};
type Projection = { work: Map<string, Work>; successor?: string };

function qualify(
  cat: Catalogue,
  plan: Plan,
  id: string,
  scope: Scope,
  unit: string,
) {
  const c = discover(cat, plan, id, scope).find((c) => c.unit.id === unit);
  if (
    scope.environment !== "synthetic-local" ||
    c?.stage !== "EXECUTABLE" ||
    !c.bindings ||
    !c.mandate
  )
    throw Error("No executable synthetic mandate");
  return {
    bindings: c.bindings.map((b) => b.id + "@" + b.revision),
    mandate: c.mandate.id + "@" + c.mandate.revision,
  };
}
function receiptScope(plan: Plan, step: string, task: Work): ReceiptScope {
  if (!task.unit || !task.bindingRefs) throw Error("Missing assignment");
  return {
    plan: plan.id,
    step,
    unit: task.unit,
    attempt: task.attempt,
    bindings: task.bindingRefs,
    parents: task.parents ?? [],
  };
}
function receiptRef(receipt: Receipt) {
  return receipt.plan + "/" + receipt.step + "/" + receipt.attempt;
}

/** Replay pure coordination decisions. Catalogue and actor are externally pinned fixture inputs, not authority stored in a checkpoint. */
export function resume(
  checkpoint: Checkpoint,
  cat: Catalogue,
  actor: Scope,
): Projection {
  if (
    checkpoint.version !== 1 ||
    actor.role !== "Governor" ||
    actor.environment !== "synthetic-local" ||
    !Number.isSafeInteger(actor.now) ||
    checkpoint.events.length > 100
  )
    throw Error("Invalid synthetic checkpoint scope");
  const plan = validatePlan(checkpoint.plan);
  const work = new Map(
    plan.steps.map((s) => [s.id, { stage: "PROPOSED", attempt: 0 } as Work]),
  );
  let successor: string | undefined;
  let time = 0;
  for (const [index, e] of checkpoint.events.entries()) {
    if (
      e.sequence !== index + 1 ||
      !Number.isSafeInteger(e.at) ||
      e.at < time ||
      e.at > actor.now ||
      successor
    )
      throw Error("Stale, reordered or superseded checkpoint");
    time = e.at;
    const scope = { ...actor, now: e.at };
    if (e.kind === "redirect") {
      if (
        !/^[a-zA-Z0-9_.-]{1,120}$/.test(e.successor) ||
        e.successor === plan.id
      )
        throw Error("Invalid successor");
      successor = e.successor;
      continue;
    }
    const step = plan.steps.find((s) => s.id === e.step);
    const task = work.get(e.step);
    if (!step || !task) throw Error("Unknown work item");
    if (e.kind === "assign") {
      if (task.stage !== "PROPOSED" && task.stage !== "FAILED")
        throw Error("Assignment already active");
      if (task.reason === "interrupted" && task.unit !== e.unit)
        throw Error("Reconcile interrupted fixture with its recorded unit");
      if (!step.parents.every((p) => work.get(p)?.stage === "VERIFIED"))
        throw Error("Parent evidence is not verified");
      const selected = qualify(cat, plan, e.step, scope, e.unit);
      work.set(e.step, {
        stage: "ASSIGNED",
        unit: e.unit,
        attempt: task.attempt + 1,
        bindingRefs: selected.bindings,
        mandateRef: selected.mandate,
      });
      continue;
    }
    if (e.kind === "fail") {
      if (
        (e.reason === "handoff-failed" &&
          (task.stage !== "ASSIGNED" || !step.parents.length)) ||
        ((e.reason === "failed-fixture" || e.reason === "interrupted") &&
          task.stage !== "RUNNING") ||
        !["handoff-failed", "failed-fixture", "interrupted"].includes(e.reason)
      )
        throw Error("Invalid failure transition");
      task.stage = "FAILED";
      task.reason = e.reason;
      continue;
    }
    if (!task.unit) throw Error("No assignment");
    const selected = qualify(cat, plan, e.step, scope, task.unit);
    if (
      selected.mandate !== task.mandateRef ||
      selected.bindings.join("\n") !== task.bindingRefs?.join("\n")
    )
      throw Error("Assignment context changed");
    switch (e.kind) {
      case "handoff": {
        if (task.stage !== "ASSIGNED" || !step.parents.length || task.parents)
          throw Error("Unexpected or duplicate handoff");
        const refs = step.parents.map((id) => {
          const parent = work.get(id);
          if (parent?.stage !== "VERIFIED" || !parent.receipt)
            throw Error("Parent evidence is not verified");
          return receiptRef(parent.receipt);
        });
        if (
          e.parents.length !== refs.length ||
          refs.some((ref, i) => ref !== e.parents[i])
        )
          throw Error("Handoff references do not match");
        task.parents = refs;
        break;
      }
      case "start":
        if (task.stage !== "ASSIGNED" || (step.parents.length && !task.parents))
          throw Error("Assignment or handoff missing");
        task.stage = "RUNNING";
        break;
      case "complete":
        if (task.stage !== "RUNNING") throw Error("No running assignment");
        if (e.receipt.kind !== "synthetic")
          throw Error("Only fixture receipts are accepted");
        task.receipt = copyJson(e.receipt) as Receipt;
        task.stage = "COMPLETED";
        break;
      case "reject-evidence":
        if (
          task.stage !== "COMPLETED" ||
          !task.receipt ||
          verifyFixture(task.receipt, receiptScope(plan, e.step, task))
        )
          throw Error("No invalid evidence to reject");
        task.stage = "FAILED";
        task.reason = "evidence-rejected";
        break;
      case "verify":
        if (
          task.stage !== "COMPLETED" ||
          !task.receipt ||
          !verifyFixture(task.receipt, receiptScope(plan, e.step, task))
        )
          throw Error("Evidence verification failed");
        task.stage = "VERIFIED";
        break;
      default:
        throw Error("Unknown coordination action");
    }
  }
  return { work, successor };
}

export function record(
  checkpoint: Checkpoint,
  action: Action,
  catalogue: Catalogue,
  scope: Scope,
): Checkpoint {
  const next = copyJson({
    ...checkpoint,
    events: [
      ...checkpoint.events,
      { ...action, sequence: checkpoint.events.length + 1, at: scope.now },
    ],
  }) as Checkpoint;
  resume(next, catalogue, scope);
  return next;
}

export function fixtureInput(
  checkpoint: Checkpoint,
  step: string,
  cat: Catalogue,
  scope: Scope,
): ReceiptScope {
  const view = resume(checkpoint, cat, scope);
  const task = view.work.get(step);
  if (view.successor || task?.stage !== "RUNNING" || !task.unit)
    throw Error("No authorized running fixture");
  const selected = qualify(cat, checkpoint.plan, step, scope, task.unit);
  if (
    selected.mandate !== task.mandateRef ||
    selected.bindings.join("\n") !== task.bindingRefs?.join("\n")
  )
    throw Error("Assignment context changed");
  return receiptScope(checkpoint.plan, step, task);
}

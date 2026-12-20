import { stableJson } from "../../../max-core/state/value.js";
import {
  fixtureInput,
  type Checkpoint,
} from "../../../icvs/foundation/coordination.js";
import {
  fixtureCatalogue,
  fixtureReview,
  fixtureScope,
  readFixture,
} from "../../../icvs/foundation/fixtures.js";
import { planObjective } from "../../../portal-os/foundation-plan.js";
import { supervise, type Decision } from "../src/icvs/supervised-fixture.js";

export const source = "fixture-archive";
export const reviewer = "fixture-review";

export function sample() {
  const plan = planObjective("river", {
    kind: "research",
    goal: "Can seasonal shade affect reed growth?",
  }).plan!;
  const cat = fixtureCatalogue(plan);
  const review = fixtureReview(plan);
  const scope = { ...fixtureScope };
  const head: Checkpoint = { version: 1, plan, events: [] };
  return { cat, review, scope, head };
}

// Scripted supervisor inputs for isolated tests only.
export function permit(
  s: ReturnType<typeof sample>,
  command: Parameters<typeof supervise>[1],
  attempt = 1,
): Decision {
  const receiving = command.step === "verify";
  return {
    head: stableJson(s.head),
    reviewSnapshot: stableJson(s.review),
    command: stableJson(command),
    unit: receiving ? reviewer : source,
    issued: s.scope.now,
    expires: s.scope.now + 4,
    actor: "fixture-governor",
    supervisor: "fixture-supervisor",
    attempt,
    resource: "sample-table@1",
    senders: receiving ? [source] : [],
  };
}
export function advance(
  s: ReturnType<typeof sample>,
  command: Parameters<typeof supervise>[1],
  approval = permit(s, command),
) {
  const result = supervise(s.head, command, s.scope, s.cat, s.review, approval);
  s.head = JSON.parse(JSON.stringify(result.checkpoint));
  return result.receipt;
}

export function trace() {
  const s = sample();
  const receipts = [];
  for (const [step, unit] of [
    ["research", source],
    ["verify", reviewer],
  ]) {
    receipts.push(advance(s, { kind: "assign", step, unit }));
    if (step === "verify")
      receipts.push(
        advance(s, { kind: "handoff", step, parents: ["river/research/1"] }),
      );
    receipts.push(advance(s, { kind: "start", step }));
    const receipt = readFixture(
      fixtureInput(s.head, step, s.cat, s.scope),
      s.scope.environment,
    );
    receipts.push(advance(s, { kind: "complete", step, receipt }));
    receipts.push(advance(s, { kind: "verify", step }));
  }
  return { receipts, checkpoint: s.head };
}

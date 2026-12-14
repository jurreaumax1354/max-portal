import type { Source } from "../studio/workspace.js";
import { blocks } from "../twins/blocks.js";
import { fingerprint } from "../nfl-comparison.js";
import { qualify } from "../twins/research.js";
// Alternate the supplying offense. Each sampled segment contributes a paired score
// and concession from one historical opponent. This is a stress test only.
export async function trajectory(
  s: Source,
  seed: number,
  swapAt = 5,
  exclude = "",
) {
  if (!Number.isInteger(swapAt) || swapAt < 1 || swapAt > 5)
    throw Error("Invalid branch point");
  const run = await blocks(s, seed, exclude),
    { c } = await qualify(s);
  const config = {
    version: "opponent-pairs-v1",
    seed,
    swapAt,
    exclude,
    baseline: run.id,
    cut: c.digest,
  };
  const score = [0, 0],
    steps = [];
  if (run.first)
    for (let i = 0; i < 4; i++) {
      const offense = (i + Number(i + 1 >= swapAt)) % 2,
        block = run.first[offense],
        step = block.steps[i],
        p = c.included.find((x) => x.ref === block.ref)!.packet,
        seg = p.segments.find((x) => x.id === step.event)!;
      score[offense] += seg.points;
      score[1 - offense] += seg.allowed;
      steps.push({
        revision: i + 1,
        offset: i * 4000,
        offense,
        score: [...score],
        ref: block.ref,
        cluster: step.cluster,
        event: step.event,
        unit: step.unit,
        action: step.kind,
        state: seg.state,
        rival: p.rival,
      });
    }
  return {
    config,
    steps,
    reason: run.reason,
    classification: "SYNTHETIC_COUNTERFACTUAL",
    digest: await fingerprint([config, steps]),
  };
}

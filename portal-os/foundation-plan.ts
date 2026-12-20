import {
  validatePlan,
  type Capability,
  type Need,
  type Step,
} from "../icvs/foundation/contracts.js";
import type { Objective } from "./operations-objective.js";

export type FoundationObjective = {
  goal: string;
  kind: Objective["kind"] | "math" | "simulation" | "sports";
};

export function foundationIntent(prompt: string) {
  const text = prompt.trim().replace(/^bee?-?max[, :]\s*/i, "");
  const m =
    /^(?:(instead)[,:]? )?(?:(?:i (?:want|would like) to|let's|can we) )?(simulate|model|prove|derive|calculate|analy[sz]e|compare|test|investigate|explore|assess)\s+(.+)$/i.exec(
      text,
    );
  if (!m) return null;
  const goal = m[3].replace(/[.!?]+$/, "").trim();
  const kind = /\b(?:max[- ]sports?|nba|nfl|rebounds?|possessions?)\b/i.test(
    goal,
  )
    ? "sports"
    : /^(simulate|model)$/i.test(m[2]) ||
        /\b(?:max[- ]sim|simulations?|scenarios?|counterfactuals?)\b/i.test(
          goal,
        )
      ? "simulation"
      : /^(prove|derive|calculate)$/i.test(m[2]) ||
          /\b(?:equations?|theorems?|proofs?)\b/i.test(goal)
        ? "math"
        : null;
  return kind && goal && goal.length <= 100
    ? {
        type: "propose" as const,
        objective: { kind, goal } as FoundationObjective,
        redirect: !!m[1],
      }
    : null;
}

const vague =
  /^(?:(?:an?|some|the) )?(?:new |something )?(?:scientific possibility|commercial opportunity|development objective|idea|possibility|new|interesting)$/i;

/** Assemble obligations from domain and evidence needs. Plans are proposals, never commands. */
export function planObjective(id: string, objective: FoundationObjective) {
  if (vague.test(objective.goal))
    return {
      question: "What specific question or outcome should this work address?",
    } as const;
  const steps: Step[] = [];
  const add = (
    id: string,
    description: string,
    capability: Capability,
    knowledge: string[],
    parents: string[] = [],
    extra: Need[] = [],
  ) => {
    steps.push({
      id,
      description,
      needs: [{ capability, knowledge, version: 1 }, ...extra],
      parents,
    });
    return id;
  };
  const goal = objective.goal;
  const sports =
    objective.kind === "sports" || /\b(?:nba|nfl|max[- ]sports?)\b/i.test(goal);
  const simulation =
    objective.kind === "simulation" ||
    /\b(?:simulat\w+|counterfactuals?|max[- ]sim)\b/i.test(goal);
  const math =
    objective.kind === "math" ||
    /\b(?:proof|derive|equations?|theorem|commut\w+)\b/i.test(goal);
  const explicitExternal =
    /\b(?:published|current standards?|external sources?|literature|public docs|latest specifications?)\b/i.test(
      goal,
    );
  const explicitLocal =
    /\b(?:local|provided|recorded|existing) (?:data|dataset|test logs?|observations?|records?)\b/i.test(
      goal,
    );
  const sourceSteps: string[] = [];
  if (objective.kind === "development")
    sourceSteps.push(
      add(
        "inspect",
        "Inspect authorized source and requirements",
        "local.inspect",
        ["workspace"],
      ),
    );
  if (sports || explicitLocal || objective.kind === "commercial")
    sourceSteps.push(
      add(
        "data",
        sports
          ? "Read authorized sports observations"
          : "Read scoped supporting records",
        "data.read",
        [sports ? "sports" : "records"],
      ),
    );
  if (
    explicitExternal ||
    (!explicitLocal &&
      !sports &&
      objective.kind === "research" &&
      !math &&
      !simulation)
  )
    sourceSteps.push(
      add(
        "research",
        "Find attributable evidence for the stated question",
        "research.retrieve",
        ["sources"],
      ),
    );
  let analyses = [...sourceSteps];
  if (math)
    analyses.push(
      add(
        "derive",
        "Derive the result and state assumptions",
        "math.reason",
        ["mathematics"],
        sourceSteps,
      ),
    );
  if (sports)
    analyses.push(
      add(
        "sports",
        "Analyze observations within sport-specific constraints",
        "sports.analyze",
        ["sports"],
        sourceSteps,
      ),
    );
  if (simulation)
    analyses.push(
      add(
        "simulate",
        "Compare bounded scenarios with pinned inputs and seed",
        "sim.run",
        ["simulation"],
        analyses.slice(),
      ),
    );
  if (objective.kind === "commercial" || objective.kind === "development")
    analyses = [
      add(
        "assess",
        objective.kind === "commercial"
          ? "Assess demand, alternatives and uncertainty"
          : "Propose a development approach and affected checks",
        "workflow.plan",
        ["planning"],
        analyses,
      ),
    ];
  add(
    "verify",
    "Check evidence, assumptions and unsupported claims",
    "reality.verify",
    ["verification"],
    analyses,
  );
  return {
    plan: validatePlan({ id, protocol: 1, objective: goal, steps }),
  } as const;
}

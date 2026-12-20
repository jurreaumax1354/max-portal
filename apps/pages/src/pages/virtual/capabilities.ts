import { modes } from "../../components/max-sim/modes";
import { createContext, type MutableRefObject } from "react";
import { rolePolicy } from "../../security/RolePolicy";

export const root = "/portal/domains/max-virtual";
export const capabilities = {
  "max-flow": {
    name: "MAX-FLOW",
    purpose:
      "Trace a transition and inspect the signals available for latent state. No latent model is connected.",
  },
  "hidden-game": {
    name: "HIDDEN GAME",
    purpose:
      "Compare visible actions with relationships, constraints and possible alternatives.",
  },
  "nuance-engine": {
    name: "NUANCE ENGINE",
    purpose:
      "Explore four proposed interpretations of the same evidence. No learned or calibrated model is connected.",
  },
};
export type Lens = keyof typeof capabilities;
export const lenses = Object.keys(capabilities) as Lens[];
export type Reading = {
  source: string;
  event: string;
  change: string;
  relations: string;
  interpretation: string;
  possibility: string;
  response: string;
  before: string;
  after: string;
};
export const CurrentReading =
  createContext<MutableRefObject<Reading | null> | null>(null);
export function virtualQuestion(
  input: string,
  role: string,
  reading?: Reading | null,
) {
  const phrase = input
    .trim()
    .toLowerCase()
    .replace(/^bee?-?max[,:]?\s+/, "")
    .replace(/[.!?]+$/, "")
    .replace(/\s+/g, " ");
  if (/^(?:show me |compare |explain )?max[- ]sim modes$/.test(phrase)) {
    if (!rolePolicy(role).canConverse)
      return { message: "Governor access required." };
    return {
      path: root + "/max-flow",
      message:
        "MAX-SIM · " +
        modes
          .map(
            (m) => m.title + " (A " + m.chanceA + "% vs B " + m.chanceB + "%)",
          )
          .join("; ") +
        ". Open the synthetic scenarios under BEEMAX World. Compare counts using the same seed; these do not predict the selected event. Nothing ran.",
    };
  }
  const action = phrase === "run a simulation of this transition";
  const target =
    /^(?:show me |explain |open )?(?:the )?hidden[- ]game$/.test(phrase) ||
    phrase === "compare the visible event with the underlying dynamics"
      ? "hidden-game"
      : /^(?:what nuances are emerging|(?:show me |explain |open )?(?:the )?nuance[- ]engine)$/.test(
            phrase,
          )
        ? "nuance-engine"
        : /^(?:what is max[- ]flow detecting|what changed in the underlying state|(?:show me |explain |open )?max[- ]flow)$/.test(
              phrase,
            ) || action
          ? "max-flow"
          : /^(?:show me |explain |open )?max[- ]virtual$/.test(phrase)
            ? "overview"
            : null;
  if (!target) return null;
  const policy = rolePolicy(role);
  if (!policy.canViewDomain("max-virtual"))
    return { message: "Staff access required." };
  if (action && !policy.canOperateSimulations)
    return {
      message: "Only the Governor can preview an alternative. Nothing ran.",
    };
  if (target === "overview")
    return {
      path: root,
      message:
        "MAX VIRTUAL connects state history, hidden relationships and proposed nuance lenses for local inspection.",
    };
  const { name, purpose } = capabilities[target];
  const detail = reading
    ? reading.source +
      " · " +
      reading.event +
      " " +
      (target === "hidden-game"
        ? reading.relations
        : target === "nuance-engine"
          ? reading.interpretation
          : reading.change)
    : "Choose a domain and transition to inspect its evidence.";
  return {
    path: root + "/" + target,
    message:
      name +
      " · " +
      purpose +
      " " +
      detail +
      (action
        ? " Select a branch and preview it locally. No MAX-SIM run or ICV assignment started."
        : ""),
  };
}

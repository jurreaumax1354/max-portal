import { parseProjectPlan } from "../icvs/project-plan.js";

const profiles = {
  research: [
    "Frame a testable question",
    "Compare published evidence",
    "Assess evidence and counterclaims",
  ],
  commercial: [
    "Establish customer demand",
    "Identify alternatives and constraints",
    "Assess feasibility from both studies",
  ],
  development: [
    "Inspect existing implementation",
    "Identify requirements and relevant prior work",
    "Specify and review an implementation approach",
  ],
} as const;

export type ObjectiveKind = keyof typeof profiles;
export type Objective = { kind: ObjectiveKind; goal: string };

export function interpretObjective(prompt: string) {
  const text = prompt
    .trim()
    .replace(/^bee?-?max[, :]\s*/i, "")
    .replace(/\s+/g, " ");
  if (
    /^(?:resume|continue) (?:my |the )?(?:saved )?(?:objectives?|workflows?)\.?$/i.test(
      text,
    )
  )
    return { type: "resume" } as const;
  const m =
    /^(?:(instead)[,:]? )?(?:i (?:want|would like) to |let's |let us |can we )?(investigate|explore|research|evaluate|assess|plan|develop|design|build) (.+)$/i.exec(
      text,
    );
  if (!m) return null;
  const goal = m[3].replace(/[.?!]+$/, "").trim();
  if (
    !goal ||
    goal.length > 100 ||
    (m[3].endsWith("?") && !/^can we /i.test(text))
  )
    return null;
  // Reserve existing named domain routes for their scoped permission and planning logic.
  if (
    /\b(?:max[- ](?:sports?|chess|games|media|virtual|sim)|sports desk)\b/i.test(
      goal,
    )
  )
    return null;
  if (
    !m[1] &&
    !/^(?:i (?:want|would like) to |let's |let us |can we )/i.test(text)
  )
    return null;
  const kind: ObjectiveKind =
    /\b(?:commercial|markets?|customers?|business|revenues?|buyers?)\b/i.test(
      goal,
    )
      ? "commercial"
      : /^(?:plan|develop|design|build)$/i.test(m[2])
        ? "development"
        : "research";
  return {
    type: "propose",
    objective: { kind, goal },
    redirect: !!m[1],
  } as const;
}

export function objectivePlan({ kind, goal }: Objective) {
  const [first, second, last] = profiles[kind];
  return parseProjectPlan({
    name: goal,
    module: "max-intelligence",
    steps: [
      {
        key: "context",
        name: first + ": " + goal,
        capability: "research",
        dependsOn: [],
      },
      {
        key: "evidence",
        name: second + ": " + goal,
        capability: "research",
        dependsOn: [],
      },
      {
        key: "assessment",
        name: last + ": " + goal,
        capability: "analysis",
        dependsOn: ["context", "evidence"],
      },
    ],
  })!;
}

export function researchNeed({ kind, goal }: Objective) {
  return kind === "development" &&
    !/\b(?:current|latest|external|public|standards?)\b/i.test(goal)
    ? "Inspect authorized repository materials first. Reassess whether external sources are needed."
    : "Source evidence is needed before drawing a conclusion. The research ICV needs approved sources; this objective has not been sent out.";
}

export function needsClarification({ goal }: Objective) {
  return /^(?:(?:an?|some|the) )?(?:new )?(?:scientific possibility|commercial opportunity|development objective|idea|possibility)$/i.test(
    goal,
  );
}

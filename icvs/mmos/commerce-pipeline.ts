import type { Opportunity, Stage } from "./marketplace-interest";

const next: Record<Stage, string> = {
  received: "Assess request and qualification",
  assessed: "Check extension readiness and route",
  routed: "Assign follow-up",
  "follow-up": "Review outcome",
  closed: "Retain closure history",
  withdrawn: "No further contact",
};

// Scope customer counts to the receiving extension. Never merge identities
// between teams or treat an enquiry as an agreement, order or payment.
export function commercePipeline(items: readonly Opportunity[]) {
  const groups = new Map<
    string,
    {
      team: string;
      customers: Set<string>;
      open: number;
      interests: number;
      steps: Map<string, number>;
    }
  >();
  for (const item of items) {
    const last = item.history.at(-1);
    if (!last) continue;
    const team = last.team || "Unassigned";
    const group = groups.get(team) ?? {
      team,
      customers: new Set<string>(),
      open: 0,
      interests: 0,
      steps: new Map<string, number>(),
    };
    const active =
      item.submission.consent &&
      last.stage !== "closed" &&
      last.stage !== "withdrawn";
    if (active) {
      group.customers.add(item.customerId);
      group.open++;
      if (item.submission.kind === "purchase interest") group.interests++;
    }
    const step = item.submission.consent
      ? next[last.stage]
      : "No further contact";
    group.steps.set(step, (group.steps.get(step) ?? 0) + 1);
    groups.set(team, group);
  }
  return [...groups.values()].map((g) => ({
    ...g,
    customers: g.customers.size,
    steps: [...g.steps],
  }));
}

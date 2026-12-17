import { departments, roles } from "./roster";
import { dutyWindow } from "./mission";

// Fictional lab assignments only. No authority over external services or real decisions.
export function assignment(actor: string) {
  if (actor === "governor") return "coordinator";
  if (actor === "second-governor") return "reviewer";
  if (actor === "lab-founder") return "simulator";
  if (/^lab-lead-D(0[1-9]|1[0-6])$/.test(actor)) return actor.slice(-3);
  return null;
}
export type Event = {
  id: string;
  revision: number;
  actor: string;
  at: number;
  action: string;
  evidence: string;
  note: string;
};
type Packet = { risk: string; impact: string; recommendation: string };
export type Task = {
  id: string;
  dept: string;
  description: string;
  owner: string;
  packet?: Packet;
  state: "Open" | "Active" | "Completed" | "Closed" | "Cancelled";
  decision: "Routine" | "Submitted" | "Reviewed" | "Approved" | "Declined";
  escalated: boolean;
  history: Event[];
};
export function allowed(task: Task, actor: string) {
  const role = assignment(actor);
  if (!role || ["Closed", "Cancelled"].includes(task.state)) return [];
  if (role === "reviewer")
    return task.decision === "Submitted" && task.history[0].actor !== actor
      ? ["Review"]
      : [];
  if (role === "simulator")
    return task.decision === "Reviewed" &&
      !task.history.some((e) => e.actor === actor)
      ? ["Approve", "Decline"]
      : [];
  if (role !== "coordinator" && role !== task.dept) return [];
  if (task.decision === "Declined") return ["Cancel"];
  if (task.state === "Completed") return ["Close"];
  const actions = task.escalated ? ["Attach"] : ["Attach", "Escalate"];
  if (task.decision === "Approved" || task.decision === "Routine")
    actions.push(task.state === "Open" ? "Start" : "Complete");
  return actions;
}
export function view(task: Task, actor: string) {
  const last = task.history.at(-1)!;
  const done = ["Completed", "Closed", "Cancelled"].includes(task.state);
  const resolved = task.history.find((e) =>
    ["Complete", "Cancel"].includes(e.action),
  );
  return {
    ...task,
    actions: allowed(task, actor),
    revision: last.revision,
    ...dutyWindow(task.history[0].at, resolved?.at ?? Date.now(), done),
  };
}
export type Duty = ReturnType<typeof view>;
function field(x: unknown) {
  if (typeof x !== "string" || !x.trim() || x.length > 300)
    throw Error("Invalid field");
  return x.trim();
}
export function transition(
  prior: Task | undefined,
  actor: string,
  input: Record<string, unknown>,
): Task {
  const role = assignment(actor);
  const action = field(input.action);
  const evidence = field(input.evidence);
  const at = Date.now();
  if (!prior) {
    const dept = field(input.dept);
    const index = departments.findIndex((d) => d.startsWith(dept + " ·"));
    if (
      action !== "Create" ||
      index < 0 ||
      !(role === "coordinator" || role === dept) ||
      (input.owner !== "role" && input.owner !== "icv") ||
      (input.scope !== "routine" && input.scope !== "reserved")
    )
      throw Error("Invalid creation");
    const id = crypto.randomUUID();
    const packet =
      input.scope === "reserved"
        ? {
            risk: field(input.risk),
            impact: field(input.impact),
            recommendation: field(input.recommendation),
          }
        : undefined;
    return {
      id,
      dept,
      description: field(input.description),
      owner:
        input.owner === "icv"
          ? roles[index] + " (supervised by " + dept + " lead)"
          : dept + " lead",
      packet,
      state: "Open",
      decision: packet ? "Submitted" : "Routine",
      escalated: false,
      history: [
        {
          id,
          revision: 1,
          actor,
          action,
          at,
          evidence,
          note: packet ? "Submitted for review" : "Routine duty",
        },
      ],
    };
  }
  if (!allowed(prior, actor).includes(action))
    throw Error("Restricted transition");
  const task = {
    ...prior,
    history: [
      ...prior.history,
      {
        id: prior.id,
        revision: prior.history.length + 1,
        actor,
        action,
        at,
        evidence,
        note: field(input.note),
      },
    ],
  };
  switch (action) {
    case "Review":
      task.decision = "Reviewed";
      break;
    case "Approve":
      task.decision = "Approved";
      break;
    case "Decline":
      task.decision = "Declined";
      break;
    case "Start":
      task.state = "Active";
      break;
    case "Complete":
      task.state = "Completed";
      break;
    case "Close":
      task.state = "Closed";
      break;
    case "Cancel":
      task.state = "Cancelled";
      break;
    case "Escalate":
      task.escalated = true;
      break;
  }
  return task;
}

import { timestamp } from "../../../../icvs/evidence-time";
import { capabilityTargets, projectLeaseMs, parseProjectPlan } from "../../../../icvs/project-plan";
import { orderProjectSteps } from "../pages/mission-control/components/project-step-order";
import type { Project, ProjectStep } from "../api/projects";
import { observationFreshness } from "../routes/workspace-context";

export function ambiguousObjective(label: string) {
  return /^(?:tbd|todo|untitled|unknown|\?+)$/i.test(label.trim());
}

/** UI readiness only; the Worker remains the authority for all project writes. */
export function canActOnProject(
  role: string,
  actorId: string,
  selected: string,
  detail: {
    data?: Pick<Project, "actor" | "id"> | null;
    error?: string;
    loading: boolean;
    refreshing: boolean;
    updatedAt?: number;
  },
  now: number,
) {
  return role === "Governor" && !!actorId && !!selected &&
    detail.data?.id === selected && detail.data.actor === actorId &&
    !detail.error && !detail.loading && !detail.refreshing &&
    detail.updatedAt !== undefined && observationFreshness(detail.updatedAt, now) === "current";
}

/** Present the recorded state without guessing whether an executor call ran. */
export function projectStepStatus(step: ProjectStep): { label: string; guidance?: string } {
  if (!step.failureCode) return { label: step.status };
  if (step.failureCode === "EXECUTOR_UNAVAILABLE")
    return {
      label: step.status === "pending" ? "Waiting for recovery" : "Needs attention",
      guidance: step.resultId
        ? "A project result is linked. Check it and the executor logs before another attempt."
        : "No project result is linked. The cause is not yet known; check the executor record before another attempt.",
    };
  if (step.failureCode === "EXECUTOR_NOT_CONFIGURED")
    return {
      label: "Needs attention",
      guidance: "The project executor is not configured. Configure it before trying again.",
    };
  if (step.failureCode === "EXECUTOR_PENDING")
    return {
      label: "Waiting for executor response",
      guidance: "The executor has not returned a completed result yet.",
    };
  if (step.failureCode === "SOURCE_NOT_CONFIGURED")
    return {
      label: "Needs attention",
      guidance: "The research source is not configured. Configure it before continuing.",
    };
  if (step.failureCode === "REVIEW_REJECTED")
    return {
      label: "Rejected",
      guidance: "The reviewed result was rejected. Create a new project for another attempt.",
    };
  if (step.failureCode === "PROJECT_CANCELLED") return { label: "Cancelled" };
  return { label: "Needs attention", guidance: "Check the project events and logs before taking the next step." };
}

export function projectStatus(project: Pick<Project, "status" | "steps">): string {
  if (
    project.status === "running" &&
    project.steps.some((step) => step.status === "pending" && step.failureCode === "EXECUTOR_UNAVAILABLE")
  ) {
    return "Waiting for recovery";
  }
  return project.status;
}

export type Registration = { id: string; role: string; status: string };
type Event = Project["events"][number];
const present = (value: unknown): value is string => typeof value === "string" && !!value.trim();
const unique = (ids: string[]) => ids.every(present) && new Set(ids).size === ids.length;
const approved = (events: Event[]) =>
  events.length === 1 &&
  events[0]!.details?.decision === "approved" &&
  present(events[0]!.details.reviewId) &&
  present(events[0]!.details.reason);

export function inProjectScope(project: Project, selected: string, actor: string) {
  return (
    present(actor) &&
    project.actor === actor &&
    present(selected) &&
    project.id === selected &&
    present(project.correlationId) &&
    ["queued", "running", "paused", "failed", "review", "completed"].includes(project.status) &&
    project.events.every((e) => e.actor === actor && e.correlationId === project.correlationId)
  );
}

/** Read-only assessment of an ordered journal. The Worker still checks live authority and receipts. */
export function projectObjective(
  project: Project,
  selected: string,
  actor: string,
  registry?: Registration[],
  now = Date.now(),
) {
  if (!inProjectScope(project, selected, actor)) return null;
  const { steps, dependencies, events } = project;
  const signal = events.at(-1);
  const lineage: { step: string; result: string; review: string; event: string }[] = [];
  const gaps: string[] = [];
  const stop = (reason: string) => ({
    signal,
    lineage,
    gaps,
    done: lineage.length,
    total: steps.length,
    reason,
    objective: "Reconcile the project evidence before any further action.",
    blocked: true,
  });
  if (
    !present(project.name) ||
    !present(project.module) ||
    !steps.length ||
    steps.some((s) => !present(s.name) || !present(s.capability))
  )
    return stop("Governor: supply a project objective, domain and named steps with required capabilities.");
  const labels = steps.map((s) => s.name.trim().toLowerCase());
  if (
    !unique(labels) ||
    [project.name, ...labels].some(ambiguousObjective)
  )
    return stop("Governor: clarify ambiguous or repeated objectives and their expected outcomes.");
  const byKey = new Map(steps.map((s) => [s.stepKey, s]));
  const parents = (step: ProjectStep) =>
    dependencies.filter((edge) => edge.stepKey === step.stepKey).map((edge) => edge.dependsOn);
  const plan = parseProjectPlan({
    name: project.name,
    module: project.module,
    steps: steps.map((s) => ({
      key: s.stepKey,
      name: s.name,
      capability: s.capability,
      dependsOn: parents(s),
    })),
  });
  if (steps.some((s) => !Object.hasOwn(capabilityTargets, s.capability)))
    return stop("Capability gap: the plan requires an unsupported role. Ask the Governor to review the requirement.");
  if (!plan || dependencies.some((edge) => !byKey.has(edge.stepKey)))
    return stop("Governor: resolve missing, repeated or cyclic prerequisites in the plan.");
  if (
    !unique(steps.map((s) => s.id)) ||
    !unique(steps.map((s) => s.workflowId)) ||
    !unique(steps.map((s) => s.assignmentId)) ||
    !unique(steps.flatMap((s) => (s.resultId === null ? [] : [s.resultId])))
  )
    return stop("Missing or duplicate step, assignment, workflow or result identity. Escalate to the project owner.");
  if (
    !signal ||
    !unique(events.map((e) => e.id)) ||
    events.some(
      (e) =>
        !present(e.eventType) ||
        (e.stepId !== null && !steps.some((s) => s.id === e.stepId)) ||
        !(timestamp(e.createdAt) <= now),
    )
  )
    return stop("Project owner: check missing, duplicate, unrelated or future-dated events.");
  const state = events
    .filter(
      (e) => !e.stepId && /^project_(created|running|paused|failed|review|completed|cancelled)$/.test(e.eventType),
    )
    .at(-1);
  if (state?.eventType !== (project.status === "queued" ? "project_created" : `project_${project.status}`))
    return stop("Project status and recorded state disagree. Refresh and escalate to the project owner.");
  // Tied timestamps are valid. Journal order and wall-clock chronology must both agree.
  const precedes = (earlier: Event, later: Event) =>
    events.indexOf(earlier) < events.indexOf(later) && timestamp(earlier.createdAt) <= timestamp(later.createdAt);
  const ordered = orderProjectSteps(steps, dependencies);
  const ready = (s: ProjectStep) => parents(s).every((k) => byKey.get(k)?.status === "completed");
  for (const step of ordered) {
    const rows = events.filter((e) => e.stepId === step.id);
    const results = rows.filter((e) => e.eventType === "result_stored");
    const reviews = rows.filter((e) => e.eventType === "review_recorded");
    // Manual retries reset attempts. Bind to the lifetime claim number as the Worker does.
    const claims = rows.filter((e) => ["step_started", "step_reclaimed"].includes(e.eventType));
    const claim = claims.at(-1);
    const binding = rows.filter((e) => e.eventType === "inputs_bound").at(-1);
    const issue = (message: string) =>
      stop(`${step.stepKey}: ${message} Ask the project owner to reconcile the journal.`);
    if (step.icvId !== capabilityTargets[step.capability as keyof typeof capabilityTargets])
      return issue("Capability gap: assigned ICV does not match the declared target.");
    if (step.failureCode === "EXECUTOR_UNAVAILABLE")
      return issue("Check the executor record for prior effects. Do not duplicate work.");
    if (step.failureCode === "REVIEW_REJECTED") return issue("Review declined. Stop this assignment.");
    if (step.failureCode || step.status === "failed")
      return issue("Execution interrupted. Verify configuration and prior effects before considering recovery.");
    if (step.status === "pending") {
      if (step.resultId || results.length || reviews.length || binding || claim || step.attempts)
        return issue("Interrupted or contradictory pending assignment. Do not duplicate work.");
      continue;
    }
    if (!ready(step)) return issue("Prerequisite not approved.");
    if (step.status === "running" && claim && now - timestamp(claim.createdAt) >= projectLeaseMs)
      return issue(
        "Stale execution claim. Confirm the lease and external effects before recovery; do not retry automatically.",
      );
    if (
      !claim ||
      !binding ||
      !precedes(claim, binding) ||
      claim.details?.attempt !== step.attempts ||
      !Number.isInteger(step.attempts) ||
      step.attempts < 1 ||
      (claim.eventType === "step_started" &&
        (claim.details.assignmentId !== step.assignmentId ||
          claim.details.workflowId !== step.workflowId ||
          claim.details.icvId !== step.icvId)) ||
      binding.details?.assignmentId !== step.assignmentId ||
      binding.details.workflowId !== step.workflowId ||
      binding.details.icvId !== step.icvId ||
      binding.details.attempt !== step.attempts ||
      binding.details.claim !== claims.length ||
      rows.slice(rows.indexOf(claim)).filter((e) => e.eventType === "inputs_bound").length !== 1
    )
      return issue("Missing or mismatched execution binding.");
    const inputs = binding.details.parents;
    if (
      !Array.isArray(inputs) ||
      inputs.length !== parents(step).length ||
      !parents(step).every((key) => {
        const parent = byKey.get(key)!;
        const proof = lineage.find((l) => l.step === key);
        const approval = events.find((e) => e.id === proof?.event);
        return (
          proof && approval && precedes(approval, claim) &&
          inputs.some(
            (i) =>
              i?.stepId === parent.id &&
              i.assignmentId === parent.assignmentId &&
              i.workflowId === parent.workflowId &&
              i.icvId === parent.icvId &&
              i.resultId === proof.result &&
              i.reviewId === proof.review,
          )
        );
      })
    )
      return issue("Handoff does not match approved inputs.");
    if (step.status === "running") {
      if (step.resultId || results.length || reviews.length)
        return issue("Running status conflicts with stored results or review.");
      continue;
    }
    if (
      !present(step.summary) ||
      !step.payload ||
      Array.isArray(step.payload) ||
      typeof step.payload !== "object" ||
      !step.resultId ||
      results.length !== 1 ||
      results[0]!.details?.resultId !== step.resultId ||
      !precedes(binding, results[0]!) ||
      timestamp(results[0]!.createdAt) - timestamp(claim.createdAt) >= projectLeaseMs
    )
      return issue("Missing or inconsistent result receipt.");
    if (step.status === "review" && !reviews.length) continue;
    if (
      step.status !== "completed" ||
      !approved(reviews) ||
      !precedes(results[0]!, reviews[0]!)
    )
      return issue("Missing, conflicting or premature approval.");
    if (lineage.some((item) => item.review === reviews[0]!.details!.reviewId))
      return issue("Duplicate approval identity.");
    lineage.push({
      step: step.stepKey,
      result: step.resultId,
      review: String(reviews[0]!.details!.reviewId),
      event: reviews[0]!.id,
    });
  }
  const finalReviews = events.filter((e) => e.stepId === null && e.eventType === "review_recorded");
  if (project.status === "failed" || project.status === "paused")
    return stop("Governor: inspect the interruption and confirm authority and prior effects before recovery.");
  if (
    (project.status === "completed"
      ? !approved(finalReviews) ||
        !precedes(state!, finalReviews[0]!) ||
        lineage.some((item) => item.review === finalReviews[0]!.details?.reviewId)
      : finalReviews.length > 0) ||
    (project.status === "queued" && steps.some((s) => s.status !== "pending"))
  )
    return stop("Governor: reconcile project state and review decisions.");
  const progress = { signal, lineage, gaps, done: lineage.length, total: steps.length, blocked: false };
  if (project.status === "completed" || project.status === "review") {
    if (
      project.status === "completed" &&
      lineage.some((item) => !precedes(events.find((e) => e.id === item.event)!, state!))
    )
      return stop("Governor: final decision precedes step approval.");
    if (lineage.length !== steps.length) return stop("Governor: incomplete prerequisites for final review.");
    return {
      ...progress,
      reason: "Every recorded result has a matching review. This does not establish factual accuracy.",
      objective:
        project.status === "completed"
          ? "Report the approved outcome. Release requires separate authority."
          : "Compare the completed results with the objective before final review.",
    };
  }
  for (const step of ordered) {
    if (step.status === "completed" || step.status === "review") continue;
    const id = capabilityTargets[step.capability as keyof typeof capabilityTargets];
    const matches = registry?.filter((r) => r.id === id);
    const gap = !matches
      ? "registration unverified"
      : matches.length !== 1
        ? "missing or ambiguous registration"
        : matches[0]!.role !== step.capability
          ? "role mismatch"
          : matches[0]!.status !== "active"
            ? "not active"
            : null;
    if (gap) gaps.push(`${step.stepKey} · ${step.capability}: ${gap}`);
  }
  // The graph is validated above. Rank advisory work by the longest remaining
  // chain of dependent reviews, preserving plan order for ties. Dispatch remains Worker-owned.
  const depth = new Map<string, number>();
  for (const step of [...ordered].reverse()) {
    for (const parent of parents(step)) {
      depth.set(parent, Math.max(depth.get(parent) ?? 0, 1 + (depth.get(step.stepKey) ?? 0)));
    }
  }
  const candidates = ordered.filter((step) => step.status === "pending" && ready(step));
  const focus =
    ordered.find((s) => s.status === "review") ??
    ordered.find((s) => s.status === "running") ??
    candidates.sort((a, b) => (depth.get(b.stepKey) ?? 0) - (depth.get(a.stepKey) ?? 0))[0];
  if (!focus) return stop("No eligible step. Ask the Governor to reconcile progress with the plan.");
  if (gaps.length)
    return stop("Capability gap. The Governor must confirm the required registrations before proceeding.");
  const inputs = parents(focus).map((k) => byKey.get(k)!);
  const objective =
    focus.status === "review"
      ? "Check this result against its inputs before deciding."
      : focus.status === "running"
        ? "Monitor the active assignment for a result. Do not duplicate it."
        : project.status === "queued"
          ? "Check the first assignment and budget before deciding whether to start."
          : "Monitor the next handoff. Check the project events if progress stops.";
  return {
    ...progress,
    objective,
    focus,
    priority: focus.status === "pending" && candidates.length > 1
      ? `Suggested first among ${candidates.length} eligible steps: ${focus.name}. Longest dependent chain: ${depth.get(focus.stepKey) ?? 0} further steps. Dispatch order may differ.`
      : null,
    inputs,
    reason: `${focus.stepKey} is ${focus.status}; ${inputs.length} prerequisite(s) supported. Registration is not live execution authority.`,
  };
}

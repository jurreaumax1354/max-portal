import type { Observation } from "./continuity.js";

function rate(count: number, total: number) {
  return { count, total, value: total ? count / total : null };
}

function measure(rows: Observation[]) {
  const results = rows.filter((r) => r.resultId);
  const failures = rows.filter(
    (r) =>
      !r.resultId &&
      r.assignmentStatus === "failed" &&
      !r.revoked &&
      r.failureCode !== "PROJECT_CANCELLED",
  );
  const reviewed = results.filter((r) => r.review);
  const evidence = results.filter((r) => r.evidenceExpected);
  const assessed = results.filter((r) => r.complete !== null);
  const interrupted = rows.filter((r) => r.interrupted);
  return {
    assignments: rows.length,
    failures: failures.length,
    revoked: rows.filter((r) => r.revoked).length,
    rejected: reviewed.filter((r) => r.review === "rejected").length,
    unreviewed: results.length - reviewed.length,
    missingEvidence: evidence.filter((r) => !r.evidence).length,
    completeness: rate(
      assessed.filter((r) => r.complete).length,
      assessed.length,
    ),
    delivery: rate(results.length, results.length + failures.length),
    approval: rate(
      reviewed.filter((r) => r.review === "approved").length,
      reviewed.length,
    ),
    attribution: rate(
      evidence.filter((r) => r.evidence).length,
      evidence.length,
    ),
    recovery: rate(
      interrupted.filter((r) => r.resultId).length,
      interrupted.length,
    ),
    correctness: null,
    calibration: null,
  };
}

/** Called on a single owner, partition and ICV snapshot. No feedback or lifecycle writes. */
export function evaluate(rows: Observation[], split: string) {
  const groups = new Map<string, Observation[]>();
  for (const row of rows) {
    const group = groups.get(row.task) ?? [];
    group.push(row);
    groups.set(row.task, group);
  }
  return Array.from(groups, ([task, group]) => {
    const previous = measure(group.filter((r) => r.assignedAt < split));
    const current = measure(group.filter((r) => r.assignedAt >= split));
    const changes = (
      [
        "delivery",
        "approval",
        "completeness",
        "attribution",
        "recovery",
      ] as const
    ).map((metric) => {
      const before = previous[metric].value,
        after = current[metric].value;
      const delta = before === null || after === null ? null : after - before;
      return { metric, delta, regression: delta === null ? null : delta < 0 };
    });
    return { task, previous, current, changes };
  });
}

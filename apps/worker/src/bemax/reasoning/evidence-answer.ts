import { selectFindings, type Finding, type Status } from "../evidence/qualification.js";

/** Answer only the proposition proved by the source: what was recorded, not external truth. */
export function evidenceAnswer(query: string, records: Finding[], limit = 12, unavailable = false) {
  const { selected, excluded, conflict, truncated } = selectFindings(query, records, limit);
  const verified = selected.filter((r) => r.evidence.status === "verified");
  let status: Status;
  if (unavailable) status = "unavailable";
  else if (conflict) status = "conflicting";
  else if (truncated || excluded.some((e) => e.status === "unavailable")) status = "unavailable";
  else if (verified.length) status = "verified";
  else status = selected[0]?.evidence.status ?? excluded[0]?.status ?? "insufficient";
  const assertions = status === "verified" ? verified : [];
  const reasons: Record<Status, string> = {
    verified: "The following records are traceable. Their contents have not been independently confirmed.",
    conflicting: "The current records disagree. I cannot establish which is correct.",
    historical: "Only expired or superseded evidence is available.",
    unavailable: "I cannot verify the complete evidence in this scope.",
    candidate: "Only a candidate assessment or hypothesis is available.",
    unverified: "I found a record without sufficient source verification.",
    insufficient: "I found no matching evidence in the selected scope.",
  };
  const citations = assertions.map(
    ({ evidence: e, value }) =>
      `${e.source === "project" ? (e.reportedConfidence ? "Reviewed research (low confidence)" : "Reviewed research") : "Owner statement"} [${e.id}] (${e.recordedAt}): ${JSON.stringify(value)}`,
  );
  return {
    status,
    abstained: !assertions.length,
    response: [reasons[status], ...citations].join("\n"),
    memoriesUsed: assertions.filter((r) => r.node).map((r) => r.evidence.id),
    confidence: 0,
    evidence: selected.map((r) => r.evidence),
    excluded,
    attribution: assertions.map((r) => r.evidence.id),
  };
}

import { registeredDependency, reviewJournal, storedEvidence, readyDependencies } from "../../project-evidence.js";
import { maximumAgeDays } from "../../research-source.js";
import { researchAttribution } from "../../icvs/continuity.js";
import { timestamp, type Finding, type Evidence } from "./qualification.js";

/** Caller has checked Governor role. Recheck ownership and P3 proof at the read. */
export async function projectFindings(
  db: D1Database,
  owner: string,
  project: string,
  now: number,
  query: string,
): Promise<Finding[]> {
  // The approval join below deliberately retains an impossible review date:
  // it must qualify as unavailable, not silently disappear from the window.
  // Ancestors still require a valid, chronological approval.
  const steps = await db
    .prepare(
      `SELECT dep.id,dep.name,dep.step_key,dep.capability,dep.icv_id,dep.assignment_id,dep.workflow_id,
    r.id AS result,r.summary,r.payload,r.created_at,v.id AS review,v.reviewed_at,${reviewJournal} AS journal,
    (SELECT json_extract(pr.payload,'$.discovery.question') FROM orchestration_dependencies d
     JOIN orchestration_steps parent ON parent.id=d.depends_on JOIN orchestration_results pr ON pr.step_id=parent.id
     WHERE d.step_id=dep.id AND parent.step_key='discovery') AS question
    FROM orchestration_steps dep JOIN orchestration_projects p ON p.id=dep.project_id
    JOIN orchestration_results r ON r.step_id=dep.id JOIN orchestration_reviews v ON v.step_id=dep.id AND v.project_id=p.id AND v.actor=p.actor AND v.decision='approved' AND length(trim(v.reason))>0
    WHERE p.id=? AND p.actor=? AND p.status IN ('running','review','completed')
      AND dep.status='completed' AND ${registeredDependency} AND ${storedEvidence}
      AND EXISTS (SELECT 1 FROM orchestration_steps s WHERE s.id=dep.id AND ${readyDependencies})
    ORDER BY dep.step_key LIMIT 9`,
    )
    .bind(project, owner)
    .all<Record<string, string> & { journal: number }>();
  if (steps.results.length > 8) throw new Error("Project evidence exceeds the plan limit");
  return steps.results.map((row) => {
    const research = row.capability === "research";
    const source = research ? researchAttribution(row.payload!) : null;
    const evidence: Evidence = {
      id: row.result!,
      projectId: project,
      source: "project",
      kind: research ? "observation" : "inference",
      status: research && source ? "verified" : "candidate",
      recordedAt: row.created_at!,
      reviewId: row.review,
      assignmentId: row.assignment_id,
      workflowId: row.workflow_id,
      stepId: row.id,
      icvId: row.icv_id,
      reason:
        research && source
          ? "Owner-approved research record with linked sources; factual accuracy not established"
          : "Owner-approved draft; not an established finding",
    };
    let value = row.summary!;
    if (source) {
      evidence.sources = source.sources;
      if (source.reportedConfidence === "low") {
        evidence.reportedConfidence = source.reportedConfidence;
        evidence.reason += "; source reports low confidence";
      }
      const data = JSON.parse(row.payload!);
      value = data.findings.map((f: { text: string; citation: string }) => `[${f.citation}] ${f.text}`).join("\n");
      const citations = data.citations as { accessedAt: string; publishedAt: string }[];
      const observed = Math.max(...citations.map((c) => timestamp(c.accessedAt)));
      if (
        citations.every((c) => timestamp(c.publishedAt) <= timestamp(c.accessedAt)) &&
        observed <= timestamp(row.created_at!)
      ) {
        evidence.observedAt = new Date(observed).toISOString();
        const age = Math.min(
          maximumAgeDays(row.question || row.name!) ?? Infinity,
          maximumAgeDays(query) ?? Infinity,
        );
        if (Number.isFinite(age)) {
          const expires = Math.min(...citations.map((c) => timestamp(c.publishedAt))) + age * 86400000;
          evidence.expiresAt = new Date(expires).toISOString();
          if (expires <= now) {
            evidence.status = "historical";
            evidence.reason = "Research source age exceeds the existing topic policy";
          }
        }
      } else {
        evidence.status = "unavailable";
        evidence.reason = "Invalid citation chronology";
      }
    }
    if (!(timestamp(row.created_at!) <= timestamp(row.reviewed_at!) && timestamp(row.reviewed_at!) <= now)) {
      evidence.status = "unavailable";
      evidence.reason = "Invalid result or review chronology";
    } else if (!row.journal) {
      evidence.status = "unavailable";
      evidence.reason = "Review does not match the project journal";
    }
    return { evidence, subject: row.step_key!, text: `${row.step_key} ${row.name} ${value}`, value };
  });
}

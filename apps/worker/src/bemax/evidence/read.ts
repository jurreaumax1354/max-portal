import type { StaffIdentity } from "../../access.js";
import type { Env } from "../../types.js";
import { MaxSimTool } from "../tools/max-sim.js";
import { D1MemoryRepository } from "../retrieval/d1-repository.js";
import { evidenceAnswer } from "../reasoning/evidence-answer.js";
import { projectFindings } from "./project.js";
import { timestamp } from "./qualification.js";
import type { MaxSimRun } from "../../max-sim.js";

export async function readEvidence(
  env: Env,
  identity: StaffIdentity,
  query: string,
  project: string | null,
  game: string | null,
) {
  const now = Date.now();
  try {
    if (game) {
      const { run, rootNode } = (await new MaxSimTool(env).execute({ gameId: game })) as {
        run: MaxSimRun | null;
        rootNode: unknown;
      };
      if (!run) return evidenceAnswer(query, []);
      if (!rootNode || run.gameId !== game || !(timestamp(run.createdAt) <= now))
        return evidenceAnswer(query, [], 12, true);
      return evidenceAnswer(query, [
        {
          subject: game,
          text: query,
          value: "",
          evidence: {
            id: run.id,
            source: "max-sim",
            kind: "hypothesis",
            status: "candidate",
            recordedAt: run.createdAt,
            reason: "Scenario only; producer verification and freshness policy unavailable",
          },
        },
      ]);
    }
    if (
      project &&
      (identity.role !== "Governor" ||
        !(await env.DB.prepare("SELECT 1 FROM orchestration_projects WHERE id=? AND actor=?")
          .bind(project, identity.id)
          .first()))
    ) {
      return evidenceAnswer(query, [], 12, true);
    }
    const memories = await new D1MemoryRepository(env.DB).evidence(identity.id, project, now);
    const results = project ? await projectFindings(env.DB, identity.id, project, now, query) : [];
    return evidenceAnswer(query, [...results, ...memories]);
  } catch {
    // No partial answer or provider fallback on an inaccessible or corrupt source.
    return evidenceAnswer(query, [], 12, true);
  }
}

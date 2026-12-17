import {
  assignment,
  transition,
  view,
  type Task,
} from "../../../icvs/mmos/command";
import { auditAccess } from "./access";
import { evidenceGovernor } from "./financial-evidence";
import type { Env } from "./types";

export const commandPath = "/api/marketplace/local-command";
const stream = "MMOS_SYNTHETIC_V1";

// Local lab only. One append-only audit receipt per transition. Unique revision keys
// prevent concurrent writers silently replacing the same state.
export async function missionControl(request: Request, env: Env) {
  const user = await evidenceGovernor(env, request);
  const role = user && assignment(user.id);
  const respond = async (data: unknown, status = 200) => {
    if (status !== 201) await auditAccess(env, request, user, status);
    return Response.json(data, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  };
  if (!user || !role)
    return respond({ error: "Assigned lab session required" }, 403);
  if (!["GET", "POST"].includes(request.method))
    return respond({ error: "Invalid method" }, 405);
  const { results } = await env.DB.prepare(
    "SELECT resource FROM access_audit WHERE action=? ORDER BY rowid",
  )
    .bind(stream)
    .all<{ resource: string }>();
  const records = new Map<string, Task>();
  for (const row of results) {
    const task: Task = JSON.parse(row.resource);
    if (!role.startsWith("D") || role === task.dept) records.set(task.id, task);
  }
  if (request.method === "GET")
    return respond({
      role,
      tasks: [...records.values()].map((t) => view(t, user.id)),
    });
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return respond({ error: "JSON required" }, 415);
  const input = await request.json<Record<string, unknown>>().catch(() => null);
  if (!input || typeof input !== "object")
    return respond({ error: "Invalid command" }, 400);
  const prior =
    typeof input.id === "string" ? records.get(input.id) : undefined;
  if (input.action !== "Create" && !prior)
    return respond({ error: "Duty unavailable" }, 404);
  if (prior && input.revision !== prior.history.length)
    return respond({ error: "Refresh before continuing" }, 409);
  let next: Task;
  try {
    next = transition(prior, user.id, input);
  } catch {
    return respond(
      { error: "Command denied. Check scope, evidence and required fields." },
      403,
    );
  }
  try {
    await env.DB.prepare(
      "INSERT INTO access_audit(id,actor,action,resource,status) VALUES (?,?,?,?,?)",
    )
      .bind(
        "lab:" + next.id + ":" + next.history.length,
        user.id,
        stream,
        JSON.stringify(next),
        201,
      )
      .run();
  } catch {
    return respond(
      { error: "Receipt not confirmed; refresh before retrying" },
      409,
    );
  }
  return respond(view(next, user.id), 201);
}

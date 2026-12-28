import { paperEconomics } from "../../../../portal-os/sports-economics";
import { z } from "zod";
import {
  initialPaper,
  applyPaper,
  paperCommand,
} from "../../../../icvs/sports-paper";
import { sportsLab } from "../../../../portal-os/sports-lab";
import { boundedJson } from "../bemax/web/search";

const envelope = z.strictObject({
  revision: z.int().min(0).max(128),
  requestId: z.uuid(),
  command: paperCommand,
});
const policy = "SYNTHETIC-PAPER-V1";
type Entry = {
  revision: number;
  request_id: string;
  at: number;
  policy: string;
  command: string;
};
function reply(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function paperApi(
  request: Request,
  db: D1Database,
  actor: { id: string; role: string },
) {
  if (actor.role !== "Governor")
    return reply({ error: "Governor required" }, 403);
  const run = new URL(request.url).searchParams.get("run") ?? "default";
  if (!/^[a-zA-Z0-9_-]{1,40}$/.test(run))
    return reply({ error: "Invalid run" }, 400);
  if (!["GET", "POST"].includes(request.method))
    return reply({ error: "Method not allowed" }, 405);
  const input =
    request.method === "POST"
      ? envelope.safeParse(
          await boundedJson(new Response(request.body), 4096).catch(() => null),
        )
      : null;
  if (input && !input.success)
    return reply({ error: "Invalid paper instruction" }, 400);
  try {
    const { results } = await db
      .prepare(
        "SELECT revision, request_id, at, policy, command FROM sports_paper_events WHERE governor=? AND run=? ORDER BY revision LIMIT 129",
      )
      .bind(actor.id, run)
      .all<Entry>();
    let state = initialPaper();
    for (const [index, row] of results.entries()) {
      if (row.policy !== policy || row.revision !== index + 1)
        throw Error("History unavailable");
      state = applyPaper(state, JSON.parse(row.command), row.at);
    }
    const conflict = () =>
      reply(
        {
          error: "Run changed or request ID reused. Reload before continuing.",
        },
        409,
      );
    if (input) {
      const { requestId, command, revision } = input.data;
      const encoded = JSON.stringify(command);
      const previous = results.find((row) => row.request_id === requestId);
      if (previous) {
        if (previous.command !== encoded || previous.revision !== revision + 1)
          return conflict();
      } else {
        if (revision !== results.length) return conflict();
        if (revision >= 128)
          return reply({ error: "Run complete. Start a new rehearsal." }, 409);
        const at = Math.max(Date.now(), results.at(-1)?.at ?? 0);
        try {
          state = applyPaper(state, command, at);
        } catch (error) {
          return reply(
            {
              error:
                error instanceof Error ? error.message : "Instruction rejected",
            },
            422,
          );
        }
        if (!state.reconciled) throw Error("Unbalanced paper journal");
        const write = await db
          .prepare(
            "INSERT INTO sports_paper_events(governor,run,revision,request_id,at,policy,command) VALUES(?,?,?,?,?,?,?)",
          )
          .bind(actor.id, run, revision + 1, requestId, at, policy, encoded)
          .run();
        if (write.meta.changes !== 1) return conflict();
        results.push({
          revision: revision + 1,
          request_id: requestId,
          at,
          policy,
          command: encoded,
        });
      }
    }
    return reply({
      state,
      lab: sportsLab(),
      economics: paperEconomics(state),
      revision: results.length,
      policy,
      run,
      events: results.map(({ revision, at, command }) => ({
        revision,
        at,
        command: JSON.parse(command),
      })),
    });
  } catch {
    return reply(
      {
        error:
          "Paper evidence unavailable. Check migration and policy version before retrying.",
      },
      503,
    );
  }
}

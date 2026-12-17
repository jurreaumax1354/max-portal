import { sha256 } from "./access";

export const stream = "MMOS_FIN_ASSURANCE_V1";
export async function storeAssurance(
  db: D1Database,
  id: string,
  actor: string,
  event: object,
  status = 200,
  head?: { seq: number; digest: string },
) {
  const payload = JSON.stringify(event);
  const digest = await sha256(JSON.stringify([id, actor, status, payload]));
  const statement = head
    ? db
        .prepare(
          "INSERT INTO access_audit(id,actor,action,resource,status) SELECT ?,?,?,?,? WHERE (SELECT seq FROM mmos_evidence ORDER BY seq DESC LIMIT 1)=? AND (SELECT digest FROM mmos_evidence ORDER BY seq DESC LIMIT 1)=?",
        )
        .bind(
          id,
          actor,
          stream,
          JSON.stringify({ payload, digest }),
          status,
          head.seq,
          head.digest,
        )
    : db
        .prepare(
          "INSERT INTO access_audit(id,actor,action,resource,status) VALUES (?,?,?,?,?)",
        )
        .bind(id, actor, stream, JSON.stringify({ payload, digest }), status);
  const result = await statement.run();
  if (!result.success || result.meta.changes !== 1)
    throw Error("Assurance receipt not recorded");
  return { id, digest };
}
export async function readAssurance(db: D1Database) {
  const { results } = await db
    .prepare(
      "SELECT id,actor,resource,status FROM access_audit WHERE action=? ORDER BY rowid",
    )
    .bind(stream)
    .all<{ id: string; actor: string; resource: string; status: number }>();
  return Promise.all(
    results.map(async (row) => {
      const { payload, digest } = JSON.parse(row.resource);
      if (
        digest !==
        (await sha256(JSON.stringify([row.id, row.actor, row.status, payload])))
      )
        throw Error("Assurance receipt mismatch");
      return {
        id: row.id,
        actor: row.actor,
        status: row.status,
        event: JSON.parse(payload) as Record<string, unknown>,
        digest,
      };
    }),
  );
}

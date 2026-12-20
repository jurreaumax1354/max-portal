import {
  receiptActor,
  receiptStream,
  issueStream,
  type Receipt,
} from "../../../icvs/mmos/financial-receipts";

// No order foreign key is available before linkage. Keep signed-event fingerprints
// in the existing append-only audit stream, outside the financial journal.
export async function retain(db: D1Database, receipt: Receipt) {
  const id = "receipt:" + receipt.eventId + ":" + receipt.digest;
  const bytes = new TextEncoder().encode(JSON.stringify(receipt));
  const seal = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  const inserted = await db
    .prepare(
      "INSERT INTO access_audit(id,actor,action,resource,status) VALUES(?,?,?,?,202) ON CONFLICT(id) DO NOTHING RETURNING id",
    )
    .bind(id, receiptActor, receiptStream, JSON.stringify({ ...receipt, seal }))
    .first();
  if (!inserted) {
    await db
      .prepare(
        "INSERT INTO access_audit(id,actor,action,resource,status) VALUES(?,?,?,?,200) ON CONFLICT(id) DO NOTHING",
      )
      .bind(id + ":replay", receiptActor, "commerce.test.replay", id)
      .run();
  }
  const rows = await db
    .prepare(
      "SELECT id,resource FROM access_audit WHERE action=? AND actor=? AND id GLOB ? LIMIT 2",
    )
    .bind(receiptStream, receiptActor, "receipt:" + receipt.eventId + ":*")
    .all<{ id: string; resource: string }>();
  return {
    id,
    resource: rows.results[0]?.resource,
    conflict:
      rows.results.length !== 1 ||
      rows.results[0].id !== id ||
      ![JSON.stringify(receipt), JSON.stringify({ ...receipt, seal })].includes(
        rows.results[0].resource,
      ),
    async issue(reason: string) {
      await db
        .prepare(
          "INSERT INTO access_audit(id,actor,action,resource,status) VALUES(?,?,?,?,409) ON CONFLICT(id) DO NOTHING",
        )
        .bind(id + ":" + reason, receiptActor, issueStream + ":" + reason, id)
        .run();
    },
  };
}

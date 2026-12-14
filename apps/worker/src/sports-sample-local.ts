import {
  reconcile,
  type Sample,
} from "../../../services/sports-data/qualification/evidence.js";
import { fingerprint } from "../../../services/sports-data/nfl-comparison.js";
// Append only. Conditional insert keeps a competing revision from changing the parent.
export async function sampleArchive(db: D1Database) {
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS sample19 (stream TEXT, revision INTEGER, canonical TEXT, received TEXT, published TEXT, digest TEXT, body TEXT, PRIMARY KEY(stream,revision))",
    )
    .run();
  return {
    async add(row: Sample) {
      const frozen = structuredClone(row),
        {
          archive: [item],
        } = await reconcile([frozen], frozen.received);
      const { key, ref } = item;
      const result = await db
        .prepare(
          `INSERT OR IGNORE INTO sample19 SELECT ?,?,?,?,?,?,? WHERE ?=1 OR EXISTS (SELECT 1 FROM sample19 WHERE stream=? AND revision=? AND canonical=? AND received<=? AND published<=?)`,
        )
        .bind(
          key,
          frozen.revision,
          frozen.canonical,
          frozen.received,
          frozen.published,
          ref,
          JSON.stringify(frozen),
          frozen.revision,
          key,
          frozen.revision - 1,
          frozen.canonical,
          frozen.received,
          frozen.published,
        )
        .run();
      if (
        !result.meta.changes &&
        (await db
          .prepare("SELECT digest FROM sample19 WHERE stream=? AND revision=?")
          .bind(key, frozen.revision)
          .first("digest")) !== ref
      )
        throw Error("Missing parent or conflicting revision");
      return ref;
    },
    async read(at: string) {
      const rows = await db
        .prepare(
          "SELECT digest,body FROM sample19 WHERE received<=? ORDER BY stream,revision",
        )
        .bind(at)
        .all<{ digest: string; body: string }>();
      return reconcile(
        await Promise.all(
          rows.results.map(async (x) => {
            const row = JSON.parse(x.body);
            if ((await fingerprint(row)) !== x.digest)
              throw Error("Archive mismatch");
            return row;
          }),
        ),
        at,
      );
    },
  };
}

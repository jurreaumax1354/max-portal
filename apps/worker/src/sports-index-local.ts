import { normalize } from "../../../services/sports-data/qualification/custody.js";
import { fingerprint } from "../../../services/sports-data/nfl-comparison.js";
type FrameSet = Awaited<ReturnType<typeof normalize>>;
export async function frameStore(db: D1Database) {
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS timeline20 (game TEXT,source TEXT,revision INTEGER,digest TEXT,body TEXT,seal TEXT,PRIMARY KEY(game,source,revision))",
    )
    .run();
  return {
    async append(...args: Parameters<typeof normalize>) {
      const x = await normalize(...args);
      const result = await db
        .prepare(
          "INSERT INTO timeline20 SELECT ?,?,?,?,?,? WHERE ?=1 OR EXISTS(SELECT 1 FROM timeline20 WHERE game=? AND source=? AND revision=? AND digest=?)",
        )
        .bind(
          x.game,
          x.source,
          x.revision,
          x.digest,
          JSON.stringify(x),
          await fingerprint(x),
          x.revision,
          x.game,
          x.source,
          x.revision - 1,
          args[1].prior,
        )
        .run();
      if (!result.meta.changes) throw Error("Missing prior index");
      return x;
    },
    async recover(...args: Parameters<typeof normalize>) {
      const x = await normalize(...args),
        row = await db
          .prepare(
            "SELECT body,seal FROM timeline20 WHERE game=? AND source=? AND revision=?",
          )
          .bind(x.game, x.source, x.revision)
          .first<{ body: string; seal: string }>();
      if (
        !row ||
        row.seal !== (await fingerprint(x)) ||
        (await fingerprint(JSON.parse(row.body))) !== row.seal
      )
        throw Error("Missing or stale timeline");
      return JSON.parse(row.body) as FrameSet;
    },
  };
}

import { comparisonFixtures } from "./sports-comparison.fixture";
import { analyzeGeometry } from "../src/sports-geometry";
import { readSicm } from "../src/sports-sicm";
import type { Snapshot } from "../../../services/sports-data/nfl-timeline";
export async function timelineFixtures(db: D1Database) {
  const entries = await comparisonFixtures(db);
  const snapshots: Snapshot[] = [];
  for (const entry of entries) {
    const d = entry.dossier;
    const { report } = await analyzeGeometry(db, d.geometry.snapshotId);
    const receipts = await Promise.all(
      d.teams.map(async (t) => (await readSicm(db, t.id)).createdAt),
    );
    const catalogs = await Promise.all(
      entry.priorGames.map(async (p) => {
        const body = await db
          .prepare(
            "SELECT body FROM sports_event_log WHERE game=? AND id=? AND method='catalog'",
          )
          .bind(p.game, p.receipt)
          .first<string>("body");
        if (!body) throw Error("Missing prior receipt");
        return JSON.parse(body);
      }),
    );
    snapshots.push({ entry, report, receipts, catalogs });
  }
  return snapshots;
}

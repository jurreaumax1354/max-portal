import { sha256 } from "./access.js";
import { buildDossier } from "./sports-dossier.js";
import { analyzeGeometry } from "./sports-geometry.js";
import { deletionSensitivity } from "../../../services/sports-data/nfl-history.js";
import type { Entry } from "../../../services/sports-data/nfl-comparison.js";

/** Synthetic-only comparison input. Re-read the same immutable ID, never the latest catalog. */
export async function comparisonEntry(
  db: D1Database,
  id: string,
  config: Parameters<typeof buildDossier>[2],
): Promise<Entry> {
  const dossier = await buildDossier(db, id, config);
  const { report, digest } = await analyzeGeometry(db, id);
  if (digest !== dossier.geometry.geometryId) throw Error("Geometry changed");
  const [home, away] = report.sides;
  // A bounded missingness probe: omit the first recorded positive from each
  // profile with events. Never remove a known negative or fill an unknown.
  const mask = [
    home.defense,
    home.protection,
    away.defense,
    away.protection,
  ].flatMap((p) => p.rates.pressure.events.slice(0, 1));
  const sensitivity =
    mask.length &&
    dossier.comparisons.find((c) => c.metric === "pressure")?.matched
      ? deletionSensitivity(
          report.samples,
          home.team,
          away.team,
          "pressure",
          mask,
        )
      : null;
  const priorGames = [];
  for (const packet of report.sources) {
    const raw = await db
      .prepare(
        "SELECT body FROM sports_event_log WHERE game=? AND id=? AND method='catalog'",
      )
      .bind(packet.priorGame, packet.eventReceipt)
      .first<string>("body");
    if (!raw || (await sha256(raw)) !== packet.eventReceipt)
      throw Error("Damaged prior game");
    const { homeTeamId, awayTeamId, neutral, gameDate } =
      JSON.parse(raw).source;
    priorGames.push({
      game: packet.priorGame,
      homeTeamId,
      awayTeamId,
      neutral,
      gameDate,
      receipt: packet.eventReceipt,
      observation: packet.id,
    });
  }
  return { dossier, sensitivity, priorGames };
}

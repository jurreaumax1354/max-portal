import { readMatchup } from "./sports-matchup.js";
import { buildDossier } from "./sports-dossier.js";
import { canonical } from "./sports-pregame.js";
import { sha256 } from "./access.js";
import {
  basketballPanel,
  type ResearchGame,
  type Exposure,
} from "../../../services/sports-data/investigation.js";
import { measureJson } from "./sports-bytes.js";
export async function investigation(
  db: D1Database,
  id: string,
): Promise<ResearchGame> {
  const s = await readMatchup(db, id);
  const { homeTeamId, awayTeamId, leagueId, season } = s.schedule;
  if (!["league_nfl", "league_nba"].includes(leagueId))
    throw Error("Unsupported competition");
  const teams = [homeTeamId, awayTeamId],
    league = leagueId === "league_nfl" ? "NFL" : "NBA";
  const synthetic =
    s.schedule.reference.startsWith("fixture://") &&
    s.included.every((x) => x.source.reference.startsWith("fixture://"));
  const facts = s.included.map(({ id, source, fingerprint }) => ({
    id,
    ...source,
    fingerprint,
  }));
  const qualified =
    synthetic &&
    !s.missing.length &&
    !s.excluded.some((x) => x.reason === "conflicting");
  const nfl =
    qualified && league === "NFL"
      ? await buildDossier(db, id, {
          version: "nfl-panel-v1",
          seed: 123,
          trials: 1000,
        })
      : null;
  const panels = !qualified
    ? []
    : nfl
      ? nfl.teams.map((p) => ({
          team: p.team,
          version: p.version,
          ci: p.ci,
          results: Object.values(p.results),
        }))
      : teams.map((team, i) => basketballPanel(facts, team, teams[1 - i]));
  const exposures: Exposure[] = [];
  const identities = new Set<string>();
  for (const f of facts) {
    if (
      !qualified ||
      f.category !== "stat" ||
      f.field !== "opportunities" ||
      f.quality !== "confirmed" ||
      !Array.isArray(f.value)
    )
      continue;
    for (const row of f.value) {
      const key = canonical([
        f.team,
        row.game,
        row.unit,
        row.role,
        row.context,
      ]);
      if (
        identities.has(key) ||
        !teams.includes(f.team) ||
        !row.player ||
        !facts.some(
          (a) =>
            a.team === f.team &&
            a.player === row.player &&
            a.category === "roster" &&
            a.quality === "confirmed" &&
            a.value === true,
        ) ||
        !["attack", "defense"].includes(row.role) ||
        ![row.game, row.unit, row.context, row.opponent].every(
          (x) => typeof x === "string" && x.trim(),
        ) ||
        row.game === s.game ||
        teams.includes(row.opponent) ||
        !Number.isSafeInteger(row.n) ||
        row.n <= 0 ||
        !Number.isSafeInteger(row.events) ||
        row.events < 0 ||
        row.events > row.n ||
        !Number.isFinite(Date.parse(row.date)) ||
        new Date(row.date).toISOString() !== row.date ||
        row.date >= f.published!
      )
        throw Error("Invalid historical exposure");
      identities.add(key);
      exposures.push({ ...row, team: f.team, id: f.id });
    }
  }
  const body = {
    id,
    game: s.game,
    season,
    teams,
    league,
    synthetic,
    cutoff: s.cutoff,
    policy: s.policy,
    facts,
    excluded: s.excluded,
    panels,
    exposures,
    ...(nfl && {
      dossierId: nfl.dossierId,
      matchingPolicy: nfl.matchingPolicy,
    }),
    geometry: nfl?.comparisons ?? [],
    version: nfl ? "investigation-v2" : "investigation-v1",
  } as const;
  measureJson("dependencies", body);
  return { ...body, digest: await sha256(canonical(body)) };
}

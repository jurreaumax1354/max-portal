import { accuracySource } from "../../../../services/sports-accuracy/projection.js";
import { simulate } from "../../../../services/sports-data/baseline.js";
import type { Env } from "../types";
import { normalizedSpreadSql } from "../../../../services/sports-accuracy/spread.js";
import { receiptFreshness } from "../sports-ingestion.js";

type Game = {
  id: string; leagueId: string; homeTeamId: string; awayTeamId: string;
  gameDate: string; season: number; weekNumber: number | null; status: string;
  homeScore: number | null; awayScore: number | null;
  sourceId: string | null; sourceEventId: string | null; sourceUpdatedAt: string | null; ingestedAt: string | null; lastIngestedAt: string | null;
};
type Team = { id: string; leagueId: string; name: string; city: string; abbreviation: string; conferenceName: string | null; divisionName: string | null };
type Player = { id: string; teamId: string; leagueId: string; fullName: string; position: string; jerseyNumber: number | null; status: string };
type Standing = { id: string; leagueId: string; teamId: string; season: number; wins: number; losses: number; ties: number; winPct: number; divisionRank: number | null; conferenceRank: number | null };
type Injury = { id: string; playerId: string; teamId: string; leagueId: string; status: string; injuryType: string; updatedAt: string };
type Simulation = { id: string; gameId: string; runs: number; seed: number; homeWinProbability: number; awayWinProbability: number; projectedHomeScore: number; projectedAwayScore: number; projectedSpread: number | null; projectedTotal: number; scoreVariance: number | null; confidence: number | null; algorithmVersion: string | null; createdAt: string };
type Prediction = { id: string; gameId: string; modelVersion: string; versionNumber: number; homeWinProbability: number; awayWinProbability: number; projectedSpread: number | null; projectedTotal: number; projectedHomeScore: number; projectedAwayScore: number; confidence: number; simulationId: string | null; createdAt: string };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
const resourceId = (value: string) => value.length > 0 && value.length <= 120 && !/[\u0000-\u001f]/.test(value);
const asInt = (value: string | null, fallback: number, min: number, max: number) => {
  if (value === null) return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : null;
};
const gameColumns = "id,league_id AS leagueId,home_team_id AS homeTeamId,away_team_id AS awayTeamId,game_date AS gameDate,season,week_number AS weekNumber,status,home_score AS homeScore,away_score AS awayScore,source_id AS sourceId,source_event_id AS sourceEventId,source_updated_at AS sourceUpdatedAt,ingested_at AS ingestedAt,last_ingested_at AS lastIngestedAt";
const teamColumns = "id,league_id AS leagueId,name,city,abbreviation,conference_name AS conferenceName,division_name AS divisionName";
const playerColumns = "id,team_id AS teamId,league_id AS leagueId,full_name AS fullName,position,jersey_number AS jerseyNumber,status";
const standingColumns = "id,league_id AS leagueId,team_id AS teamId,season,wins,losses,ties,win_pct AS winPct,division_rank AS divisionRank,conference_rank AS conferenceRank";
const injuryColumns = "id,player_id AS playerId,team_id AS teamId,league_id AS leagueId,status,injury_type AS injuryType,updated_at AS updatedAt";
const simulationColumns = `id,game_id AS gameId,runs,seed,home_win_probability AS homeWinProbability,away_win_probability AS awayWinProbability,projected_home_score AS projectedHomeScore,projected_away_score AS projectedAwayScore,${normalizedSpreadSql()} AS projectedSpread,projected_total AS projectedTotal,score_variance AS scoreVariance,confidence,algorithm_version AS algorithmVersion,created_at AS createdAt`;
const predictionColumns = `id,game_id AS gameId,model_version AS modelVersion,version_number AS versionNumber,home_win_probability AS homeWinProbability,away_win_probability AS awayWinProbability,${normalizedSpreadSql()} AS projectedSpread,projected_total AS projectedTotal,projected_home_score AS projectedHomeScore,projected_away_score AS projectedAwayScore,confidence,simulation_id AS simulationId,created_at AS createdAt`;

/** Sports REST contract. Data access stays in the existing authenticated Worker/D1 boundary. */
export async function sportsApi(request: Request, env: Env, privateSnapshot?: (run: {
  id: string; simulationId: string; versionNumber: number; createdAt: string; seed: number; runs: number;
  modelVersion: string; output: ReturnType<typeof simulate>;
}) => Promise<D1PreparedStatement>): Promise<Response | null> {
  const url = new URL(request.url), path = url.pathname, method = request.method;
  const idPath = path.match(/^\/api\/sports\/(games|teams|simulations|predictions)\/([^/]+)$/);
  if (!path.startsWith("/api/sports/")) return null;
  if (path === "/api/sports/catalog-freshness" && method === "GET") {
    const rows = await env.DB.prepare(`SELECT league_id AS leagueId, COUNT(*) AS games,
      SUM(CASE WHEN source_id IS NULL OR source_event_id IS NULL THEN 1 ELSE 0 END) AS unknownSource,
      SUM(CASE WHEN source_updated_at IS NULL THEN 1 ELSE 0 END) AS unknownSourceUpdate,
      SUM(CASE WHEN last_ingested_at IS NULL THEN 1 ELSE 0 END) AS unknownReceipt,
      MIN(source_updated_at) AS oldestSourceUpdate, MAX(source_updated_at) AS newestSourceUpdate,
      MIN(last_ingested_at) AS oldestReceipt, MAX(last_ingested_at) AS newestReceipt
      FROM sports_games WHERE league_id IN ('league_nfl','league_nba') GROUP BY league_id ORDER BY league_id`).all();
    return json({ leagues: rows.results });
  }
  if (path === "/api/sports/games" && method === "GET") {
    const rows = await env.DB.prepare(`SELECT ${gameColumns} FROM sports_games ORDER BY game_date DESC,id LIMIT 250`).all<Game>();
    return json({ games: rows.results });
  }
  if (path === "/api/sports/teams" && method === "GET") {
    const rows = await env.DB.prepare(`SELECT ${teamColumns} FROM sports_teams ORDER BY city,name`).all<Team>();
    return json({ teams: rows.results });
  }
  if (path === "/api/sports/players" && method === "GET") {
    const teamId = url.searchParams.get("teamId"), leagueId = url.searchParams.get("leagueId");
    if ((teamId && !resourceId(teamId)) || (leagueId && !resourceId(leagueId))) return json({ error: "Invalid filter" }, 400);
    const query = `SELECT ${playerColumns} FROM sports_players WHERE (? IS NULL OR team_id=?) AND (? IS NULL OR league_id=?) ORDER BY full_name LIMIT 500`;
    return json({ players: (await env.DB.prepare(query).bind(teamId, teamId, leagueId, leagueId).all<Player>()).results });
  }
  if (path === "/api/sports/standings" && method === "GET") {
    const leagueId = url.searchParams.get("leagueId"), season = asInt(url.searchParams.get("season"), new Date().getUTCFullYear(), 1900, 2200);
    if (leagueId && !resourceId(leagueId)) return json({ error: "Invalid leagueId" }, 400);
    if (season === null) return json({ error: "Invalid season" }, 400);
    return json({ standings: (await env.DB.prepare(`SELECT ${standingColumns} FROM sports_standings WHERE (? IS NULL OR league_id=?) AND season=? ORDER BY conference_rank,division_rank,team_id`).bind(leagueId, leagueId, season).all<Standing>()).results });
  }
  if (path === "/api/sports/injuries" && method === "GET") {
    const teamId = url.searchParams.get("teamId"), leagueId = url.searchParams.get("leagueId");
    if ((teamId && !resourceId(teamId)) || (leagueId && !resourceId(leagueId))) return json({ error: "Invalid filter" }, 400);
    return json({ injuries: (await env.DB.prepare(`SELECT ${injuryColumns} FROM sports_injuries WHERE (? IS NULL OR team_id=?) AND (? IS NULL OR league_id=?) ORDER BY updated_at DESC LIMIT 500`).bind(teamId, teamId, leagueId, leagueId).all<Injury>()).results });
  }
  if (idPath && method === "GET") {
    let id: string; try { id = decodeURIComponent(idPath[2]); } catch { return json({ error: "Invalid ID" }, 400); }
    if (!resourceId(id)) return json({ error: "Invalid ID" }, 400);
    const kind = idPath[1];
    if (kind === "games") { const row = await env.DB.prepare(`SELECT ${gameColumns} FROM sports_games WHERE id=?`).bind(id).first<Game>(); return row ? json(row) : json({ error: "Game not found" }, 404); }
    if (kind === "teams") { const row = await env.DB.prepare(`SELECT ${teamColumns} FROM sports_teams WHERE id=?`).bind(id).first<Team>(); return row ? json(row) : json({ error: "Team not found" }, 404); }
    if (kind === "simulations") { const row = await env.DB.prepare(`SELECT ${simulationColumns} FROM sports_simulations WHERE id=?`).bind(id).first<Simulation>(); return row ? json(row) : json({ error: "Simulation not found" }, 404); }
    const row = await env.DB.prepare(`SELECT ${predictionColumns} FROM sports_predictions WHERE id=? AND active=1`).bind(id).first<Prediction>(); return row ? json(row) : json({ error: "Prediction not found" }, 404);
  }
  if (path === "/api/sports/history" && method === "GET") {
    const gameId = url.searchParams.get("gameId");
    if (!gameId || !resourceId(gameId)) return json({ error: "A valid gameId is required" }, 400);
    const versions = await env.DB.prepare(`SELECT ${predictionColumns} FROM sports_predictions WHERE game_id=? ORDER BY created_at DESC,version_number DESC LIMIT 250`).bind(gameId).all<Prediction>();
    return json({ predictions: versions.results });
  }
  if (path === "/api/sports/simulations" && method === "GET") return json({ simulations: (await env.DB.prepare(`SELECT ${simulationColumns} FROM sports_simulations ORDER BY created_at DESC LIMIT 100`).all<Simulation>()).results });
  if (path === "/api/sports/predictions" && method === "GET") return json({ predictions: (await env.DB.prepare(`SELECT ${predictionColumns} FROM sports_predictions WHERE active=1 ORDER BY created_at DESC LIMIT 250`).all<Prediction>()).results });
  if (path === "/api/sports/simulate" && method === "POST") {
    let body: Record<string, unknown>; try { const value: unknown = await request.json(); if (!value || typeof value !== "object" || Array.isArray(value)) throw Error(); body = value as Record<string, unknown>; } catch { return json({ error: "Expected a JSON object" }, 400); }
    if (typeof body.gameId !== "string" || !resourceId(body.gameId)) return json({ error: "A valid gameId is required" }, 400);
    const runs = body.runs === undefined ? 10000 : body.runs, seed = body.seed === undefined ? Math.floor(Date.now() / 1000) : body.seed;
    if (!Number.isInteger(runs) || (runs as number) < 1 || (runs as number) > 25000 || !Number.isInteger(seed) || (seed as number) < 0 || (seed as number) > 2147483647) return json({ error: "runs must be 1–25000 and seed must be a non-negative 32-bit integer" }, 400);
    const game = await env.DB.prepare(`SELECT ${gameColumns} FROM sports_games WHERE id=?`).bind(body.gameId).first<Game>(); if (!game) return json({ error: "Game not found" }, 404);
    const output = simulate(game, runs as number, seed as number), createdAt = new Date().toISOString(), id = `sim_${crypto.randomUUID()}`;
    await env.DB.prepare(`INSERT INTO sports_simulations(id,game_id,runs,seed,home_win_probability,away_win_probability,projected_home_score,projected_away_score,projected_spread,projected_total,created_at,score_variance,confidence,algorithm_version) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id, game.id, runs, seed, output.homeWinProbability, output.awayWinProbability, output.projectedHomeScore, output.projectedAwayScore, output.projectedSpread, output.projectedTotal, createdAt, output.scoreVariance, output.confidence, output.algorithmVersion).run();
    return json({ simulation: { id, gameId: game.id, runs, seed, ...output, createdAt } }, 201);
  }
  if (path === "/api/sports/predict" && method === "POST") {
    let body: Record<string, unknown>; try { const value: unknown = await request.json(); if (!value || typeof value !== "object" || Array.isArray(value)) throw Error(); body = value as Record<string, unknown>; } catch { return json({ error: "Expected a JSON object" }, 400); }
    if (typeof body.gameId !== "string" || !resourceId(body.gameId)) return json({ error: "A valid gameId is required" }, 400);
    const game = await env.DB.prepare(`SELECT ${gameColumns} FROM sports_games WHERE id=?`).bind(body.gameId).first<Game>(); if (!game) return json({ error: "Game not found" }, 404);
    if (game.status.toLowerCase() !== "scheduled" || !Number.isFinite(Date.parse(game.gameDate)) || Date.parse(game.gameDate) <= Date.now()) return json({ error: "Predictions require a scheduled game before its start" }, 409);
    if (body.modelVersion !== undefined && body.modelVersion !== "max-predict-baseline-v1") return json({ error: "Unknown model version" }, 400);
    const modelVersion = "max-predict-baseline-v1";
    if (body.seed !== undefined && (!Number.isInteger(body.seed) || (body.seed as number) < 0 || (body.seed as number) > 2147483647)) return json({ error: "Invalid seed" }, 400);
    const seed = body.seed === undefined ? Math.floor(Date.now() / 1000) : body.seed as number;
    const prior = await env.DB.prepare("SELECT COALESCE(MAX(version_number),0) AS version FROM sports_predictions WHERE game_id=? AND model_version=?").bind(game.id, modelVersion).first<{ version: number }>();
    const base = simulate(game, 10000, seed), versionNumber = (prior?.version ?? 0) + 1, createdAt = new Date().toISOString(), id = `pred_${crypto.randomUUID()}`, simulationId = `sim_${crypto.randomUUID()}`, confidence = 0.55;
    // D1 batch is transactional: a failed version insert cannot deactivate the old snapshot.
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO sports_simulations(id,game_id,runs,seed,home_win_probability,away_win_probability,projected_home_score,projected_away_score,projected_spread,projected_total,created_at,score_variance,confidence,algorithm_version) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(simulationId, game.id, 10000, seed, base.homeWinProbability, base.awayWinProbability, base.projectedHomeScore, base.projectedAwayScore, base.projectedSpread, base.projectedTotal, createdAt, base.scoreVariance, base.confidence, base.algorithmVersion),
      env.DB.prepare("UPDATE sports_predictions SET active=0 WHERE game_id=? AND model_version=? AND active=1").bind(game.id, modelVersion),
      env.DB.prepare(`INSERT INTO sports_predictions(id,game_id,model_version,version_number,home_win_probability,away_win_probability,projected_spread,projected_total,projected_home_score,projected_away_score,confidence,active,created_at,simulation_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id, game.id, modelVersion, versionNumber, base.homeWinProbability, base.awayWinProbability, base.projectedSpread, base.projectedTotal, base.projectedHomeScore, base.projectedAwayScore, confidence, 1, createdAt, simulationId),
      ...(privateSnapshot ? [await privateSnapshot({ id, simulationId, versionNumber, createdAt, seed, runs: 10000, modelVersion, output: base })] : []),
    ]);
    const prediction = { id, gameId: game.id, modelVersion, versionNumber, homeWinProbability: base.homeWinProbability, awayWinProbability: base.awayWinProbability, projectedSpread: base.projectedSpread, projectedTotal: base.projectedTotal, projectedHomeScore: base.projectedHomeScore, projectedAwayScore: base.projectedAwayScore, confidence, simulationId, createdAt };
    return json({ ...prediction, prediction }, 201);
  }
  if (path === "/api/sports/accuracy" || path.startsWith("/api/sports/accuracy/")) {
    if (method !== "GET") return json({ error: "Method not allowed" }, 405);
    const teamMatch = path.match(/^\/api\/sports\/accuracy\/team\/([^/]+)$/);
    if (path !== "/api/sports/accuracy" && path !== "/api/sports/accuracy/model" && !teamMatch) return json({ error: "Not found" }, 404);
    let teamId: string | null = null;
    try { teamId = teamMatch ? decodeURIComponent(teamMatch[1]) : null; } catch { return json({ error: "Invalid team ID" }, 400); }
    const modelVersion = path === "/api/sports/accuracy/model" ? url.searchParams.get("modelVersion") : null;
    if ((teamId && !resourceId(teamId)) || (modelVersion && !resourceId(modelVersion))) return json({ error: "Invalid filter" }, 400);
    const spread = normalizedSpreadSql("pv");
    const rows = (await env.DB.prepare(`SELECT a.predicted_home_win_prob AS probability, a.actual_home_score AS homeScore, a.actual_away_score AS awayScore, a.win_correct AS winCorrect, CASE WHEN (${spread}) IS NULL THEN NULL WHEN ABS(a.actual_home_score-a.actual_away_score+(${spread}))<=3.5 THEN 1 ELSE 0 END AS spreadAccurate, a.total_accurate AS totalAccurate, a.brier_score AS brier FROM ${await accuracySource(env.DB)} a JOIN sports_prediction_versions pv ON pv.id=a.prediction_version_id WHERE (? IS NULL OR a.home_team_id=? OR a.away_team_id=?) AND (? IS NULL OR a.model_version=?)`).bind(teamId, teamId, teamId, modelVersion, modelVersion).all<{ probability: number; homeScore: number; awayScore: number; winCorrect: number; spreadAccurate: number | null; totalAccurate: number; brier: number }>()).results;
    const n = rows.length, avg = (key: "winCorrect" | "totalAccurate" | "brier") => n ? rows.reduce((sum, row) => sum + row[key], 0) / n : 0;
    const gradedSpreads = rows.flatMap(row => row.spreadAccurate === null ? [] : [row.spreadAccurate]);
    const calibrationCurve = Array.from({ length: 10 }, (_, i) => { const bucket = rows.filter(row => Math.min(9, Math.floor(row.probability * 10)) === i); return { bucketLabel: `${i * 10}–${(i + 1) * 10}%`, sampleCount: bucket.length, meanPredictedProb: bucket.length ? bucket.reduce((sum, row) => sum + row.probability, 0) / bucket.length : 0, observedWinRate: bucket.length ? bucket.reduce((sum, row) => sum + (row.homeScore > row.awayScore ? 1 : row.homeScore === row.awayScore ? 0.5 : 0), 0) / bucket.length : 0 }; }).filter(bucket => bucket.sampleCount);
    const metrics = { sampleSize: n, winAccuracy: avg("winCorrect"), spreadAccuracy: gradedSpreads.length ? gradedSpreads.reduce((sum, value) => sum + value, 0) / gradedSpreads.length : 0, spreadSampleSize: gradedSpreads.length, totalAccuracy: avg("totalAccurate"), confidenceAccuracy: avg("winCorrect"), meanBrierScore: avg("brier"), calibrationCurve };
    if (teamMatch) return json({ teamId, metrics });
    if (path === "/api/sports/accuracy/model") return json({ modelVersion: modelVersion ?? "all", metrics });
    return json(metrics);
    return json({ error: "Not found" }, 404);
  }
  if (path === "/api/sports/operations" && method === "GET") {
    const simulations = await env.DB.prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN julianday(s.created_at) >= julianday('now','-1 day') THEN 1 ELSE 0 END),0) AS recent, COALESCE(ROUND(AVG(s.runs)),0) AS averageRuns FROM sports_simulations s JOIN sports_games g ON g.id=s.game_id WHERE g.league_id IN ('league_nfl','league_nba')`).first();
    const predictions = await env.DB.prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN p.active=1 THEN 1 ELSE 0 END),0) AS active FROM sports_predictions p JOIN sports_games g ON g.id=p.game_id WHERE g.league_id IN ('league_nfl','league_nba')`).first();
    const pending = await env.DB.prepare(`SELECT COUNT(DISTINCT g.id) AS total FROM sports_games g JOIN sports_prediction_versions v ON v.game_id=g.id LEFT JOIN sports_accuracy a ON a.prediction_version_id=v.id WHERE g.league_id IN ('league_nfl','league_nba') AND g.status='final' AND g.home_score IS NOT NULL AND g.away_score IS NOT NULL AND julianday(v.created_at)<julianday(g.game_date) AND a.id IS NULL`).first();
    const accuracy = await env.DB.prepare(`SELECT COUNT(*) AS sampleSize, AVG(a.win_correct) AS winAccuracy, AVG(a.brier_score) AS meanBrierScore FROM ${await accuracySource(env.DB)} a JOIN sports_games g ON g.id=a.game_id WHERE g.league_id IN ('league_nfl','league_nba')`).first();
    const providers = await Promise.all((["NFL", "NBA"] as const).map(async league => {
      const id = `league_${league.toLowerCase()}`;
      const counts = await env.DB.prepare(`SELECT (SELECT COUNT(*) FROM sports_games WHERE league_id=?) AS games, (SELECT COUNT(*) FROM sports_teams WHERE league_id=?) AS teams, (SELECT COUNT(*) FROM sports_injuries WHERE league_id=?) AS injuries`).bind(id,id,id).first();
      const run = await env.DB.prepare("SELECT last_status AS status,last_error AS error,last_attempt_at AS lastAttemptAt,last_success_at AS lastSuccessAt,lease_expires_at AS leaseExpiresAt FROM sports_ingestion_state WHERE league=?").bind(league).first<{ status: string; error: string | null; lastAttemptAt: string; lastSuccessAt: string | null; leaseExpiresAt: string | null }>();
      const status = run?.status === "running" && run.leaseExpiresAt && Date.parse(run.leaseExpiresAt) <= Date.now() ? "interrupted" : run?.status ?? "never run";
      const feedUrl = league === "NFL" ? env.NFL_FEED_URL : env.NBA_FEED_URL;
      const source = league === "NFL" ? env.NFL_FEED_SOURCE_ID : env.NBA_FEED_SOURCE_ID;
      const state = feedUrl && source ? "configured, unverified" : feedUrl || source ? "incomplete configuration" : "unconfigured";
      return { league, state, ...counts,
        ingestion: { status, error: run?.error ?? null, lastAttemptAt: run?.lastAttemptAt ?? null, lastSuccessAt: run?.lastSuccessAt ?? null,
          receiptFreshness: receiptFreshness(run?.lastSuccessAt ?? null, league === "NFL" ? env.SPORTS_NFL_FRESHNESS_SECONDS : env.SPORTS_NBA_FRESHNESS_SECONDS) } };
    }));
    return json({ generatedAt: new Date().toISOString(), simulations, predictions, pendingFinalGames: pending?.total ?? 0, accuracy, providers, icvStatus: "not registered" });
  }
  if (path === "/api/sports/mission-control" && method === "GET") {
    const [games, teams, players, simulations, predictions] = await Promise.all([
      env.DB.prepare("SELECT COUNT(*) AS count FROM sports_games").first<{ count: number }>(), env.DB.prepare("SELECT COUNT(*) AS count FROM sports_teams").first<{ count: number }>(),
      env.DB.prepare("SELECT COUNT(*) AS count FROM sports_players").first<{ count: number }>(), env.DB.prepare("SELECT COUNT(*) AS count FROM sports_simulations").first<{ count: number }>(), env.DB.prepare("SELECT COUNT(*) AS count FROM sports_predictions").first<{ count: number }>(),
    ]);
    return json({ generatedAt: new Date().toISOString(), systemHealth: "healthy", simulations: { status: "healthy", totalSimulations: simulations?.count ?? 0, recentSimulations24h: 0, averageRuns: 0, lastSimulationAt: null }, predictions: { status: "healthy", totalPredictions: predictions?.count ?? 0, totalVersions: predictions?.count ?? 0, pendingUnsettledGames: 0, lastPredictionAt: null }, providers: ["NFL", "NBA", "MLB", "NHL", "SOCCER"].map((leagueCode) => ({ leagueId: `league_${leagueCode.toLowerCase()}`, leagueCode, status: "unconfigured", gamesCount: games?.count ?? 0, teamsCount: teams?.count ?? 0, injuriesCount: 0, lastUpdatedAt: null })), accuracy: { sampleSize: 0, winAccuracy: 0, spreadAccuracy: 0, totalAccuracy: 0, confidenceAccuracy: 0, meanBrierScore: 0, calibrationCurve: [] }, icvActivity: [{ icv: "ICV-SPORTS-DATA", route: "/api/sports/games", status: "healthy" }], catalog: { games: games?.count ?? 0, teams: teams?.count ?? 0, players: players?.count ?? 0 } });
  }
  if (path.startsWith("/api/sports/")) return json({ error: "Sports API route not found" }, 404);
  return null;
}

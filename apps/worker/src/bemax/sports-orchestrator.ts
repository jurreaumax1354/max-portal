import { accuracySource } from "../../../../services/sports-accuracy/projection.js";
import type { Env } from "../types.js";
import type { SportsCommand } from "../../../../services/sports-orchestrator/commands.js";
import { sportsApi } from "../routes/sports.js";
import { normalizedSpreadSql } from "../../../../services/sports-accuracy/spread.js";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
type Game = { id: string; leagueId: string; gameDate: string; status: string; homeTeamId: string; awayTeamId: string; homeName: string; awayName: string; homeCity: string; awayCity: string; homeAbbr: string; awayAbbr: string };
const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, " ").trim();
const matches = (query: string, name: string, city: string, abbreviation: string) => [name, `${city} ${name}`, abbreviation].some(value => normalize(value) === normalize(query));

/** Resolve only a single upcoming catalog game. Never guess if a matchup is ambiguous. */
export async function sportsGameSnapshot(env: Env, command: SportsCommand): Promise<string> {
  const runs = Number(command.input.runs);
  if (command.toolId === "sports.simulate" && (!Number.isInteger(runs) || runs < 1 || runs > 25000)) throw new Error("Simulation runs must be between 1 and 25,000.");
  const rows = (await env.DB.prepare(`SELECT g.id,g.league_id AS leagueId,g.game_date AS gameDate,g.status,g.home_team_id AS homeTeamId,g.away_team_id AS awayTeamId,
    h.name AS homeName,h.city AS homeCity,h.abbreviation AS homeAbbr,a.name AS awayName,a.city AS awayCity,a.abbreviation AS awayAbbr
    FROM sports_games g JOIN sports_teams h ON h.id=g.home_team_id JOIN sports_teams a ON a.id=g.away_team_id
    WHERE g.league_id IN ('league_nfl','league_nba') AND lower(g.status)='scheduled' AND julianday(g.game_date)>julianday('now')`).all<Game>()).results;
  const candidates = rows.filter(g => (matches(command.input.first!, g.homeName, g.homeCity, g.homeAbbr) && matches(command.input.second!, g.awayName, g.awayCity, g.awayAbbr)) || (matches(command.input.second!, g.homeName, g.homeCity, g.homeAbbr) && matches(command.input.first!, g.awayName, g.awayCity, g.awayAbbr)));
  if (!candidates.length) throw new Error("No upcoming NFL or NBA game matches those teams in the catalog.");
  if (candidates.length > 1) throw new Error("Multiple upcoming games match those teams. Use the sports studio to select a game.");
  const g = candidates[0]!;
  return JSON.stringify({ id: g.id, gameDate: g.gameDate, status: g.status, leagueId: g.leagueId, homeTeamId: g.homeTeamId, awayTeamId: g.awayTeamId, home: `${g.homeCity} ${g.homeName}`, away: `${g.awayCity} ${g.awayName}` });
}

/** Dispatch to existing sports data, simulation, prediction and accuracy boundaries. */
export async function invokeSportsCommand(env: Env, command: SportsCommand): Promise<Response> {
  if (command.toolId === "sports.limitations") return json({ limitations: ["Feed licensing, health and freshness are unverified.", "SICM measurement and calibration are not approved.", "The MAX baseline is synthetic and its 55% confidence is uncalibrated.", "Specialist ICV registration and health are unverified."] });
  if (command.toolId === "sports.nflSlate") {
    const games = (await env.DB.prepare(`SELECT g.id,g.game_date AS gameDate,g.status,g.home_score AS homeScore,g.away_score AS awayScore,h.city || ' ' || h.name AS home,a.city || ' ' || a.name AS away FROM sports_games g JOIN sports_teams h ON h.id=g.home_team_id JOIN sports_teams a ON a.id=g.away_team_id WHERE g.league_id='league_nfl' AND g.season=2026 AND g.week_number=14 ORDER BY g.game_date,g.id`).all()).results;
    return json({ season: 2026, week: 14, games, sourceState: "catalog data; freshness and licensing unverified" });
  }
  if (command.toolId === "sports.simulate" || command.toolId === "sports.predict") {
    const game = JSON.parse(await sportsGameSnapshot(env, command)) as { id: string };
    const path = command.toolId === "sports.simulate" ? "simulate" : "predict";
    const body = command.toolId === "sports.simulate" ? { gameId: game.id, runs: Number(command.input.runs) } : { gameId: game.id };
    return (await sportsApi(new Request(`https://portal.internal/api/sports/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }), env))!;
  }
  if (command.toolId === "sports.accuracy") {
    const spread = normalizedSpreadSql("pv");
    const metrics = await env.DB.prepare(`SELECT COUNT(*) AS sampleSize, COALESCE(AVG(a.win_correct),0) AS winAccuracy, COALESCE(AVG(CASE WHEN (${spread}) IS NULL THEN NULL WHEN ABS(a.actual_home_score-a.actual_away_score+(${spread}))<=3.5 THEN 1 ELSE 0 END),0) AS spreadAccuracy, COUNT(${spread}) AS spreadSampleSize, COALESCE(AVG(a.total_accurate),0) AS totalAccuracy, COALESCE(AVG(a.brier_score),0) AS meanBrierScore FROM ${await accuracySource(env.DB)} a JOIN sports_games g ON g.id=a.game_id JOIN sports_prediction_versions pv ON pv.id=a.prediction_version_id WHERE g.league_id IN ('league_nfl','league_nba')`).first();
    return json(metrics);
  }
  if (command.toolId === "sports.games") {
    const games = (await env.DB.prepare(`SELECT g.id,g.league_id AS leagueId,g.game_date AS gameDate,g.status,g.home_score AS homeScore,g.away_score AS awayScore,h.city || ' ' || h.name AS home,a.city || ' ' || a.name AS away FROM sports_games g JOIN sports_teams h ON h.id=g.home_team_id JOIN sports_teams a ON a.id=g.away_team_id WHERE g.league_id IN ('league_nfl','league_nba') AND (lower(g.status) IN ('live','in_progress','in progress') OR (lower(g.status)='scheduled' AND julianday(g.game_date)>=julianday('now'))) ORDER BY g.game_date LIMIT 50`).all()).results;
    return json({ games });
  }
  if (command.toolId === "sports.highest") {
    const predictions = (await env.DB.prepare(`SELECT p.id,p.game_id AS gameId,p.confidence,p.home_win_probability AS homeWinProbability,p.away_win_probability AS awayWinProbability,${normalizedSpreadSql("p")} AS projectedSpread,p.projected_total AS projectedTotal,p.model_version AS modelVersion,g.game_date AS gameDate,h.city || ' ' || h.name AS home,a.city || ' ' || a.name AS away FROM sports_predictions p JOIN sports_games g ON g.id=p.game_id JOIN sports_teams h ON h.id=g.home_team_id JOIN sports_teams a ON a.id=g.away_team_id WHERE p.active=1 AND g.league_id=? AND date(g.game_date)=date('now') ORDER BY p.confidence DESC,p.created_at DESC LIMIT 1`).bind(`league_${command.input.league!.toLowerCase()}`).all()).results;
    return json({ league: command.input.league, dateBasis: "UTC", prediction: predictions[0] ?? null });
  }
  const changes = (await env.DB.prepare(`WITH ranked AS (SELECT p.*,LAG(p.home_win_probability) OVER (PARTITION BY p.game_id,p.model_version ORDER BY p.version_number) AS previous_probability FROM sports_predictions p) SELECT r.game_id AS gameId,r.model_version AS modelVersion,r.home_win_probability AS homeWinProbability,r.previous_probability AS previousProbability,(r.home_win_probability-r.previous_probability) AS change,r.created_at AS createdAt,h.city || ' ' || h.name AS home,a.city || ' ' || a.name AS away FROM ranked r JOIN sports_games g ON g.id=r.game_id JOIN sports_teams h ON h.id=g.home_team_id JOIN sports_teams a ON a.id=g.away_team_id WHERE g.league_id IN ('league_nfl','league_nba') AND date(r.created_at)=date('now') AND r.previous_probability IS NOT NULL ORDER BY abs(r.home_win_probability-r.previous_probability) DESC,r.created_at DESC LIMIT 1`).all()).results;
  return json({ dateBasis: "UTC", measure: "home win probability", change: changes[0] ?? null });
}

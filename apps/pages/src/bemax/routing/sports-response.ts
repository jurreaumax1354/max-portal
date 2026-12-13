import type { SportsCommand } from "../../../../../services/sports-orchestrator/commands";
type Value = Record<string, unknown>;
const object = (value: unknown): Value => value && typeof value === "object" && !Array.isArray(value) ? value as Value : {};
const percentage = (value: unknown) => typeof value === "number" ? `${(value * 100).toFixed(1)}%` : "—";
const number = (value: unknown) => typeof value === "number" ? value.toFixed(1) : "—";
export function sportsResponse(tool: SportsCommand["toolId"], result: unknown): string {
  const data = object(result);
  if (tool === "sports.limitations") return Array.isArray(data.limitations) ? data.limitations.join("\n") : "NFL limitations are unavailable.";
  if (tool === "sports.nflSlate") {
    const games = Array.isArray(data.games) ? data.games.map(object) : [];
    return `2026 NFL Week 14. Catalog freshness and licensing are unverified.\n${games.length ? games.map(game => `${game.away} at ${game.home} · ${game.status} · ${game.gameDate}`).join("\n") : "No Week 14 games are in the catalog."}`;
  }
  if (tool === "sports.games") {
    const games = Array.isArray(data.games) ? data.games.map(object) : [];
    return games.length ? games.map(game => `${game.away} at ${game.home} · ${game.status} · ${game.gameDate}${game.homeScore == null || game.awayScore == null ? "" : ` · ${game.awayScore}–${game.homeScore}`}`).join("\n") : "No current or upcoming NFL or NBA games are in the catalog.";
  }
  if (tool === "sports.accuracy") return data.sampleSize ? `Across ${data.sampleSize} graded prediction snapshots: win accuracy ${percentage(data.winAccuracy)}, spread accuracy ${data.spreadSampleSize ? percentage(data.spreadAccuracy) : "—"} (${typeof data.spreadSampleSize === "number" ? data.spreadSampleSize : 0} graded spreads), total accuracy ${percentage(data.totalAccuracy)}, mean Brier score ${typeof data.meanBrierScore === "number" ? data.meanBrierScore.toFixed(4) : "—"}. Multiple versions of a game count separately.` : "No graded sports predictions yet. Accuracy appears after final scores are settled.";
  if (tool === "sports.highest") {
    if (!data.prediction) return `No ${data.league} prediction is available for today's games (UTC).`;
    const p = object(data.prediction);
    return `${p.away} at ${p.home} · ${p.gameDate} UTC. Home win ${percentage(p.homeWinProbability)}, away win ${percentage(p.awayWinProbability)}, home spread ${number(p.projectedSpread)}, total ${number(p.projectedTotal)}, confidence ${percentage(p.confidence)}. This is a synthetic, uncalibrated baseline.`;
  }
  if (tool === "sports.changes") {
    if (!data.change) return "No prediction versions have a prior snapshot to compare today (UTC).";
    const c = object(data.change);
    return `${c.away} at ${c.home}: home win probability changed from ${percentage(c.previousProbability)} to ${percentage(c.homeWinProbability)} on ${c.createdAt}. This compares stored versions; the baseline is not calibrated.`;
  }
  const value = object(tool === "sports.simulate" ? data.simulation : data.prediction);
  if (tool === "sports.simulate") return `Stored ${value.runs} simulations for ${value.gameId}. Home win ${percentage(value.homeWinProbability)}, away win ${percentage(value.awayWinProbability)}; expected home–away score ${number(value.projectedHomeScore)}–${number(value.projectedAwayScore)}, margin variance ${number(value.scoreVariance)}, confidence ${percentage(value.confidence)}. Synthetic, uncalibrated baseline.`;
  return `Stored prediction for ${value.gameId}: home win ${percentage(value.homeWinProbability)}, away win ${percentage(value.awayWinProbability)}, home spread ${number(value.projectedSpread)}, total ${number(value.projectedTotal)}, confidence ${percentage(value.confidence)}. Simulation ${value.simulationId}; synthetic, uncalibrated baseline.`;
}

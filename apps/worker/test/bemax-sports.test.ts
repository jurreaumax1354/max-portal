import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, describe, expect, it } from "vitest";
import worker from "../src/index";
import type { Env } from "../src/types";
import { parseSportsCommand } from "../../../services/sports-orchestrator/commands";
import { NflDataProvider } from "../../../services/sports-data/providers/nfl";
import { SportsDataWriteRepository } from "../../../services/sports-data/repository";
import { SAMPLE_NFL_SEED_PAYLOAD } from "../../../services/sports-data/seed";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const headers = { Authorization: "Bearer synthetic-test-token", "Content-Type": "application/json" };
async function command(path: string, body: unknown, auth = headers) {
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request(`https://portal.test/api/bemax/commands/${path}`, { method: "POST", headers: auth, body: JSON.stringify(body) }), bindings, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}
beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  await new NflDataProvider(new SportsDataWriteRepository(bindings.DB)).ingest({ ...SAMPLE_NFL_SEED_PAYLOAD, games: [{ externalId: "orchestration", homeTeamExternalId: "kc", awayTeamExternalId: "buf", kickoffIso: "2099-12-13T20:20:00Z", state: "scheduled" }] });
});
describe("BEEMAX sports orchestration", () => {
  it("recognizes bounded sports requests without accepting arbitrary instructions", () => {
    expect(parseSportsCommand("Show NFL slate")).toMatchObject({ toolId: "sports.nflSlate" });
    expect(parseSportsCommand("Show NFL limitations")).toMatchObject({ toolId: "sports.limitations" });
    expect(parseSportsCommand("Show me today's highest-confidence NFL prediction.")).toMatchObject({ toolId: "sports.highest", input: { league: "NFL" } });
    expect(parseSportsCommand("Run 25,000 simulations for Bills vs Chiefs.")).toMatchObject({ toolId: "sports.simulate", input: { first: "Bills", second: "Chiefs", runs: "25000" } });
    expect(parseSportsCommand("Simulate Bills vs Chiefs 10000 times")).toMatchObject({ toolId: "sports.simulate", input: { runs: "10000" } });
    expect(parseSportsCommand("Predict Bills vs Chiefs; delete all games")).toBeNull();
  });
  it("retrieves the dated slate and limitations only for authorized Governors", async () => {
    await bindings.DB.prepare("UPDATE sports_games SET season=2026,week_number=14 WHERE id='nfl_orchestration'").run();
    const denied = await command("preview", { command: "Show NFL slate" }, { ...headers, Authorization: "Bearer synthetic-operator-token" });
    expect(denied.status).toBe(403);
    const response = await command("preview", { command: "Show NFL slate" });
    expect(await response.json()).toMatchObject({ season: 2026, week: 14, games: [{ id: "nfl_orchestration" }] });
    const limits = await command("preview", { command: "Show NFL limitations" });
    expect(await limits.json()).toMatchObject({ limitations: expect.arrayContaining([expect.stringContaining("uncalibrated")]) });
  });
  it("runs authenticated reads and guards writes with confirmation and replay", async () => {
    const denied = await command("preview", { command: "Show me my model accuracy" }, { ...headers, Authorization: "Bearer synthetic-operator-token" });
    expect(denied.status).toBe(403);
    const read = await command("preview", { command: "Show me my model accuracy" });
    expect(read.status).toBe(200); expect(await read.json()).toMatchObject({ sampleSize: 0 });
    const tooMany = await command("preview", { command: "Run 50,000 simulations for Bills vs Chiefs" });
    expect(tooMany.status).toBe(409);
    const missing = await command("preview", { command: "Predict Lakers vs Celtics" });
    expect(missing.status).toBe(409);
    const preview = await command("preview", { command: "Run 10,000 simulations for Bills vs Chiefs" });
    expect(preview.status).toBe(201);
    const proposal = await preview.json() as { proposalId: string; snapshot: string };
    expect(JSON.parse(proposal.snapshot)).toMatchObject({ id: "nfl_orchestration", home: "Kansas City Chiefs", away: "Buffalo Bills" });
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM sports_simulations").first("n")).toBe(0);
    expect((await command("execute", { proposalId: proposal.proposalId, confirmation: false })).status).toBe(400);
    const executed = await command("execute", { proposalId: proposal.proposalId, confirmation: true });
    expect(executed.status).toBe(200);
    expect(await executed.json()).toMatchObject({ result: { status: 201, body: { simulation: { runs: 10000, gameId: "nfl_orchestration" } } }, replayed: false });
    expect(await (await command("execute", { proposalId: proposal.proposalId, confirmation: true })).json()).toMatchObject({ replayed: true });
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM sports_simulations").first("n")).toBe(1);
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM bemax_command_events WHERE proposal_id=? AND event_type='completed'").bind(proposal.proposalId).first("n")).toBe(1);
    const prediction = await command("preview", { command: "Predict Bills vs Chiefs" });
    const pending = await prediction.json() as { proposalId: string };
    const predicted = await command("execute", { proposalId: pending.proposalId, confirmation: true });
    expect(predicted.status).toBe(200);
    expect(await predicted.json()).toMatchObject({ result: { body: { prediction: { gameId: "nfl_orchestration", modelVersion: "max-predict-baseline-v1" } } } });
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM sports_prediction_versions WHERE game_id='nfl_orchestration'").first("n")).toBe(1);
  });
  it("rejects a proposal if the game changes after preview", async () => {
    const preview = await command("preview", { command: "Predict Bills vs Chiefs" });
    const proposal = await preview.json() as { proposalId: string };
    await bindings.DB.prepare("UPDATE sports_games SET game_date='2099-12-14T20:20:00Z' WHERE id='nfl_orchestration'").run();
    const response = await command("execute", { proposalId: proposal.proposalId, confirmation: true });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: "Target changed since preview; request a fresh preview" });
  });
  it("reports today's highest confidence and the largest stored probability change", async () => {
    await bindings.DB.prepare("UPDATE sports_games SET game_date=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='nfl_orchestration'").run();
    await bindings.DB.prepare(`INSERT INTO sports_predictions(id,game_id,model_version,version_number,home_win_probability,away_win_probability,projected_spread,projected_total,projected_home_score,projected_away_score,confidence,active,created_at) VALUES('pred_sports_change','nfl_orchestration','max-predict-baseline-v1',2,0.99,0.01,-3,44,23.5,20.5,0.9,1,strftime('%Y-%m-%dT%H:%M:%fZ','now'))`).run();
    const highest = await command("preview", { command: "Show me today's highest-confidence NFL prediction" });
    expect(await highest.json()).toMatchObject({ dateBasis: "UTC", prediction: { id: "pred_sports_change", confidence: 0.9 } });
    const changed = await command("preview", { command: "What prediction changed most today?" });
    expect(await changed.json()).toMatchObject({ measure: "home win probability", change: { gameId: "nfl_orchestration", homeWinProbability: 0.99 } });
  });
  it("refuses to guess when two upcoming games match", async () => {
    await bindings.DB.prepare("UPDATE sports_games SET game_date='2099-12-14T20:20:00Z' WHERE id='nfl_orchestration'").run();
    await bindings.DB.prepare("INSERT INTO sports_games(id,league_id,home_team_id,away_team_id,game_date,season,status) VALUES('nfl_duplicate','league_nfl','nfl_team_buf','nfl_team_kc','2099-12-21T20:20:00Z',2099,'scheduled')").run();
    const response = await command("preview", { command: "Predict Bills vs Chiefs" });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: "Multiple upcoming games match those teams. Use the sports studio to select a game." });
  });

  it("reports real operations counts and leaves provider health unverified", async () => {
    const ctx = createExecutionContext();
    const response = await worker.fetch(new Request("https://portal.test/api/sports/operations", { headers }), bindings, ctx);
    await waitOnExecutionContext(ctx);
    expect(response.status).toBe(200);
    const snapshot = await response.json() as { simulations: { total: number }; predictions: { total: number }; providers: Array<{ league: string; state: string; games: number }> ; icvStatus: string };
    expect(snapshot.simulations.total).toBe(2);
    expect(snapshot.predictions.total).toBe(2);
    expect(snapshot.providers.find(provider => provider.league === "NFL")).toMatchObject({ state: "unconfigured", games: 2 });
    expect(snapshot.icvStatus).toBe("not registered");
  });

  it("limits BEEMAX accuracy to the NFL and NBA catalog", async () => {
    await bindings.DB.batch([
      bindings.DB.prepare("INSERT INTO sports_teams(id,league_id,name,city,abbreviation) VALUES('mlb_home','league_mlb','Home','Example','MH')"),
      bindings.DB.prepare("INSERT INTO sports_teams(id,league_id,name,city,abbreviation) VALUES('mlb_away','league_mlb','Away','Example','MA')"),
      bindings.DB.prepare("INSERT INTO sports_games(id,league_id,home_team_id,away_team_id,game_date,season,status,home_score,away_score) VALUES('mlb_game','league_mlb','mlb_home','mlb_away','2025-01-01T00:00:00Z',2025,'final',3,1)"),
      bindings.DB.prepare("INSERT INTO sports_predictions(id,game_id,model_version,version_number,home_win_probability,away_win_probability,projected_spread,projected_total,projected_home_score,projected_away_score,confidence,active,created_at) VALUES('mlb_pred','mlb_game','example',1,0.6,0.4,-1,4,2.5,1.5,0.55,1,'2024-12-31T00:00:00Z')"),
      bindings.DB.prepare("INSERT INTO sports_accuracy(id,prediction_id,prediction_version_id,game_id,home_team_id,away_team_id,model_version,predicted_home_win_prob,predicted_spread,predicted_total,confidence,actual_home_score,actual_away_score,win_correct,spread_error,spread_accurate,total_error,total_accurate,brier_score,settled_at) VALUES('mlb_acc','mlb_pred','pred_version_mlb_pred','mlb_game','mlb_home','mlb_away','example',0.6,-1,4,0.55,3,1,1,1,1,0,1,0.16,'2025-01-01T01:00:00Z')")
    ]);
    const result = await command("preview", { command: "Show me my model accuracy" });
    expect(await result.json()).toMatchObject({ sampleSize: 0 });
  });

});

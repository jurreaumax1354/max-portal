import {
  geometry,
  policy,
  validatePlay,
  type Packet,
  type Sample,
} from "../../../services/sports-data/nfl-geometry.js";
import { sha256 } from "./access.js";
import { canonical } from "./sports-pregame.js";
import { readMatchup, matchupInputs } from "./sports-matchup.js";
import { measureJson } from "./sports-bytes.js";
import { sicmViews } from "./sports-sicm.js";

// Source packets are verbatim synthetic JSON in a WP011 stat observation. Never
// join to mutable catalog scores, rosters or a newer version of the play log.
export async function analyzeGeometry(
  db: D1Database,
  snapshotId: string,
  assessmentId?: string,
) {
  const snapshot = await readMatchup(db, snapshotId);
  const {
    homeTeamId: home,
    awayTeamId: away,
    leagueId,
    reference,
  } = snapshot.schedule;
  if (
    leagueId !== "league_nfl" ||
    !reference.startsWith("fixture://") ||
    snapshot.missing.length
  )
    throw Error("Requires two confirmed synthetic NFL identities");
  const assessment = assessmentId ? await sicmViews(db, assessmentId) : null;
  if (assessment && assessment.simulation.snapshotId !== snapshotId)
    throw Error("SICM snapshot mismatch");
  const samples: Sample[] = [],
    sources = [],
    rejected = [];
  const seen = new Set<string>();
  for (const { source: s, id, fingerprint } of snapshot.included) {
    if (s.category !== "stat" || !s.field.startsWith("nfl-plays:")) continue;
    if (s.quality !== "confirmed" && s.quality !== "reported") {
      rejected.push({ id, reason: "unsupported quality" });
      continue;
    }
    const packet = s.value as Packet;
    if (
      packet?.synthetic !== true ||
      !s.reference.startsWith("fixture://") ||
      s.player !== null ||
      !Array.isArray(packet.plays) ||
      !packet.plays.length ||
      typeof packet.gameId !== "string" ||
      s.field !== `nfl-plays:${packet.gameId}` ||
      packet.gameId === snapshot.game ||
      typeof packet.eventReceipt !== "string" ||
      (await sha256(canonical(packet))) !== fingerprint
    )
      throw Error("Invalid play packet or source fingerprint");
    const raw = await db
      .prepare(
        "SELECT body FROM sports_event_log WHERE game=? AND id=? AND method='catalog'",
      )
      .bind(packet.gameId, packet.eventReceipt)
      .first<string>("body");
    if (!raw || (await sha256(raw)) !== packet.eventReceipt)
      throw Error("Missing or damaged historical game receipt");
    const { source: g } = JSON.parse(raw);
    const teams = [g.homeTeamId, g.awayTeamId];
    if (
      g.leagueId !== leagueId ||
      !g.reference.startsWith("fixture://") ||
      !teams.includes(s.team) ||
      (teams.includes(home) && teams.includes(away)) ||
      !g.published ||
      !Number.isFinite(Date.parse(g.published)) ||
      new Date(g.published).toISOString() !== g.published ||
      g.published > g.observed ||
      g.ingested > s.ingested ||
      !s.published ||
      typeof packet.ended !== "string" ||
      !Number.isFinite(Date.parse(packet.ended)) ||
      new Date(packet.ended).toISOString() !== packet.ended ||
      packet.ended <= g.gameDate ||
      packet.ended > s.published
    )
      throw Error("Invalid prior game identity or timeline");
    const { value, ...metadata } = s;
    sources.push({
      id,
      fingerprint,
      ...metadata,
      priorGame: packet.gameId,
      ended: packet.ended,
      eventReceipt: packet.eventReceipt,
    });
    for (const play of packet.plays) {
      validatePlay(play, teams);
      const key = canonical([packet.gameId, play.id]);
      if (seen.has(key)) throw Error("Duplicate historical play");
      seen.add(key);
      samples.push({
        gameId: packet.gameId,
        play,
        hash: await sha256(canonical(play)),
        observation: id,
        reference: `${id}#${encodeURIComponent(play.id)}`,
      });
    }
  }
  const inputs = matchupInputs(snapshot, { MG: sources.map((s) => s.id) });
  const sides = geometry(samples, home, away);
  const incomplete =
    rejected.length > 0 ||
    snapshot.excluded.some((x) => x.reason === "conflicting");
  if (incomplete)
    for (const side of sides)
      for (const finding of side.findings) {
        finding.verdict = "INSUFFICIENT_EXPOSURE";
        finding.beneficiary = null;
        finding.explanation =
          "Unresolved evidence or unsupported quality. Comparison withheld.";
      }
  const report = {
    scope: "SYNTHETIC_RESEARCH" as const,
    geometryPolicy: policy,
    ...inputs.simulation,
    snapshotFingerprint: snapshotId,
    sources,
    samples,
    excluded: snapshot.excluded,
    rejected,
    sides,
    limitation:
      "Descriptive exposure only. Sample sufficiency and predictive value are unverified.",
  };
  measureJson("dependencies", report);
  const digest = await sha256(canonical(report));
  const ref = {
    ...inputs.simulation,
    scope: report.scope,
    geometryId: digest,
    geometryPolicy: policy,
    assessmentId: assessment?.simulation.assessmentId ?? null,
  };
  return {
    report,
    digest,
    sicm: inputs.sicm,
    simulation: ref,
    prediction: { ...ref, decision: inputs.prediction.decision },
    gameCenter: {
      ...ref,
      sides,
      limitation: report.limitation,
      excluded: report.excluded.length + rejected.length,
    },
  };
}

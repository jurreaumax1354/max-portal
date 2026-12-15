import { fingerprint } from "../sports-data/nfl-comparison.js";
import { utc, unique, type Sport } from "../sports-data/studio/evidence.js";
export type Trial = {
  game: string;
  sport: Sport;
  teams: [string, string];
  model: string;
  trainingEnd: string;
  inputAsOf: string;
  issued: string;
  start: string;
  forecastId: string;
  resultId: string;
  settled: string;
  home: number;
  away: number;
  p: number | null;
};
export async function holdout(rows: Trial[], split: string, end: string) {
  if (utc(split) >= utc(end)) throw Error("Empty holdout");
  const seen = new Set<string>();
  const outcomes = new Map<string, string>(),
    versions = new Set<string>();
  const ledger = structuredClone(rows).map((x) => {
    const k = JSON.stringify([x.sport, x.game, x.model]);
    if (seen.has(k) || !x.forecastId || !x.resultId || !x.model || !x.game)
      throw Error("Ambiguous forecast or revision");
    seen.add(k);
    const identity = JSON.stringify([x.sport, x.game]),
      outcome = JSON.stringify([
        x.teams,
        x.start,
        x.settled,
        x.resultId,
        x.home,
        x.away,
      ]);
    if (
      versions.has(x.forecastId) ||
      (outcomes.has(identity) && outcomes.get(identity) !== outcome)
    )
      throw Error("Inconsistent benchmark revision");
    versions.add(x.forecastId);
    outcomes.set(identity, outcome);
    if (!(
      utc(x.trainingEnd) < split &&
      x.trainingEnd <= utc(x.issued) &&
      utc(x.inputAsOf) <= x.issued &&
      x.issued >= split &&
      x.issued < utc(x.start) &&
      x.start < utc(x.settled) &&
      x.settled <= end
    ))
      throw Error("Temporal leakage");
    if (
      ![x.home, x.away].every((n) => Number.isSafeInteger(n) && n >= 0) ||
      (x.p !== null && (!Number.isFinite(x.p) || x.p < 0 || x.p > 1))
    )
      throw Error("Invalid score or probability");
    if (x.p === null || x.home === x.away)
      return {
        ...x,
        grade: null,
        reason: x.p === null ? "abstained" : "tie outside binary market",
      };
    const actual = Number(x.home > x.away),
      likelihood = actual ? x.p : 1 - x.p;
    return {
      ...x,
      reason: null,
      grade: {
        actual,
        brier: (x.p - actual) ** 2,
        loss: likelihood === 0 ? ("infinite" as const) : -Math.log(likelihood),
        bin: Math.min(9, Math.floor(x.p * 10)),
      },
    };
  });
  const groups = unique(
    ledger.map((x) => JSON.stringify([x.sport, x.model])),
  ).map((k) => {
    const members = ledger.filter(
        (x) => JSON.stringify([x.sport, x.model]) === k,
      ),
      graded = members.flatMap((x) =>
        x.grade ? [{ ...x.grade, p: x.p! }] : [],
      );
    const mean = (v: number[]) =>
      v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
    const bins = unique(graded.map((x) => x.bin)).map((bin) => {
      const g = graded.filter((x) => x.bin === bin);
      return {
        bin,
        n: g.length,
        meanInput: mean(g.map((x) => x.p)),
        observed: mean(g.map((x) => x.actual)),
      };
    });
    return {
      sport: members[0].sport,
      model: members[0].model,
      total: members.length,
      eligible: graded.length,
      abstained: members.filter((x) => x.p === null).length,
      brier: mean(graded.map((x) => x.brier)),
      logLoss: graded.some((x) => x.loss === "infinite")
        ? "infinite"
        : mean(graded.map((x) => Number(x.loss))),
      bins,
    };
  });
  const body = {
    version: "binary-holdout-v1",
    scope: "SYNTHETIC",
    split,
    end,
    ledger,
    groups,
    sufficiency: "NOT_ESTABLISHED",
  };
  return { ...body, digest: await fingerprint(body) };
}

import { canonical } from "./sports-pregame.js";
import { sha256 } from "./access.js";
// Trust anchors must come from the oversight service, never from the submitted artifact.
type Role = "author" | "reviewer" | "Governor";
type Anchor = {
  role: Role;
  authority: string;
  publicKey: CryptoKey;
  revoked: boolean;
};
type Manifest = {
  version: string;
  artifact: string;
  validation: string;
  calibration: string;
  expires: number;
  league: string;
};
export async function verifyRelease(
  m: Manifest,
  signatures: Record<Role, { id: string; signature: ArrayBuffer }>,
  trust: ReadonlyMap<string, Anchor>,
  retired: ReadonlySet<string>,
  now: number,
) {
  if (
    !Number.isFinite(now) ||
    !Number.isSafeInteger(m.expires) ||
    now >= m.expires ||
    retired.has(m.version) ||
    !m.version.trim() ||
    ![m.artifact, m.validation, m.calibration].every((x) =>
      /^[a-f0-9]{64}$/.test(x),
    )
  )
    return false;
  const authorities = new Set<string>(),
    keys = new Set<string>();
  for (const role of ["author", "reviewer", "Governor"] as const) {
    const proof = signatures[role],
      anchor = trust.get(proof?.id);
    if (
      !anchor ||
      anchor.role !== role ||
      anchor.revoked ||
      !anchor.authority ||
      anchor.publicKey.type !== "public" ||
      !anchor.publicKey.extractable
    )
      return false;
    const key = await crypto.subtle.exportKey("raw", anchor.publicKey);
    const keyId = await sha256([...new Uint8Array(key)].join(","));
    if (keys.has(keyId) || authorities.has(anchor.authority)) return false;
    keys.add(keyId);
    authorities.add(anchor.authority);
    if (
      !(await crypto.subtle.verify(
        "Ed25519",
        anchor.publicKey,
        proof.signature,
        new TextEncoder().encode(canonical({ role, manifest: m })),
      ))
    )
      return false;
  }
  return true;
}
export type Trial = {
  game: string;
  model: string;
  group: string;
  trainingEnd: number;
  cutoff: number;
  forecast: number;
  kickoff: number;
  settled: number;
  probability: number;
  homeWon: boolean;
  custodian: string;
  author: string;
  outcomeHash: string;
  benchmarkHash: string;
  benchmarkTime: number;
};
export function evaluate(rows: Trial[]) {
  const seen = new Set<string>(),
    outcomes = new Map<string, string>();
  const ordered = [...rows].sort(
    (a, b) => a.kickoff - b.kickoff || a.game.localeCompare(b.game),
  );
  for (const r of ordered) {
    const key = canonical([r.model, r.game]);
    const outcome = canonical([r.kickoff, r.homeWon, r.outcomeHash]);
    if (
      ![
        r.trainingEnd,
        r.cutoff,
        r.forecast,
        r.kickoff,
        r.settled,
        r.benchmarkTime,
      ].every(Number.isSafeInteger) ||
      !(
        r.trainingEnd < r.cutoff &&
        r.cutoff <= r.forecast &&
        r.forecast < r.kickoff &&
        r.kickoff < r.settled &&
        r.benchmarkTime <= r.forecast
      ) ||
      !r.game ||
      !r.model ||
      !r.custodian ||
      !r.author ||
      r.custodian === r.author ||
      ![r.outcomeHash, r.benchmarkHash].every((x) =>
        /^[a-f0-9]{64}$/.test(x),
      ) ||
      typeof r.homeWon !== "boolean" ||
      !Number.isFinite(r.probability) ||
      r.probability <= 0 ||
      r.probability >= 1 ||
      seen.has(key) ||
      (outcomes.has(r.game) && outcomes.get(r.game) !== outcome)
    )
      throw Error("Ineligible or dependent evaluation row");
    seen.add(key);
    outcomes.set(r.game, outcome);
  }
  function summarize(set: Trial[]) {
    const mean = (fn: (r: Trial) => number) =>
      set.reduce((s, r) => s + fn(r), 0) / set.length;
    const brier = mean((r) => (r.probability - Number(r.homeWon)) ** 2),
      logLoss = mean(
        (r) => -Math.log(r.homeWon ? r.probability : 1 - r.probability),
      );
    const reliability = Array.from({ length: 10 }, (_, bin) => {
      const sample = set.filter((r) => Math.floor(r.probability * 10) === bin);
      return {
        bin,
        n: sample.length,
        expected: sample.length
          ? sample.reduce((s, r) => s + r.probability, 0) / sample.length
          : null,
        actual: sample.length
          ? sample.filter((r) => r.homeWon).length / sample.length
          : null,
      };
    });
    return {
      n: set.length,
      brier,
      logLoss,
      reliability,
      independentGameSE:
        set.length > 1
          ? Math.sqrt(
              mean(
                (r) => ((r.probability - Number(r.homeWon)) ** 2 - brier) ** 2,
              ) /
                (set.length - 1),
            )
          : null,
    };
  }
  return [...new Set(ordered.map((r) => r.model))].map((model) => {
    const set = ordered.filter((r) => r.model === model);
    return {
      model,
      ...summarize(set),
      games: set.map((r) => r.game),
      subgroups: [...new Set(set.map((r) => r.group))].map((group) => ({
        group,
        ...summarize(set.filter((r) => r.group === group)),
      })),
      claimEligible: false,
    };
  });
}
// Fixed-horizon, bounded Brier loss planning only. Units are independent blocks,
// not individual observations when games share information or participants.
export function planBrier(
  claim: string,
  margin: number,
  alpha: number,
  reviewMinimum: number,
  paired = false,
) {
  if (
    !claim.trim() ||
    !(margin > 0 && margin < 1 && alpha > 0 && alpha < 1) ||
    !Number.isSafeInteger(reviewMinimum) ||
    reviewMinimum < 1
  )
    throw Error("Missing reviewed design");
  const width = paired ? 2 : 1;
  const blocks = Math.max(
    reviewMinimum,
    Math.ceil((width ** 2 * Math.log(2 / alpha)) / (2 * margin ** 2)),
  );
  if (!Number.isSafeInteger(blocks))
    throw Error("Unrepresentable sample requirement");
  return {
    claim,
    paired,
    margin,
    alpha,
    blocks,
    reviewMinimum,
    assumption:
      "independent bounded blocks; fixed horizon; one prespecified contrast",
    approved: false,
  };
}
export function pairedLoss(rows: Trial[], a: string, b: string) {
  if (a === b) throw Error("Distinct model versions required");
  const reports = evaluate(rows);
  const left = reports.find((r) => r.model === a),
    right = reports.find((r) => r.model === b);
  if (!left || !right || canonical(left.games) !== canonical(right.games))
    throw Error("Different evaluation populations");
  const byGame = new Map(
    rows.filter((r) => r.model === b).map((r) => [r.game, r]),
  );
  for (const x of rows.filter((r) => r.model === a)) {
    const y = byGame.get(x.game)!;
    if (
      x.cutoff !== y.cutoff ||
      x.benchmarkHash !== y.benchmarkHash ||
      x.custodian !== y.custodian ||
      x.group !== y.group ||
      x.benchmarkTime !== y.benchmarkTime
    )
      throw Error("Incompatible comparison");
  }
  return {
    games: left.games,
    brierDifference: left.brier - right.brier,
    logLossDifference: left.logLoss - right.logLoss,
    claimEligible: false,
  };
}

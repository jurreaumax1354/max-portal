import type { Source } from "../studio/workspace.js";
import { utc, unique } from "../studio/evidence.js";
import { fingerprint } from "../nfl-comparison.js";
import { candidate, registry, walk } from "../twins/validation.js";
import { trajectory } from "./trajectory.js";
export type RecordBody = {
  id: string;
  revision: number;
  previous: string | null;
  kind: "model" | "forecast" | "review";
  owner: string;
  issued: string;
  payload: string;
  model: string;
  authorization: "RESEARCH_ONLY";
};
const algo = { name: "ECDSA", hash: "SHA-256" };
const bytes = async (body: RecordBody) =>
  new TextEncoder().encode(await fingerprint(body));
export async function sign(body: RecordBody, key: CryptoKey) {
  return {
    body: structuredClone(body),
    signature: Array.from(
      new Uint8Array(await crypto.subtle.sign(algo, key, await bytes(body))),
    ),
  };
}
export async function verifyChain(
  rows: Awaited<ReturnType<typeof sign>>[],
  trust: ReadonlyMap<string, CryptoKey>,
) {
  let prior: string | null = null;
  if (!rows.length) throw Error("Missing archive");
  for (const [i, { body: b, signature }] of rows.entries()) {
    const key = trust.get(b.owner),
      base = rows[0].body;
    if (
      !key ||
      !["model", "forecast", "review"].includes(b.kind) ||
      (b.kind !== "review" && b.owner !== registry.owner) ||
      signature.some((x) => !Number.isInteger(x) || x < 0 || x > 255) ||
      !b.id ||
      !b.payload ||
      b.id !== base.id ||
      b.owner !== base.owner ||
      b.kind !== base.kind ||
      b.model !== registry.model ||
      b.authorization !== "RESEARCH_ONLY" ||
      b.previous !== prior ||
      b.revision !== i + 1 ||
      utc(b.issued) < (rows[i - 1]?.body.issued ?? "") ||
      (b.kind === "review" && b.owner === registry.owner) ||
      !(await crypto.subtle.verify(
        algo,
        key,
        new Uint8Array(signature),
        await bytes(b),
      ))
    )
      throw Error("Untrusted revision");
    prior = await fingerprint(b);
  }
  return { head: prior, approved: false };
}
export type Plan = {
  registered: string;
  reviewer: string;
  benchmark: string;
  minimum: number;
  maximumBrier: number;
  split: string;
};
export async function preregister(plan: Plan) {
  if (
    utc(plan.registered) >= utc(plan.split) ||
    !plan.reviewer ||
    plan.reviewer === registry.owner ||
    !plan.benchmark ||
    !Number.isSafeInteger(plan.minimum) ||
    plan.minimum < 1 ||
    !Number.isFinite(plan.maximumBrier) ||
    !(plan.maximumBrier >= 0 && plan.maximumBrier <= 1)
  )
    throw Error("Invalid preregistration");
  return fingerprint(plan);
}
export async function evaluate(s: Source, plan: Plan, commitment: string) {
  if (
    plan.split !== s.split ||
    (await preregister(plan)) !== commitment ||
    !s.trials.some((x) => x.model === plan.benchmark) ||
    s.trials.some(
      (x) =>
        x.model === plan.reviewer ||
        x.teams[0] !== s.game.home.id ||
        x.teams[1] !== s.game.away.id,
    )
  )
    throw Error("Plan or cohort mismatch");
  const report = await walk(s),
    baseline = await candidate(s, 42),
    alt = await trajectory(s, 42, 3);
  const groups = unique(s.trials.map((x) => x.model)).flatMap((model) =>
    ["home", "away"].map((side, i) => {
      const rows = s.trials.filter((x) => x.model === model),
        eligible = rows.filter((x) => x.p !== null && x.home !== x.away);
      return {
        side,
        team: rows[0].teams[i],
        model,
        total: rows.length,
        n: eligible.length,
        abstained: rows.filter((x) => x.p === null).length,
        bias: eligible.length
          ? eligible.reduce(
              (sum, x) => sum + (i ? -1 : 1) * (x.p! - Number(x.home > x.away)),
              0,
            ) / eligible.length
          : null,
      };
    }),
  );
  return {
    commitment,
    archive: await fingerprint(s.trials),
    report,
    groups,
    criteria: report.models.map((x) => ({
      model: x.model,
      meetsFixtureRule:
        x.eligible >= plan.minimum &&
        x.brier !== null &&
        x.brier <= plan.maximumBrier,
    })),
    candidate: baseline,
    comparison: {
      method: alt.config.version,
      exampleOnly: alt.steps.at(-1)?.score ?? null,
      eligible: false,
    },
    operational: false,
  };
}

import { it, expect } from "vitest";
import { verifyRelease, evaluate } from "../src/sports-validation";
import { canonical } from "../src/sports-pregame";
it("requires independent signing keys and authorities, exact versions and active approvals", async () => {
  const hash = "a".repeat(64),
    manifest = {
      version: "fixture",
      league: "NBA",
      artifact: hash,
      validation: hash,
      calibration: hash,
      expires: 100,
    };
  const trust = new Map(),
    proofs = {} as Parameters<typeof verifyRelease>[1];
  for (const role of ["author", "reviewer", "Governor"] as const) {
    const keys = (await crypto.subtle.generateKey("Ed25519", true, [
      "sign",
      "verify",
    ])) as CryptoKeyPair;
    trust.set(role, {
      publicKey: keys.publicKey,
      role,
      authority: role,
      revoked: false,
    });
    proofs[role] = {
      id: role,
      signature: await crypto.subtle.sign(
        "Ed25519",
        keys.privateKey,
        new TextEncoder().encode(canonical({ role, manifest })),
      ),
    };
  }
  const valid = () => verifyRelease(manifest, proofs, trust, new Set(), 50);
  expect(await valid()).toBe(true);
  expect(
    await verifyRelease(manifest, proofs, trust, new Set(["fixture"]), 50),
  ).toBe(false);
  trust.get("reviewer").authority = "author";
  expect(await valid()).toBe(false);
  trust.get("reviewer").authority = "other";
  manifest.version = "changed";
  expect(await valid()).toBe(false);
});
it("rejects leakage, duplicate games, dependent custody and conflicting outcomes", () => {
  const r = {
    game: "g",
    model: "A",
    group: "NFL",
    trainingEnd: 1,
    cutoff: 2,
    forecast: 3,
    kickoff: 4,
    settled: 5,
    probability: 0.75,
    homeWon: true,
    custodian: "other",
    author: "author",
    outcomeHash: "a".repeat(64),
    benchmarkHash: "b".repeat(64),
    benchmarkTime: 2,
  };
  const [score] = evaluate([r]);
  expect(score.brier).toBe(0.0625);
  expect(score.logLoss).toBeCloseTo(-Math.log(0.75));
  expect(score.reliability[7].actual).toBe(1);
  expect(score.claimEligible).toBe(false);
  for (const change of [
    { benchmarkTime: 4 },
    { trainingEnd: 3 },
    { custodian: "author" },
    { forecast: 4 },
    { probability: NaN },
  ])
    expect(() => evaluate([{ ...r, ...change }])).toThrow();
  expect(() => evaluate([r, r])).toThrow();
  expect(() => evaluate([r, { ...r, model: "B", homeWon: false }])).toThrow();
  expect(evaluate([r, { ...r, model: "B", probability: 0.6 }])).toHaveLength(2);
});
import { alignEdition } from "../../../services/sports-data/media";
it("aligns reviewed frames and rejects stale, revoked, mismatched or unordered media", () => {
  const shared = {
    tenant: "lab",
    origin: "https://fixture.test",
    game: "court",
    snapshot: "s",
    edition: "fixture",
    contentHash: "c".repeat(64),
  };
  const scope = {
    ...shared,
    players: new Map([["fact", "p"]]),
    events: new Map([
      ["one", 0],
      ["two", 4],
    ]),
  };
  const frames = [
    { index: 0, at: 0, event: "one", player: "p", fact: "fact" },
    { index: 48, at: 4, event: "two", player: "p", fact: "fact" },
  ];
  const m = {
    ...shared,
    review: "synthetic",
    revoked: false,
    expires: 10,
    frames,
  };
  expect(alignEdition(m, scope, 1, 4.5)).toMatchObject({
    index: 48,
    elapsed: 0.5,
  });
  for (const change of [
    { expires: 1 },
    { snapshot: "stale" },
    { tenant: "elsewhere" },
    { revoked: true },
    { review: "" },
    { frames: [...frames].reverse() },
    { edition: "other" },
    { frames: [{ ...frames[0], player: "other" }] },
  ])
    expect(() => alignEdition({ ...m, ...change }, scope, 1, 1)).toThrow();
});
import { planBrier, pairedLoss } from "../src/sports-validation";
it("preserves reviewed floors, independent block assumptions and matched cohorts", () => {
  const plan = planBrier("synthetic paired loss", 0.1, 0.05, 1000, true);
  expect(plan.blocks).toBe(1000);
  expect(plan.approved).toBe(false);
  expect(() => planBrier("", 0.1, 0.05, 0)).toThrow();
  const r = {
    game: "g",
    model: "A",
    group: "NFL",
    trainingEnd: 1,
    cutoff: 2,
    forecast: 3,
    kickoff: 4,
    settled: 5,
    probability: 0.75,
    homeWon: true,
    custodian: "other",
    author: "author",
    outcomeHash: "a".repeat(64),
    benchmarkHash: "b".repeat(64),
    benchmarkTime: 2,
  };
  const b = { ...r, model: "B", probability: 0.5 };
  expect(pairedLoss([r, b], "A", "B").brierDifference).toBe(-0.1875);
  expect(() => pairedLoss([r, { ...b, game: "other" }], "A", "B")).toThrow();
});

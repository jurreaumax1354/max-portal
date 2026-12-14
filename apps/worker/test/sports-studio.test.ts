import { applyD1Migrations, env, reset } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { it, expect, beforeAll } from "vitest";
import { sources, stamp } from "./sports-studio.fixture";
import {
  capture,
  freeze,
  type Feed,
} from "../../../services/sports-data/studio/evidence";
import {
  geometry,
  panel,
} from "../../../services/sports-data/studio/structures";
import {
  experiment,
  verify,
  decision,
} from "../../../services/sports-data/studio/scenarios";
import { reconstruct } from "../../../services/sports-data/studio/operations";
import {
  openGame,
  saveView,
  restore,
  type Source,
} from "../../../services/sports-data/studio/workspace";
import { researchDesk } from "../../../services/sports-orchestrator/research";
import { holdout } from "../../../services/sports-accuracy/holdout";
const { DB, TEST_MIGRATIONS } = env as unknown as {
  DB: D1Database;
  TEST_MIGRATIONS: D1Migration[];
};
let all: Source[];
beforeAll(async () => {
  await reset();
  await applyD1Migrations(DB, TEST_MIGRATIONS);
  all = await sources(DB);
}, 30000);
const cut = (s: Source) => freeze(s.archive, s.game, s.cutoff);
it("01 retries only transient failures and never reads a disallowed provider", async () => {
  let n = 0;
  const f: Feed = {
    ...all[0].archive,
    read: async () => {
      if (++n < 3) throw Error("TEMPORARY");
      return [];
    },
  };
  await expect(capture({ ...f, namespace: "unknown" })).rejects.toThrow();
  expect(n).toBe(0);
  expect((await capture(f)).attempts).toBe(3);
  await expect(
    capture({
      ...f,
      read: async () => {
        throw Error("TEMPORARY");
      },
    }),
  ).rejects.toThrow();
});
it("01 freezes duplicates, revisions, later observations and roster timestamps", async () => {
  const s = structuredClone(all[0]),
    p = s.archive.packets[0],
    initial = await cut(s);
  s.archive.packets.push(p, { ...p, revision: 2, ingested: stamp(21, 2) });
  const r = await cut(s);
  expect(r.digest).toBe(initial.digest);
  expect(r.excluded).toHaveLength(2);
  const later = await freeze(s.archive, s.game, stamp(21, 3));
  expect(later.digest).not.toBe(r.digest);
  expect(later.excluded.some((x) => x.reason === "superseded")).toBe(true);
  expect(
    (await freeze(s.archive, s.game, stamp(18))).game.away.players[0].bulletins,
  ).toHaveLength(0);
  s.archive.packets.push({ ...p, segments: [] });
  await expect(cut(s)).rejects.toThrow("Conflicting");
});
it("01 rejects post-start and foreign team evidence", async () => {
  const s = structuredClone(all[1]);
  await expect(freeze(s.archive, s.game, s.game.start)).rejects.toThrow();
  s.archive.packets[0].team = "other";
  await expect(cut(s)).rejects.toThrow();
});
for (const i of [0, 1]) {
  const sport = i ? "NBA" : "NFL";
  it(`02 ${sport} records unweighted scores and withholds incomplete CI`, async () => {
    const s = structuredClone(all[i]),
      c = await cut(s),
      a = await panel(c, await geometry(c), s.game.home.id);
    expect(a.version).toContain(sport);
    const [ti, ps, fr, mg, cp, csp] = a.facts.map((x) => x.score!);
    expect(a.ci).toBe(ti + ps + 5 - fr + mg + 5 - cp + csp);
    s.archive.packets[2].segments.pop();
    const b = await cut(s);
    expect((await panel(b, await geometry(b), s.game.home.id)).ci).toBeNull();
  });
  it(`03 ${sport} common support, shared rivals and cluster removal`, async () => {
    const s = structuredClone(all[i]),
      g = await geometry(await cut(s)),
      m = g.metrics[0];
    expect(g.dependency).toBe(true);
    expect(m.pooled.counts).toEqual([6, 6, 6, 6]);
    expect(m.clustered.support).toBe(6);
    expect(m.withoutGame).toHaveLength(6);
    expect(
      m.withoutOpponent.find((x) => x.id.endsWith("-0"))?.after.support,
    ).toBe(2);
    for (const p of s.archive.packets.slice(3))
      for (const x of p.segments) x.attack.zone = "unshared";
    expect((await geometry(await cut(s))).metrics[0].pooled.advantage).toBe(
      "WITHHELD",
    );
  });
  it(`04 ${sport} paired branch replay, neutral benchmark, tamper detection`, async () => {
    const c = await cut(all[i]),
      r = await experiment(c, 42, 100, "level");
    expect(Object.values(r.distribution!.scores).reduce((a, b) => a + b)).toBe(
      100,
    );
    expect((await verify(c, r)).output).toBe(r.output);
    expect((await experiment(c, 42, 100, "behind")).distribution).not.toEqual(
      r.distribution,
    );
    expect(r.benchmark.version).toBe("neutral-baseline-v1");
    await expect(verify(c, { ...r, output: "changed" })).rejects.toThrow();
    c.included[0].packet.segments[0].points++;
    await expect(verify(c, r)).rejects.toThrow("Frozen");
  });
  it(`07 ${sport} saved research reconstructs only against exact inputs`, async () => {
    const r = await openGame(all[i], 2, "all");
    const ref = await saveView("review", r);
    expect((await restore(all, JSON.stringify(ref))).digest).toBe(r.digest);
    await expect(restore([], JSON.stringify(ref))).rejects.toThrow("Missing");
    await expect(
      restore(all, JSON.stringify({ ...ref, seed: 9 })),
    ).rejects.toThrow("Stale");
    expect(r.cut.game.away.players[0].bulletins.length).toBe(1);
  });
}
it("03 preserves unknown shot outcomes and absent possession membership", async () => {
  const s = structuredClone(all[1]),
    x = s.archive.packets[0].segments[0];
  x.possession = null;
  let g = await geometry(await cut(s));
  expect(g.metrics[0].clustered.rates).toBeNull();
  expect(g.metrics[0].pooled.rates).toBeTruthy();
  x.attack.made = null;
  g = await geometry(await cut(s));
  expect(g.metrics[0].pooled.rates).toBeNull();
});
it("05 separates timed market references from the simulation and abstains", async () => {
  const c = await cut(all[0]),
    r = await experiment(c, 1, 12, "all"),
    quote = {
      source: "fixture://quote",
      game: c.game.id,
      observed: stamp(20),
      published: stamp(20),
      homeSpread: 3,
      total: 41,
    };
  const d = await decision(c, r, [quote, { ...quote, observed: stamp(22) }]);
  expect(d).toMatchObject({
    action: "ABSTAIN",
    gradeEligible: false,
    scenario: r.output,
    excludedQuotes: 1,
    forecast: null,
    confidence: null,
  });
  expect(d.market).toEqual([quote]);
});
it("05 withholds unsupported scenarios, no simulation substituted", async () => {
  const s = structuredClone(all[1]);
  s.archive.packets = [];
  const c = await cut(s),
    r = await experiment(c, 42, 10, "all");
  expect(r.distribution).toBeNull();
  expect((await decision(c, r)).reason).toBe(r.reason);
});
it("06 strict temporal split, score arithmetic, abstention exclusion and reliability", async () => {
  const s = all[0],
    x = { ...s.trials[0], p: 0.75 };
  const r = await holdout([x, { ...s.trials[2], p: null }], s.split, s.cutoff);
  expect(r.groups[0]).toMatchObject({
    eligible: 1,
    abstained: 1,
    brier: 0.0625,
    logLoss: -Math.log(0.75),
    bins: [{ bin: 7, n: 1, observed: 1 }],
  });
  for (const patch of [
    { trainingEnd: s.split },
    { inputAsOf: x.start },
    { issued: x.start },
    { settled: stamp(23) },
  ])
    await expect(
      holdout([{ ...x, ...patch }], s.split, s.cutoff),
    ).rejects.toThrow("leakage");
});
it("06 rejects duplicate revisions and distinguishes impossible outcome from abstention", async () => {
  const s = all[0],
    x = s.trials[0];
  await expect(holdout([x, x], s.split, s.cutoff)).rejects.toThrow();
  expect(
    (await holdout([{ ...x, p: 0 }], s.split, s.cutoff)).groups[0].logLoss,
  ).toBe("infinite");
  expect(
    (await holdout([{ ...x, p: null }], s.split, s.cutoff)).groups[0].brier,
  ).toBeNull();
});
it("08 reconstructs only a contiguous prefix, recovers out of order, deduplicates and reviews frames", async () => {
  const s = all[0],
    [a, b, c] = s.events;
  const gap = await reconstruct(a.game, [c, a, a], s.cutoff);
  expect(gap).toMatchObject({ health: "GAP", duplicates: 1, pending: [3] });
  expect(gap.states).toHaveLength(1);
  const r = await reconstruct(a.game, [c, b, a], s.cutoff);
  expect(r.states.map((x) => x.seconds)).toEqual([0, null, 20]);
  expect(r.digest).toBe(
    (await reconstruct(a.game, [a, b, c], s.cutoff)).digest,
  );
  expect((await reconstruct(a.game, [a], stamp(2))).states).toEqual([]);
});
it("08 rejects collisions and nonfixture video", async () => {
  const a = all[0].events[0];
  for (const b of [
    { ...a, id: "other" },
    { ...a, id: "b", seq: 2, media: { ...a.media!, source: "external" } },
  ])
    await expect(reconstruct(a.game, [a, b], stamp(20))).rejects.toThrow();
});
it("09 request-only ICV verifies replay; governed reads enforce tenancy and limits", () => {
  expect(
    all.every(
      (s) => s.runtime.verified && s.runtime.storage === "REQUEST_ONLY",
    ),
  ).toBe(true);
  const desk = researchDesk({
    workspace: "a",
    role: "reader",
    entitled: true,
    limit: 1,
  });
  expect(desk.route("b", "show upcoming games", "x").result).toBe("DENIED");
  expect(desk.route("a", "predict Owls vs Lights", "x").result).toBe(
    "GOVERNOR_REQUIRED",
  );
  expect(desk.route("a", "simulate Owls vs Lights 4 times", "x").result).toBe(
    "DENIED",
  );
  expect(desk.route("a", "show upcoming games", "x").used).toBe(1);
  expect(desk.route("a", "show accuracy", "x").result).toBe("LIMIT");
  expect(desk.history()).toHaveLength(5);
});
it("09 denies unrelated and unentitled requests", () => {
  for (const entitled of [false, true]) {
    const desk = researchDesk({
      workspace: "a",
      role: "analyst",
      entitled,
      limit: 2,
    });
    expect(desk.route("a", "send payment", "x").result).toBe("DENIED");
    expect(desk.route("a", "show accuracy", "x").result).toBe(
      entitled ? "READ_ONLY" : "DENIED",
    );
  }
});
it("01 rejects player aliases and reused source identity before counting support", async () => {
  const s = structuredClone(all[0]);
  s.archive.packets[0].source = s.archive.packets[1].source;
  await expect(cut(s)).rejects.toThrow("Repeated packet");
  s.game.away.players[0].id = s.game.home.players[0].id;
  await expect(cut(s)).rejects.toThrow("Ambiguous roster");
});
it("06 requires the same result revision when comparing model variants", async () => {
  const s = all[1];
  await expect(
    holdout([s.trials[0], { ...s.trials[1], home: 1 }], s.split, s.cutoff),
  ).rejects.toThrow("Inconsistent");
});
it("07 rejects cross-sport grades and unsynchronized event timelines", async () => {
  const s = structuredClone(all[1]);
  s.trials = all[0].trials;
  await expect(openGame(s, 1, "all")).rejects.toThrow("Foreign");
  s.events[0].points[0]++;
  await expect(openGame(s, 1, "all")).rejects.toThrow("Replay evidence");
});
it("09 restricts scenario reads to the pinned matchup and trial count", () => {
  const desk = researchDesk({
    workspace: "a",
    role: "analyst",
    entitled: true,
    limit: 1,
  });
  const view = { home: "Harbor Orbit", away: "Mesa Comets", trials: 500 };
  for (const text of [
    "simulate Mesa Comets at Harbor Orbit 4 times",
    "simulate Other at Harbor Orbit 500 times",
  ])
    expect(desk.route("a", text, "x", view).result).toBe("UNAVAILABLE");
  expect(
    desk.route(
      "a",
      "simulate Mesa Comets at Harbor Orbit 500 times",
      "x",
      view,
    ),
  ).toMatchObject({ used: 1, executed: false, unit: "sports.simulate" });
});

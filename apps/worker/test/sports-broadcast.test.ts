import { applyD1Migrations, env, reset } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { it, expect, beforeAll } from "vitest";
import { sources, stamp } from "./sports-studio.fixture";
import { provision, type Principal } from "../src/sports-twin-local";
import { sampleArchive } from "../src/sports-sample-local";
import { workspaceApi } from "../src/sports-broadcast-local";
import { history, qualify } from "../../../services/sports-data/twins/research";
import {
  candidate,
  registry,
  gradeLine,
} from "../../../services/sports-data/twins/validation";
import { catalog, twin } from "../../../services/sports-data/twins/model";
import {
  adjudicate,
  evidence,
  exposure,
  reconcile,
  type Sample,
} from "../../../services/sports-data/qualification/evidence";
import { trajectory } from "../../../services/sports-data/qualification/trajectory";
import {
  sign,
  verifyChain,
  evaluate,
  preregister,
  type RecordBody,
} from "../../../services/sports-data/qualification/assessment";
import {
  tracking,
  align,
  type Rights,
} from "../../../services/sports-data/qualification/tracking";
const { DB, TEST_MIGRATIONS } = env as unknown as {
  DB: D1Database;
  TEST_MIGRATIONS: D1Migration[];
};
let all: Awaited<ReturnType<typeof sources>>;
beforeAll(async () => {
  await reset();
  await applyD1Migrations(DB, TEST_MIGRATIONS);
  all = await sources(DB);
  await provision(DB);
}, 30000);
for (const [i, sport] of (["NFL", "NBA"] as const).entries()) {
  const fixture = () => structuredClone(all[i]);
  const sample: Sample = {
    sport,
    canonical: sport + "1",
    external: "1",
    provider: "fixture://first",
    license: "fixture-only",
    expected: ["p1", "p2"],
    revision: 1,
    received: stamp(2),
    published: stamp(1),
    events: [
      { id: "p1", clock: 0, cluster: i ? "pos" : "drive", unit: "unit" },
    ],
    intervals: [
      { team: "team", unit: "unit", from: 0, until: 30, status: "available" },
    ],
  };
  it(`01 ${sport} durable gap recovery and original cutoff`, async () => {
    const a = await sampleArchive(DB),
      next = {
        ...sample,
        revision: 2,
        received: stamp(3),
        events: [
          ...sample.events,
          { ...sample.events[0], clock: 20, id: "p2" },
        ],
      };
    await expect(a.add(next)).rejects.toThrow();
    await a.add(sample);
    await a.add(next);
    await a.add(next);
    await expect(a.add({ ...next, canonical: "other" })).rejects.toThrow();
    const b = await sampleArchive(DB);
    expect((await b.read(stamp(2))).games[0].results[0].missing).toEqual([
      "p2",
    ]);
    expect((await b.read(stamp(3))).games[0].status).toBe("SYNTHETIC_COMPLETE");
  });
  it(`01 ${sport} provider disagreement and invalid identities withhold`, async () => {
    expect(
      (
        await reconcile(
          [sample, { ...sample, provider: "fixture://second", events: [] }],
          stamp(3),
        )
      ).games[0].status,
    ).toBe("CONFLICT");
    await expect(
      reconcile([{ ...sample, provider: "unverified" }], stamp(3)),
    ).rejects.toThrow();
    await expect(
      reconcile(
        [sample, { ...sample, revision: 2, canonical: "other" }],
        stamp(3),
      ),
    ).rejects.toThrow();
  });
  it(`02 ${sport} agreement excludes missing pairs; adjudication leaves scores intact`, async () => {
    const a = (await history(fixture())).at(-1)!.teams[0].assessment,
      l = {
        author: "rater",
        key: "TI",
        segment: a.segments[0],
        assessment: a.id,
        value: true,
      },
      labels = [l, { ...l, author: "peer", value: false }],
      decision = { ...l, reason: "Reviewed reference" };
    expect(() => adjudicate(a, labels, "peer", [])).toThrow();
    const before = structuredClone(a),
      r = adjudicate(a, labels, "chair", [decision]);
    expect(r.find((x) => x.key === "TI")).toMatchObject({
      agreement: 0,
      n: 1,
      validated: false,
      unresolved: a.segments.length - 1,
    });
    expect(r.find((x) => x.key === "FR")?.agreement).toBeNull();
    expect(a).toEqual(before);
    expect((await evidence(fixture())).stability.length).toBeGreaterThan(0);
  });
  it(`03 ${sport} half-open exposures and rival exclusions retain provenance`, async () => {
    const x = {
      ...sample,
      events: [...sample.events, { ...sample.events[0], id: "p2", clock: 30 }],
    };
    expect(exposure(x)[0]).toMatchObject({
      seconds: 30,
      opportunities: ["p1"],
    });
    expect((await reconcile([x], stamp(2))).games[0].status).toBe("ABSTAIN");
    const m = (await evidence(fixture())).metrics[0];
    expect(m.exclusions.length).toBeGreaterThan(0);
    for (const v of m.exclusions)
      expect(v.removed).toEqual([
        ...new Set(m.rows.filter((y) => y.rival === v.rival).map((y) => y.ref)),
      ]);
  });
  it(`04 ${sport} branch preserves prefix, exclusion withholds unsupported units`, async () => {
    const s = fixture(),
      a = await trajectory(s, 42),
      b = await trajectory(s, 42, 3);
    expect(b.steps.slice(0, 2)).toEqual(a.steps.slice(0, 2));
    expect(a.steps[2].offense).not.toBe(b.steps[2].offense);
    expect(b.digest).toBe((await trajectory(s, 42, 3)).digest);
    expect((await trajectory(s, 42, 3, s.game.home.players[0].id)).reason).toBe(
      "INSUFFICIENT_SUPPORT",
    );
  });
  it(`05 ${sport} trusted research chain rejects tampering and missing revisions`, async () => {
    const keys = (await crypto.subtle.generateKey(
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["sign", "verify"],
      )) as CryptoKeyPair,
      trust = new Map([[registry.owner, keys.publicKey]]),
      s = fixture(),
      c = await candidate(s, 42),
      body: RecordBody = {
        id: s.game.id,
        kind: "forecast",
        owner: registry.owner,
        issued: s.cutoff,
        payload: c.id,
        model: registry.model,
        revision: 1,
        previous: null,
        authorization: "RESEARCH_ONLY",
      },
      one = await sign(body, keys.privateKey),
      two = await sign(
        {
          ...body,
          payload: (await candidate(s, 73)).id,
          revision: 2,
          previous: (await verifyChain([one], trust)).head,
        },
        keys.privateKey,
      );
    expect((await verifyChain([one, two], trust)).approved).toBe(false);
    await expect(verifyChain([two], trust)).rejects.toThrow();
    two.body.payload = "other";
    await expect(verifyChain([one, two], trust)).rejects.toThrow();
  });
  it(`06 ${sport} frozen thresholds and market grading enforce time boundaries`, async () => {
    const s = fixture(),
      plan = {
        registered: stamp(1),
        split: s.split,
        reviewer: "review",
        benchmark: s.trials[0].model,
        minimum: 4,
        maximumBrier: 0.25,
      },
      id = await preregister(plan),
      r = await evaluate(s, plan, id);
    expect(r.criteria.every((x) => !x.meetsFixtureRule)).toBe(true);
    expect(r.candidate.gradeEligible).toBe(false);
    expect(r.groups[0].bias).toBeCloseTo(-r.groups[1].bias!);
    await expect(evaluate(s, { ...plan, minimum: 1 }, id)).rejects.toThrow();
    const t = s.trials[0],
      q = {
        game: t.game,
        source: "fixture://line",
        published: stamp(1),
        observed: stamp(1),
        homeSpread: t.away - t.home,
        total: t.home + t.away,
      };
    expect(gradeLine({ ...t, p: 0.5 }, q, "home")).toBe("PUSH");
    expect(gradeLine({ ...t, p: null }, q, "over")).toBe("ABSTAIN");
    t.inputAsOf = t.start;
    await expect(evaluate(s, plan, id)).rejects.toThrow();
  });
  const r: Rights = {
      game: sport + "1",
      sport,
      source: "fixture://frames",
      expires: stamp(5),
      permissions: ["coordinates", "frames"],
      roster: ["p"],
      scope: "SYNTHETIC",
    },
    f: Parameters<typeof tracking>[1] = {
      game: r.game,
      source: r.source,
      revision: 1,
      prior: null,
      basis: i ? "NBA_CENTER_FEET" : "NFL_CENTER_YARDS",
      hz: 1,
      start: stamp(1),
      published: stamp(2),
      offsetMs: 25,
      frames: [
        {
          index: 0,
          time: stamp(1),
          event: "play",
          positions: ["p", "ball"].map((id) => ({
            id,
            x: 2,
            z: 0,
            confidence: 0.9,
          })),
        },
      ],
    };
  it(`08 ${sport} reviewed frames bind source clock, rights and revision`, async () => {
    const t = await tracking(r, f, stamp(3)),
      review = {
        game: r.game,
        source: r.source,
        digest: t.digest,
        reviewer: "panel",
        events: ["play"],
        at: stamp(2),
      };
    expect((await align(r, f, stamp(3), review)).frames[0]).toMatchObject({
      mediaMs: 25,
      available: true,
    });
    await expect(
      align({ ...r, permissions: ["coordinates"] }, f, stamp(3), review),
    ).rejects.toThrow();
    await expect(align(r, f, stamp(5), review)).rejects.toThrow();
    await expect(
      align(r, f, stamp(3), { ...review, digest: "stale" }),
    ).rejects.toThrow();
    const gap = {
      ...f,
      revision: 2,
      prior: t.digest,
      frames: [
        {
          ...f.frames[0],
          index: 1,
          time: new Date(Date.parse(stamp(1)) + 1000).toISOString(),
        },
      ],
    };
    expect((await tracking(r, gap, stamp(3), t)).health).toBe("UNAVAILABLE");
  });
  it(`10 ${sport} coordinate and identity limits, missing ball, wrong clock`, async () => {
    for (const patch of [{ x: 65 }, { id: "unknown" }, { confidence: -0.1 }]) {
      const bad = structuredClone(f);
      Object.assign(bad.frames[0].positions[0], patch);
      await expect(tracking(r, bad, stamp(3))).rejects.toThrow();
    }
    await expect(
      tracking(r, { ...f, start: stamp(2) }, stamp(3)),
    ).rejects.toThrow();
    const bad = structuredClone(f);
    bad.frames[0].positions.pop();
    expect((await tracking(r, bad, stamp(3))).timeline[0].missing).toEqual([
      "ball",
    ]);
  });
  it(`10 ${sport} simulation synchronizes every state and evidence reference`, async () => {
    const s = fixture(),
      t = await twin(
        s,
        catalog(s).find((x) => x.kind === "simulation")!.id,
        73,
      ),
      path = await trajectory(s, 73, 3);
    expect(path.config.baseline).toBe(t.provenance);
    expect(path.config.cut).toBe(t.evidence);
    expect(path.steps.map((x) => x.offset)).toEqual(
      t.states.map((x) => x.offset),
    );
    path.steps.forEach((x, j) => expect(t.states[j].refs).toContain(x.ref));
  });
}
async function harness() {
  const s = structuredClone(all[0]),
    p: Principal = {
      customer: crypto.randomUUID(),
      subject: "reader",
      role: "analyst",
      session: "abc",
      limit: 2,
      until: Date.now() + 60000,
      entitled: true,
    },
    origin = "http://localhost:4181",
    api = await workspaceApi(DB, [s], origin, () => p),
    call = (route: string, body?: unknown) =>
      api(
        new Request(
          origin + "/api/sports/" + route,
          body ? { method: "POST", body: JSON.stringify(body) } : {},
        ),
      );
  return { s, p, call };
}
it("07 investigations bind cutoffs, survive reopening and isolate customers", async () => {
  const { s, p, call } = await harness(),
    row = {
      name: "scenario",
      player: s.game.home.players[0].id,
      seed: 42,
      digest: (await qualify(s)).c.digest,
      game: s.game.id,
    };
  expect(
    (await call("investigations", { ...row, digest: "changed" })).status,
  ).toBe(409);
  expect((await call("investigations", row)).status).toBe(201);
  expect(await (await call("investigations")).json()).toMatchObject([row]);
  p.customer = "different";
  expect(await (await call("investigations")).json()).toEqual([]);
});
it("09 session revocation denies previously issued visualization and audits denial", async () => {
  const { s, call } = await harness(),
    res = await call(`digital-twins/${catalog(s)[0].id}/monitor`);
  expect(res.status).toBe(200);
  const { url } = await res.json<{ url: string }>();
  expect((await call("revoke", {})).ok).toBe(true);
  expect((await call(url.replace("/api/sports/", ""))).status).toBe(403);
  expect((await call("session")).status).toBe(403);
  expect(
    await DB.prepare(
      "SELECT status FROM audit19 ORDER BY rowid DESC LIMIT 1",
    ).first("status"),
  ).toBe(403);
});
import { researchRegister } from "../src/sports-registry-local";
import { fingerprint } from "../../../services/sports-data/nfl-comparison";
it("05 append-only model, independent review and market-bound forecast", async () => {
  const generate = () =>
    crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, [
      "sign",
      "verify",
    ]) as Promise<CryptoKeyPair>;
  const author = await generate(),
    reviewer = await generate(),
    trust = new Map([
      [registry.owner, author.publicKey],
      ["reviewer", reviewer.publicKey],
    ]),
    store = await researchRegister(DB, trust);
  const model: RecordBody = {
    kind: "model",
    id: registry.model,
    model: registry.model,
    issued: stamp(1),
    owner: registry.owner,
    revision: 1,
    authorization: "RESEARCH_ONLY",
    previous: null,
    payload: await fingerprint(registry),
  };
  const row = await sign(model, author.privateKey),
    m = await store.append(row);
  await expect(store.append(row)).rejects.toThrow();
  const review = { ...model, kind: "review" as const, payload: m.head! };
  await expect(
    store.append(await sign(review, author.privateKey)),
  ).rejects.toThrow();
  expect(
    (
      await store.append(
        await sign({ ...review, owner: "reviewer" }, reviewer.privateKey),
      )
    ).approved,
  ).toBe(false);
  const s = all[0],
    quotes = [
      {
        game: s.game.id,
        published: stamp(1),
        observed: stamp(2),
        source: "fixture://line",
        homeSpread: -1,
        total: 45,
      },
    ],
    forecast = await candidate(s, 42, quotes),
    record = await sign(
      {
        ...model,
        id: s.game.id,
        kind: "forecast",
        issued: s.cutoff,
        payload: forecast.id,
      },
      author.privateKey,
    );
  await expect(
    store.append(record, { s, seed: 42, quotes: [] }),
  ).rejects.toThrow();
  const head = await store.append(record, { s, seed: 42, quotes });
  expect(
    await (await researchRegister(DB, trust)).head("forecast", s.game.id),
  ).toEqual(head);
});
it("09 session rejects missing ICV, invalid quota and reader writes", async () => {
  const { s, p, call } = await harness();
  p.role = "reader";
  expect((await call("investigations", {})).status).toBe(403);
  p.limit = 0;
  expect((await call("session")).status).toBe(403);
  p.limit = 2;
  s.runtime.verified = false;
  expect((await call("session")).status).toBe(403);
});

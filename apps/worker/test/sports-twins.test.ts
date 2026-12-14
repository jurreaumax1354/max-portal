import { applyD1Migrations, env, reset } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { it, expect, beforeAll } from "vitest";
import { sources, stamp } from "./sports-studio.fixture";
import {
  provision,
  ingest,
  localApi,
  type Principal,
} from "../src/sports-twin-local";
import { catalog, twin } from "../../../services/sports-data/twins/model";
import {
  rosterAt,
  qualify,
  history,
  review,
  restrict,
} from "../../../services/sports-data/twins/research";
import {
  candidate,
  walk,
  gradeLine,
  registry,
  independentGate,
} from "../../../services/sports-data/twins/validation";
import { blocks } from "../../../services/sports-data/twins/blocks";
import type { Source } from "../../../services/sports-data/studio/workspace";
const { DB, TEST_MIGRATIONS } = env as unknown as {
  DB: D1Database;
  TEST_MIGRATIONS: D1Migration[];
};
let all: Source[];
beforeAll(async () => {
  await reset();
  await applyD1Migrations(DB, TEST_MIGRATIONS);
  all = await sources(DB);
  await provision(DB);
}, 30000);
for (const [i, sport] of ["NFL", "NBA"].entries()) {
  const fixture = () => structuredClone(all[i]);
  it(`01 ${sport} license, canonical continuity, interval and cluster qualification`, async () => {
    const s = fixture(),
      q = await qualify(s);
    expect(q.ready).toBe(true);
    expect(q.intervals).toHaveLength(1);
    expect(q.coverage.map((x) => x.linked)).toEqual(Array(6).fill(4));
    s.archive.packets[0].segments[0][i ? "possession" : "drive"] = null;
    expect((await qualify(s)).ready).toBe(false);
    s.archive.namespace = "unknown";
    await expect(qualify(s)).rejects.toThrow();
  });
  it(`02 ${sport} frozen player history, independent labels and missing pairs`, async () => {
    const h = await history(fixture()),
      a = h.at(-1)!.teams[0].assessment;
    expect(h[0].teams[1].players[0].status).toBe("UNKNOWN");
    expect(h.at(-1)!.teams[1].players[0].status).toBe(
      i ? "Probable" : "Questionable",
    );
    expect(a.facts).toHaveLength(6);
    const l = {
      author: "one",
      assessment: a.id,
      segment: a.segments[0],
      key: "TI",
      value: true,
    };
    expect(() => review(a, [l], "one")).toThrow();
    const r = review(a, [l, { ...l, author: "two" }], "third");
    expect(r.complete).toBe(false);
    expect(r.pairs.some((x) => x.agreement)).toBe(true);
  });
  it(`03 ${sport} rival blocks removed from exposure; missing unit withholds`, async () => {
    const { c } = await qualify(fixture()),
      a = await restrict(c, stamp(1), c.included[0].packet.rival);
    expect(a.policy.omitted.length).toBeGreaterThan(0);
    expect(
      a.g.metrics[0].rows.every((x) => !a.policy.omitted.includes(x.ref)),
    ).toBe(true);
    expect(
      (await restrict(c, stamp(1), "", c.game.home.players[0].id)).status,
    ).toBe("INSUFFICIENT_SUPPORT");
    await expect(restrict(c, stamp(22))).rejects.toThrow();
  });
  it(`04 ${sport} resamples a whole game in order, honors unavailable unit`, async () => {
    const s = fixture(),
      b = await blocks(s, 42);
    expect(b.first![0].steps.map((x) => x.period)).toEqual([1, 2, 3, 4]);
    expect(b).toEqual(await blocks(s, 42));
    expect((await blocks(s, 73)).sequence).not.toBe(b.sequence);
    expect((await blocks(s, 42, s.game.home.players[0].id)).first).toBeNull();
  });
  it(`05 ${sport} market version isolation and pregame abstention`, async () => {
    const s = fixture(),
      q = {
        game: s.game.id,
        source: "fixture://market",
        published: stamp(18),
        observed: stamp(19),
        homeSpread: 2,
        total: 40,
      };
    const r = await candidate(s, 42, [
      q,
      { ...q, observed: stamp(20), total: 43 },
    ]);
    expect(r.snapshots[0].id).not.toEqual(r.snapshots[1].id);
    expect(r.experiment).toEqual((await candidate(s, 42)).experiment);
    expect(r.gradeEligible).toBe(false);
    expect(r.probability).toBeNull();
    await expect(
      candidate(s, 42, [{ ...q, observed: stamp(22) }]),
    ).rejects.toThrow();
  });
  it(`06 ${sport} rolling game separation, sensitivity and leakage`, async () => {
    const s = fixture(),
      w = await walk(s);
    expect(w.folds.map((x) => x.train.length)).toEqual([0, 1, 2]);
    expect(w.models).toHaveLength(2);
    expect(w.models[0].blockSensitivity).toHaveLength(2);
    expect(w.folds[0].comparisons[0].drift).toBeNull();
    s.trials[1].issued = s.trials[1].start;
    await expect(walk(s)).rejects.toThrow();
  });
  it(`07 ${sport} saved structural window reconstructs; changed restriction invalidates`, async () => {
    const { c } = await qualify(fixture());
    const x = await restrict(c, stamp(5));
    expect((await restrict(c, x.policy.from)).g.id).toBe(x.g.id);
    expect((await restrict(c, stamp(1))).g.id).not.toBe(x.g.id);
  });
  it(`08 ${sport} durable gap recovery and reviewed frame indexing`, async () => {
    const s = fixture();
    s.events.splice(1, 1);
    const gap = await ingest(DB, s);
    expect(gap.pending).toEqual([3, 4]);
    const fixed = await ingest(DB, fixture());
    expect(fixed.health).toBe("CONTIGUOUS");
    expect(fixed.index?.map((x) => x.seconds)).toEqual([0, null, 20, null]);
    expect(
      await DB.prepare("SELECT count(*) n FROM journals WHERE id=?")
        .bind(s.game.id)
        .first("n"),
    ).toBe(2);
  });
  it(`10 ${sport} identity retrieval and deterministic state versions`, async () => {
    const s = fixture(),
      list = catalog(s);
    expect(new Set(list.map((x) => x.id)).size).toBe(7);
    const a = await twin(s, list[1].id, 42);
    expect(a.states.map((x) => x.revision)).toEqual([1, 2, 3, 4]);
    expect(a.states[0].formation.slots.length).toBe(i ? 10 : 22);
    expect(a.digest).toEqual((await twin(s, list[1].id, 42)).digest);
    expect(a.provenance).toBe((await blocks(s, 42)).id);
    expect((await twin(s, list[6].id, 42)).focus?.team).toBe(s.game.away.id);
    await expect(twin(s, "?", 42)).rejects.toThrow();
  });
  it(`10 ${sport} frozen historical replay ignores scenario; gaps unavailable`, async () => {
    const s = fixture(),
      id = catalog(s)[2].id,
      a = await twin(s, id, 42);
    expect(a.digest).toBe((await twin(s, id, 73)).digest);
    expect(a.states[2].frame).toBe(20);
    s.events.splice(1, 1);
    expect((await twin(s, id, 42)).health).toBe("UNAVAILABLE");
  });
}
it("01 rejects conflicting immutable revisions and displaced roster IDs", async () => {
  const s = structuredClone(all[0]);
  await ingest(DB, s);
  s.archive.packets[1].segments[0].points++;
  await expect(ingest(DB, s)).rejects.toThrow("Conflicting revision");
  s.archive.packets[1].revision++;
  expect((await ingest(DB, s)).source.archive.packets.length).toBe(7);
  s.game.home.players[0].id = "foreign";
  await expect(ingest(DB, s)).rejects.toThrow("Canonical");
});
it("05 model cannot self approve", () => {
  const r = {
    model: registry.model,
    reviewer: registry.owner,
    validationId: "mock",
    preRegistered: true,
    real: false,
    sufficient: true,
    calibrated: true,
  };
  expect(() => independentGate(r)).toThrow();
  expect(
    independentGate({ ...r, reviewer: "external" }).eligibleForGovernorReview,
  ).toBe(false);
});
it("06 ATS, totals, push and abstention", () => {
  const t = all[0].trials[0],
    q = {
      game: t.game,
      source: "fixture://line",
      published: t.issued,
      observed: t.issued,
      homeSpread: t.away - t.home,
      total: t.home + t.away - 1,
    };
  expect(gradeLine(t, q, "home")).toBe("PUSH");
  expect(gradeLine(t, q, "over")).toBe("WIN");
  expect(gradeLine({ ...t, p: null }, q, "away")).toBe("ABSTAIN");
  expect(() => gradeLine(t, { ...q, observed: t.start }, "home")).toThrow();
});
function harness() {
  let time = 1;
  const principal: Principal = {
    customer: crypto.randomUUID(),
    subject: "analyst",
    session: "x",
    limit: 2,
    entitled: true,
    until: 999999,
    role: "reader",
  };
  const s = structuredClone(all[0]),
    origin = "http://localhost:4181",
    path = `/api/sports/digital-twins/${catalog(s)[0].id}/monitor`,
    api = localApi(
      DB,
      [s],
      origin,
      (req) => (req.headers.has("cookie") ? principal : undefined),
      () => time,
    );
  const call = (
    url = path,
    headers: Record<string, string> = { cookie: "mock" },
    cmd?: string,
  ) =>
    api(
      new Request(origin + url, {
        headers,
        method: cmd ? "POST" : "GET",
        body: cmd,
      }),
    );
  return { s, principal, call, expire: () => (time += 120000) };
}
it("09 governed requests consume durable allowance; ICV verification enforced", async () => {
  const { s, principal, call } = harness(),
    p = "/api/sports/research?game=" + s.game.id;
  principal.limit = 1;
  expect((await call(p, undefined, "predict Owls vs Lights")).status).toBe(403);
  expect((await call(p, undefined, "show upcoming games")).status).toBe(200);
  expect((await call()).status).toBe(429);
  s.runtime.verified = false;
  expect((await call()).status).toBe(403);
});
it("10 unauthenticated, foreign origin and missing entitlement denied", async () => {
  const { call, principal } = harness();
  expect((await call(undefined, {})).status).toBe(401);
  expect(
    (
      await call(undefined, {
        cookie: "mock",
        origin: "https://foreign.invalid",
      })
    ).status,
  ).toBe(403);
  expect(
    (await call(undefined, { cookie: "mock", "sec-fetch-site": "cross-site" }))
      .status,
  ).toBe(403);
  principal.entitled = false;
  expect((await call()).status).toBe(403);
});
it("10 Portal layer reference binds session, tenant, seed, state and expiry", async () => {
  const { call, principal, expire } = harness();
  const meta = await (
    await call()
  ).json<{ url: string; digest: string; playback: string[] }>();
  expect(meta.playback).toContain("seek");
  expect((await (await call(meta.url)).json<{ digest: string }>()).digest).toBe(
    meta.digest,
  );
  expect((await call(meta.url.replace("seed=42", "seed=73"))).status).toBe(403);
  principal.session = "other";
  expect((await call(meta.url)).status).toBe(403);
  principal.session = "x";
  const c = principal.customer;
  principal.customer = "other";
  expect((await call(meta.url)).status).toBe(403);
  principal.customer = c;
  expire();
  expect((await call(meta.url)).status).toBe(410);
});

it("01 roster membership is half-open, publication bound and conflict checked", async () => {
  const s = all[0],
    row = {
      team: s.game.home.id,
      player: s.game.home.players[0].id,
      from: stamp(1),
      until: stamp(9),
      recorded: stamp(3),
      ref: "mock",
    };
  expect(rosterAt([row], stamp(2))).toEqual([]);
  expect(rosterAt([row], stamp(9))).toEqual([]);
  expect(() => rosterAt([row, row], stamp(4))).toThrow();
  expect((await qualify(s, [row])).ready).toBe(false);
});

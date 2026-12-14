import {
  applyD1Migrations,
  env,
  reset,
  type D1Migration,
} from "cloudflare:test";
import { it, expect, beforeAll } from "vitest";
import { sources, stamp } from "./sports-studio.fixture";
import { provision, type Principal } from "../src/sports-twin-local";
import { workspaceApi } from "../src/sports-broadcast-local";
import { researchRegister } from "../src/sports-registry-local";
import {
  sign,
  type RecordBody,
} from "../../../services/sports-data/qualification/assessment";
import { registry } from "../../../services/sports-data/twins/validation";
import { fingerprint } from "../../../services/sports-data/nfl-comparison";
import {
  brief,
  benchmark,
  branch,
  answer,
} from "../../../services/sports-data/qualification/brief";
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
import {
  investigation,
  precisionPlan,
  responsivePath,
} from "../../../services/sports-data/qualification/investigation";
import { trajectory } from "../../../services/sports-data/qualification/trajectory";
import {
  lockPlan,
  unseal,
} from "../../../services/sports-data/qualification/custody";
for (const [i, sport] of (["NFL", "NBA"] as const).entries()) {
  const fixture = () => structuredClone(all[i]);
  it(`01 ${sport} ledger does not backfill later availability or accept late revision`, async () => {
    const s = fixture(),
      q = await investigation(s);
    expect(q.packets).toHaveLength(6);
    expect(q.packets[0].units[0].status).toBeNull();
    const late = structuredClone(s.archive.packets[0]);
    late.revision++;
    late.ingested = stamp(24);
    s.archive.packets.push(late);
    expect((await investigation(s)).packets).toEqual(q.packets);
  });
  it(`02 ${sport} changed probes reconcile with six dimension deltas`, async () => {
    const b = await brief(fixture());
    for (const t of b.teams) {
      expect(t.changes).toHaveLength(6);
      for (const x of t.changes) {
        if (x.delta !== null)
          expect(
            x.periods.reduce((n, y) => n + Number(y.now) - Number(y.before), 0),
          ).toBe(x.delta);
      }
    }
    expect(answer(b, b.players[0].id, "What changed?")).toContain(
      "changed periods",
    );
  });
  it(`03 ${sport} restrictions expose loss of support`, async () => {
    const q = await investigation(fixture());
    expect(q.windows[0].excluded.length).toBeGreaterThan(0);
    const w = q.windows[1];
    expect(w.excluded).toHaveLength(3);
    expect(w.metrics.every((m) => m.result === "INSUFFICIENT_SUPPORT")).toBe(
      true,
    );
  });
  it(`04/10 ${sport} clock, possession and scores replay; reject altered baseline`, async () => {
    const s = fixture(),
      base = await trajectory(s, 42),
      path = await responsivePath(s, base);
    expect(path?.steps.map((x) => x.offset)).toEqual([0, 4000, 8000, 12000]);
    expect(path?.steps.map((x) => x.score)).toEqual(
      (await branch(s, 42)).paired.map((x) => x.reply),
    );
    expect(path).toEqual(await responsivePath(s, base));
    base.steps[0].score[0]++;
    await expect(responsivePath(s, base)).rejects.toThrow("Unbound");
  });
  it(`06 ${sport} isolated twelve-block stress cohort clears only fixture size`, async () => {
    const s = fixture(),
      original = await benchmark(s);
    expect(original.models[0].eligible).toBe(3);
    const cohort = Array.from({ length: 12 }, (_, i) => `stress-${sport}-${i}`);
    const plan = await lockPlan(
      { ...original.rule, registered: stamp(1), split: s.split },
      cohort,
      [],
      "stress-fixture",
    );
    const forecasts = cohort.map((game, i) => ({
      ...s.trials[0],
      game,
      issued: stamp(3 + i),
      start: stamp(3 + i, 1),
      forecastId: game + "-pre",
      p: i === 4 ? null : 0.5,
    }));
    s.trials = forecasts.map((x, i) => ({
      ...x,
      settled: stamp(3 + i, 4),
      resultId: x.game + "-post",
      home: i % 2 ? 7 : 3,
      away: 5,
    }));
    const r = await unseal(s, plan, plan.lock);
    expect(r.report.folds).toHaveLength(12);
    expect(r.report.models[0].eligible).toBe(11);
    expect(r.report.models[0].brier).toBe(0.25);
    expect(r.operational).toBe(false);
    expect(r.independentCustody).toBe(false);
    s.trials[1].issued = s.trials[1].start;
    await expect(unseal(s, plan, plan.lock)).rejects.toThrow("leakage");
  });
  it(`07 ${sport} saved player focus binds to the original cut`, async () => {
    const s = fixture(),
      b = await brief(s),
      origin = "http://localhost:4181",
      api = await workspaceApi(DB, all, origin, () => ({
        session: sport,
        customer: "library",
        subject: "reader",
        entitled: true,
        role: "analyst",
        limit: 10,
        until: Date.now() + 60000,
      }));
    const url = origin + "/api/sports/investigations",
      save = (digest: string) =>
        api(
          new Request(url, {
            method: "POST",
            body: JSON.stringify({
              game: b.game,
              name: "Pinned",
              player: b.players[1].id,
              seed: 42,
              digest,
            }),
          }),
        );
    expect((await save("stale")).status).toBe(409);
    expect((await save(b.source)).status).toBe(201);
    expect(await (await api(new Request(url))).json()).toContainEqual(
      expect.objectContaining({ digest: b.source, player: b.players[1].id }),
    );
  });
}
it("06 prospective sizing distinguishes paired and binwise claims", () => {
  expect(precisionPlan(0.1, 0.05, 5)).toMatchObject({
    brier: 185,
    pairedBrier: 738,
    calibrationPerBin: 1060,
    logLoss: null,
  });
  expect(() => precisionPlan(0, 0.05, 1)).toThrow();
});
it("05 explicit grants separate review from retirement even with a trusted key", async () => {
  const pair = async () =>
    (await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"],
    )) as CryptoKeyPair;
  const author = await pair(),
    reviewer = await pair();
  const grants = new Map([["panel", ["review" as const]]]);
  const reg = await researchRegister(
    DB,
    new Map([
      [registry.owner, author.publicKey],
      ["panel", reviewer.publicKey],
    ]),
    grants,
  );
  const model: RecordBody = {
    kind: "model",
    owner: registry.owner,
    id: registry.model,
    model: registry.model,
    issued: stamp(1),
    revision: 1,
    authorization: "RESEARCH_ONLY",
    previous: null,
    payload: await fingerprint(registry),
  };
  const head = await reg.append(await sign(model, author.privateKey));
  const review: RecordBody = {
    ...model,
    kind: "review",
    owner: "panel",
    id: "check",
    payload: head.head!,
  };
  await reg.append(await sign(review, reviewer.privateKey));
  await expect(
    reg.append(
      await sign(
        {
          ...review,
          id: "lifecycle:" + registry.model,
          payload: "REVOKED:" + head.head,
        },
        reviewer.privateKey,
      ),
    ),
  ).rejects.toThrow("Missing reviewer permission");
});
it("08/09 unknown editions and stale Governor snapshots fail closed and are audited", async () => {
  const origin = "http://localhost:4181",
    p: Principal = {
      session: "viewer",
      customer: "demo",
      subject: "tester",
      role: "reader",
      limit: 5,
      entitled: true,
      until: Date.now() + 60000,
    },
    api = await workspaceApi(DB, all, origin, () => p);
  const get = (route: string) =>
    api(
      new Request(
        `${origin}/api/sports/${route}?game=${all[0].game.id}&edition=unknown`,
        {
          headers: {
            "X-Monitor-Version": "governor-read-v2",
            "X-Monitor-Evidence": "expired",
          },
        },
      ),
    );
  expect((await get("monitor-health")).status).toBe(409);
  expect((await get("reel")).status).toBe(404);
  p.until = 0;
  expect((await get("reel")).status).toBe(401);
  expect(
    await DB.prepare(
      "SELECT 1 FROM audit19 WHERE resource='/api/sports/monitor-health' AND status=409",
    ).first(),
  ).toBeTruthy();
});

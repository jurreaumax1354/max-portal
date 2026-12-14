import { applyD1Migrations, env, reset } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { it, expect, beforeAll } from "vitest";
import { sources, stamp } from "./sports-studio.fixture";
import { provision, type Principal } from "../src/sports-twin-local";
import { workspaceApi } from "../src/sports-broadcast-local";
import { researchRegister } from "../src/sports-registry-local";
import { frameStore } from "../src/sports-index-local";
import {
  sign,
  type RecordBody,
} from "../../../services/sports-data/qualification/assessment";
import { registry } from "../../../services/sports-data/twins/validation";
import { history } from "../../../services/sports-data/twins/research";
import { fingerprint } from "../../../services/sports-data/nfl-comparison";
import { catalog } from "../../../services/sports-data/twins/model";
import type { Sample } from "../../../services/sports-data/qualification/evidence";
import {
  onboard,
  blind,
  sensitivity,
  response,
} from "../../../services/sports-data/qualification/protocol";
import {
  lockPlan,
  unseal,
  normalize,
  type Spatial,
} from "../../../services/sports-data/qualification/custody";
import {
  tracking,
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
  const w = {
    issuer: "fixture://witness",
    game: sample.canonical,
    sport,
    issued: stamp(1),
    events: ["p1", "p2"],
    authorized: [sample.provider, "fixture://other"],
    expires: stamp(9),
  };
  const first = {
      sample: { ...sample, expected: ["p1"] },
      observed: stamp(1, 1),
      grant: "fixture-only",
    },
    later = {
      ...first,
      sample: {
        ...sample,
        revision: 2,
        received: stamp(4),
        events: [
          ...sample.events,
          { ...sample.events[0], id: "p2", clock: 12 },
        ],
      },
    };
  it(`01 ${sport} independent manifest defeats self-certified omissions and delayed correction`, async () => {
    const read = async () => [later, first],
      before = await onboard(w, read, stamp(3)),
      after = await onboard(w, read, stamp(4));
    expect(before.sources[0].coverage.missing).toEqual(["p2"]);
    expect(before.status).toBe("ABSTAIN");
    expect(after.status).toBe("SYNTHETIC_COMPLETE");
    expect(after.sources[0].events[1].ref).toBe(after.log[1].ref);
    expect(await onboard(w, read, stamp(3))).toEqual(before);
    await expect(
      onboard({ ...w, issuer: sample.provider }, read, stamp(4)),
    ).rejects.toThrow();
  });
  it(`01 ${sport} duplicate, conflict, unauthorized and out-of-order receipts`, async () => {
    const dup = {
      ...first,
      sample: { ...sample, events: [...sample.events, ...sample.events] },
    };
    expect(
      (await onboard(w, async () => [dup], stamp(4))).sources[0].events[0]
        .duplicate,
    ).toBe(true);
    expect(
      (
        await onboard(
          w,
          async () => [
            first,
            { ...dup, sample: { ...dup.sample, provider: "fixture://other" } },
          ],
          stamp(4),
        )
      ).status,
    ).toBe("CONFLICT");
    await expect(onboard(w, async () => [later], stamp(5))).rejects.toThrow();
    await expect(
      onboard(w, async () => [{ ...first, observed: stamp(3) }], stamp(5)),
    ).rejects.toThrow();
  });
  it(`02 ${sport} independent masked tasks and adjudication evidence`, async () => {
    const a = (await history(fixture())).at(-1)!.teams[0].assessment,
      b = await blind(a, ["one", "two"], "chair", "salt"),
      x = b.assignment("one")[0],
      y = b.assignment("two")[0];
    expect(x.token).not.toBe(y.token);
    expect(JSON.stringify(x)).not.toContain(a.team);
    const vote = { author: "one", token: x.token, key: "TI", value: true };
    expect(() => b.resolve([{ ...vote, author: "two" }], [])).toThrow();
    const report = b.resolve(
      [vote, { ...vote, author: "two", token: y.token, value: false }],
      [
        {
          key: "TI",
          value: true,
          reason: "fixture check",
          segment: a.segments[0],
        },
      ],
    );
    expect(report).toHaveLength(6);
    expect(
      report.every(
        (x) => x.definition && x.source === a.source && x.reviewer === "chair",
      ),
    ).toBe(true);
    expect(report.find((x) => x.key === "TI")?.agreement).toBe(0);
    await expect(blind(a, ["a", "a"], "chair", "x")).rejects.toThrow();
  });
  it(`03 ${sport} no direction after losing common support`, async () => {
    const s = fixture(),
      a = await sensitivity(s, stamp(1)),
      b = await sensitivity(s, stamp(1), "", s.game.home.players[0].id);
    expect(a.some((x) => x.support > 0)).toBe(true);
    expect(
      b.every(
        (x) =>
          x.result === "INSUFFICIENT_SUPPORT" && x.policy.omitted.length > 0,
      ),
    ).toBe(true);
    await expect(sensitivity(s, stamp(23))).rejects.toThrow();
  });
  it(`04 ${sport} response follows trailing side and withholds absent replacements`, async () => {
    const s = fixture(),
      a = await response(s, 42);
    expect(a.steps).toHaveLength(4);
    for (const [j, x] of a.steps.entries()) {
      expect(x.cluster).toBeTruthy();
      if (j) {
        const [l, r] = a.steps[j - 1].score;
        expect(x.side).toBe(l === r ? j % 2 : Number(r < l));
      }
    }
    expect((await response(s, 42)).digest).toBe(a.digest);
    expect(
      (
        await response(s, 42, {
          team: s.game.home.id,
          remove: s.game.home.players[0].id,
          replace: "none",
        })
      ).steps,
    ).toEqual([]);
  });
  it(`06 ${sport} commitment excludes train overlap, changed results and duplicate forecasts`, async () => {
    const s = fixture(),
      plan = {
        registered: stamp(1),
        split: s.split,
        reviewer: "independent",
        benchmark: s.trials[0].model,
        minimum: 4,
        maximumBrier: 0.25,
      },
      ids = [...new Set(s.trials.map((x) => x.game))];
    await expect(lockPlan(plan, ids, [ids[0]], "third")).rejects.toThrow();
    const r = await lockPlan(plan, ids, [], "third"),
      a = await unseal(s, r, r.lock);
    expect(a.counts.games).toBe(3);
    s.trials.forEach((x) => x.home++);
    await expect(unseal(s, r, r.lock, a.archive)).rejects.toThrow();
    s.trials.push(s.trials[0]);
    await expect(unseal(s, r, r.lock)).rejects.toThrow();
  });
  const rights: Rights = {
      scope: "SYNTHETIC",
      game: w.game,
      source: sample.provider,
      sport,
      expires: stamp(6),
      roster: ["unit"],
      permissions: ["frames", "coordinates"],
    },
    feed: Spatial = {
      game: w.game,
      source: sample.provider,
      validFrom: stamp(1),
      validUntil: stamp(2),
      clock: "UTC",
      basis: i ? "NBA_CENTER_FEET" : "NFL_CENTER_YARDS",
      revision: 1,
      prior: null,
      hz: 20,
      start: stamp(1),
      published: stamp(2),
      offsetMs: 35,
      frames: [
        {
          event: "p1",
          time: stamp(1),
          index: 0,
          positions: ["unit", "ball"].map((id) => ({
            id,
            x: 1,
            z: 0,
            confidence: 0.88,
            heading: 90,
          })),
        },
      ],
    };
  const review = async (f: Spatial) => ({
    game: w.game,
    source: sample.provider,
    reviewer: "review",
    events: ["p1"],
    at: stamp(2),
    digest: (await tracking(rights, f, stamp(3))).digest,
  });
  it(`08 ${sport} recover D1 replay with clock mapping, confidence and rights`, async () => {
    const r = await review(feed),
      db = await frameStore(DB),
      a = await db.append(rights, feed, stamp(3), r);
    expect(a.frames[0]).toMatchObject({
      mediaMs: 35,
      quality: 0.88,
      available: true,
    });
    expect(
      await (await frameStore(DB)).recover(rights, feed, stamp(4), r),
    ).toEqual(a);
    await expect(db.recover(rights, feed, stamp(6), r)).rejects.toThrow();
  });
  it(`10 ${sport} centre metres, heading, missingness and validity`, async () => {
    const f = structuredClone(feed);
    f.frames[0].positions.pop();
    const x = await normalize(rights, f, stamp(3), await review(f));
    expect(x.frames[0].entities[0]).toMatchObject({
      x: i ? 0.3048 : 0.9144,
      yaw: Math.PI / 2,
    });
    expect(x.frames[0].missing).toEqual(["ball"]);
    expect(x.frames[0].quality).toBeNull();
    f.frames[0].positions[0].heading = 361;
    await expect(
      normalize(rights, f, stamp(3), await review(f)),
    ).rejects.toThrow();
    await expect(
      normalize(
        rights,
        { ...feed, validUntil: stamp(1) },
        stamp(3),
        await review(feed),
      ),
    ).rejects.toThrow();
  });
}
it("05 independent signed retirement closes register and preserves history", async () => {
  const generate = () =>
    crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, [
      "sign",
      "verify",
    ]) as Promise<CryptoKeyPair>;
  const author = await generate(),
    reviewer = await generate(),
    trust = new Map([
      [registry.owner, author.publicKey],
      ["independent", reviewer.publicKey],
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
  const head = await store.append(await sign(model, author.privateKey)),
    command = {
      ...model,
      kind: "review" as const,
      id: "lifecycle:" + registry.model,
      payload: "REVOKED:" + head.head,
      owner: "independent",
    };
  await expect(
    store.append(await sign(command, author.privateKey)),
  ).rejects.toThrow();
  await expect(
    store.append(
      await sign(
        {
          ...command,
          payload: "SUPERSEDED:" + head.head + ":" + registry.model,
        },
        reviewer.privateKey,
      ),
    ),
  ).rejects.toThrow();
  await store.append(await sign(command, reviewer.privateKey));
  expect(await store.disposition()).toEqual({
    state: "REVOKED",
    operational: false,
  });
  await expect(
    store.append(
      await sign(
        { ...command, id: "more", payload: head.head! },
        reviewer.privateKey,
      ),
    ),
  ).rejects.toThrow();
  expect(await store.head("model", registry.model)).toEqual(head);
});
it("09 monitor rejects version, session expiry, cross tenant and expired grants with audit", async () => {
  const s = all[0],
    origin = "http://localhost:4181",
    p: Principal = {
      customer: "one",
      subject: "user",
      role: "analyst",
      entitled: true,
      until: Date.now() + 60000,
      limit: 10,
      session: "local",
    },
    api = await workspaceApi(DB, all, origin, () => p),
    get = (path: string, v = "governor-read-v2") =>
      api(new Request(origin + path, { headers: { "X-Monitor-Version": v } })),
    path = "/api/sports/monitor-health?game=" + s.game.id;
  expect((await get(path, "old")).status).toBe(406);
  expect((await get(path)).status).toBe(200);
  const { url } = await (
    await get(`/api/sports/digital-twins/${catalog(s)[0].id}/monitor`)
  ).json<{ url: string }>();
  p.customer = "two";
  expect((await get(url)).status).toBe(403);
  p.customer = "one";
  await DB.prepare("UPDATE receipts SET expires=0 WHERE customer=?")
    .bind(p.customer)
    .run();
  expect((await get(url)).status).toBe(410);
  p.until = 0;
  expect((await get(path)).status).toBe(401);
  expect(
    (
      await DB.prepare("SELECT DISTINCT status FROM audit19").all<{
        status: number;
      }>()
    ).results.map((x) => x.status),
  ).toEqual(expect.arrayContaining([401, 403, 406, 410]));
});
for (const [i, league] of ["NFL", "NBA"].entries()) {
  it(`03 ${league} shared opponent exclusion reverses both turnover contrasts`, async () => {
    const s = structuredClone(all[i]),
      shared = s.archive.packets[0].rival;
    for (const packet of s.archive.packets)
      for (const x of packet.segments) {
        x.turnover =
          (packet.team === s.game.home.id) !== (packet.rival === shared);
        x.opponentTurnover = !x.turnover;
      }
    const row = (await sensitivity(s, stamp(1), shared)).find(
      (x) => x.name === "turnover",
    )!;
    expect(row.result).toBe("REVERSED");
    expect(row.policy.omitted).toHaveLength(4);
    expect(row.rows.some((x) => x.rival === shared)).toBe(false);
  });
  it(`04 ${league} replacement draws complete roster-linked block`, async () => {
    const s = structuredClone(all[i]),
      team = s.game.home,
      replace = "reserve-" + league;
    team.players.push({
      ...team.players[0],
      id: replace,
      name: "Synthetic reserve",
    });
    const packet = s.archive.packets.find((x) => x.team === team.id)!;
    for (const x of packet.segments) x.unit = replace;
    const run = await response(s, 42, {
      team: team.id,
      remove: team.players[0].id,
      replace,
    });
    expect(run.steps).toHaveLength(4);
    expect(run.steps[0].unit).toBe(replace);
    expect(
      run.steps.filter((x) => !x.side).every((x) => x.unit === replace),
    ).toBe(true);
  });
}

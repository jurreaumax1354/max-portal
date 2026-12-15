import { buildDossier } from "../src/sports-dossier";
import { applyD1Migrations, reset, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeEach, expect, it } from "vitest";
import { seedPlatform } from "./sports-platform.fixture";
import { sportsReview } from "../src/routes/sports-review";
import { frame, simulateSequence } from "../../../services/sports-data/twin";
import {
  differences,
  sensitivity,
  type ResearchGame,
} from "../../../services/sports-data/investigation";
const { DB: db, TEST_MIGRATIONS } = env as unknown as {
  DB: D1Database;
  TEST_MIGRATIONS: D1Migration[];
};
const origin = "https://lab.test",
  actor = { id: "researcher", role: "Governor" };
beforeEach(async () => {
  await reset();
  await applyD1Migrations(db, TEST_MIGRATIONS);
  await seedPlatform(db, origin);
});
async function call(
  id: string,
  action = "review",
  who: typeof actor | null = actor,
  scope = "lab",
  site = origin,
) {
  const hash = await db
    .prepare("SELECT snapshot FROM sports_review_grants WHERE id=?")
    .bind(id)
    .first<string>("snapshot");
  return sportsReview(
    new Request(
      `${origin}/${action}?grant=${id}&tenant=${scope}&snapshot=${hash}`,
      { headers: { Origin: site } },
    ),
    db,
    who,
  );
}
it.each(["research", "court"])(
  "reconstructs %s from the same historical boundary",
  async (game) => {
    const get = async (h: number) =>
      (await (await call(game + h)).json<{ game: ResearchGame }>()).game;
    const early = await get(10),
      late = await get(16);
    expect(early.panels[0].ci).toBeNull();
    expect(simulateSequence(early, 123, "baseline")).toBeNull();
    expect(late.panels.every((p) => p.ci !== null)).toBe(true);
    expect(differences(early, late)[0][5].to).not.toBeNull();
    expect(() => differences(late, early)).toThrow();
    expect(late.excluded.some((e) => e.reason === "superseded")).toBe(true);
    expect(sensitivity(late.exposures, late.teams).support).toBe(2);
    const run = simulateSequence(late, 123, "baseline")!;
    expect(run).toEqual(simulateSequence(await get(16), 123, "baseline"));
    expect(run.events).not.toEqual(
      simulateSequence(late, 123, "opponent")?.events,
    );
    for (const e of run.events) {
      expect(
        late.exposures.some(
          (r) =>
            r.player === e.player &&
            r.team === late.teams[e.side] &&
            JSON.stringify([r.opponent, r.context]) === e.context,
        ),
      ).toBe(true);
    }
    for (let i = 0; i < 288; i++) {
      const f = frame(late.league, run, i / 12);
      if (
        f.actors.length !== (late.league === "NBA" ? 10 : 22) ||
        ![...f.actors, f.ball].every(
          (p) => Math.abs(p.x) <= 1 && Math.abs(p.z) <= 1,
        ) ||
        f.ball.height < 0
      )
        throw Error("Invalid motion at " + i);
    }
    expect(frame(late.league, run, 24).score).toEqual(run.events[5].score);
    expect((await call(game + 16, "monitor")).status).toBe(200);
  },
);
it("requires identity, grant, tenant, origin and active entitlement", async () => {
  for (const [who, tenant, site, status] of [
    [null, "lab", origin, 401],
    [{ ...actor, role: "Operator" }, "lab", origin, 403],
    [actor, "other", origin, 403],
    [actor, "lab", "https://other.test", 403],
  ] as const)
    expect((await call("court16", "monitor", who, tenant, site)).status).toBe(
      status,
    );
  await db
    .prepare("UPDATE sports_review_grants SET revoked=1 WHERE id='court16'")
    .run();
  await db
    .prepare("UPDATE sports_review_grants SET expires=0 WHERE id='court10'")
    .run();
  for (const id of ["court16", "court10"])
    expect((await call(id)).status).toBe(403);
  expect(
    await db.prepare("SELECT count(*) n FROM sports_review_audit").first("n"),
  ).toBe(6);
});
it("rejects mismatched monitor boundaries and respects monitor-only revocation", async () => {
  expect(
    (
      await sportsReview(
        new Request(
          origin + "/monitor?grant=court16&tenant=lab&snapshot=other",
        ),
        db,
        actor,
      )
    ).status,
  ).toBe(409);
  await db
    .prepare("UPDATE sports_review_grants SET monitor=0 WHERE id='court16'")
    .run();
  expect((await call("court16", "monitor")).status).toBe(403);
  expect((await call("court16")).status).toBe(200);
});
import worker from "../src/index";
import type { Env } from "../src/types";
import {
  createExecutionContext,
  waitOnExecutionContext,
} from "cloudflare:test";
it("negotiates the monitor through Portal authentication and rejects anonymous requests", async () => {
  const credential = crypto.randomUUID();
  const bindings = {
    ...env,
    DB: db,
    GOVERNOR_API_TOKEN: credential,
    ALLOWED_ORIGINS: origin,
  } as unknown as Env;
  await db
    .prepare(
      "INSERT INTO sports_review_grants SELECT ?,tenant,?,origin,snapshot,expires,revoked,monitor FROM sports_review_grants WHERE id=?",
    )
    .bind("portal", "governor", "court16")
    .run();
  async function request(path: string, signed = true) {
    const ctx = createExecutionContext();
    const r = await worker.fetch(
      new Request(`${origin}/api/sports/research/${path}`, {
        headers: {
          Origin: origin,
          ...(signed ? { Authorization: `Bearer ${credential}` } : {}),
        },
      }),
      bindings,
      ctx,
    );
    await waitOnExecutionContext(ctx);
    return r;
  }
  expect((await request("catalog", false)).status).toBe(401);
  const { grants } = await (
    await request("catalog")
  ).json<{ grants: { snapshot: string }[] }>();
  expect(grants).toHaveLength(1);
  const r = await request(
    "monitor?tenant=lab&grant=portal&snapshot=" + grants[0].snapshot,
  );
  expect(await r.json()).toMatchObject({
    owner: "MAX-SPORTS",
    protocol: "max-sports-monitor-v1",
    health: "research",
    tenant: "lab",
    snapshot: grants[0].snapshot,
  });
});
it("rejects an altered media payload and a grant revoked during retrieval", async () => {
  const { game } = await (await call("court16")).json<{ game: ResearchGame }>();
  const req = new Request(
    `${origin}/film?grant=court16&tenant=lab&snapshot=${game.id}&branch=baseline&digest=${game.digest}`,
  );
  const lib = (revoke: boolean) =>
    ({
      async fetch(_url: string, init: RequestInit) {
        const headers = new Headers(init.headers);
        headers.set("Content-Type", "video/webm");
        headers.set("Content-Length", "3");
        headers.set(
          "X-Content-SHA256",
          revoke
            ? "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
            : "bad",
        );
        if (revoke)
          await db
            .prepare(
              "UPDATE sports_review_grants SET revoked=1 WHERE id='court16'",
            )
            .run();
        return new Response("abc", { headers });
      },
    }) as unknown as Fetcher;
  expect((await sportsReview(req, db, actor, lib(false))).status).toBe(409);
  expect((await sportsReview(req, db, actor, lib(true))).status).toBe(403);
});

it("projects the canonical NFL dossier without applying it to basketball", async () => {
  const nfl = (await (await call("research16")).json<{ game: ResearchGame }>())
    .game;
  const dossier = await buildDossier(db, nfl.id, {
    version: "nfl-panel-v1",
    seed: 123,
    trials: 1000,
  });
  expect(nfl.synthetic).toBe(true);
  expect(nfl.dossierId).toBe(dossier.dossierId);
  expect(nfl.matchingPolicy).toBe(dossier.matchingPolicy);
  expect(nfl.geometry).toEqual(dossier.comparisons);
  expect(nfl.panels).toEqual(
    dossier.teams.map(({ team, version, ci, results }) => ({
      team,
      version,
      ci,
      results: Object.values(results),
    })),
  );
  expect(dossier.prediction.decision).toBe("abstain");
  const nba = (await (await call("court16")).json<{ game: ResearchGame }>())
    .game;
  expect(nba.panels.map((p) => p.version)).toEqual([
    "nba-quarter-research-v1",
    "nba-quarter-research-v1",
  ]);
  expect(nba.dossierId).toBeUndefined();
  expect(nba.geometry).toEqual([]);
});

it("keeps concurrent saves idempotent, scoped and immutable", async () => {
  const { game } = await (await call("court16")).json<{ game: ResearchGame }>();
  const save = async (seed: number) =>
    sportsReview(
      new Request(
        `${origin}/save?tenant=lab&grant=court16&snapshot=${game.id}`,
        {
          method: "POST",
          headers: { Origin: origin },
          body: JSON.stringify({
            name: "same",
            digest: game.digest,
            state: { seed, questions: [], branch: "baseline" },
          }),
        },
      ),
      db,
      actor,
    );
  const responses = await Promise.all([save(1), save(1), save(2)]);
  expect(responses.map((r) => r.status)).toEqual([200, 200, 200]);
  const { saved } = await (
    await call("court16")
  ).json<{ saved: { id: string }[] }>();
  expect(saved).toHaveLength(2);
  expect(
    (await call("court16", "review", { ...actor, id: "other" })).status,
  ).toBe(403);
  await expect(
    db.prepare("UPDATE sports_investigations SET digest='changed'").run(),
  ).rejects.toThrow(/immutable/);
  await expect(
    db
      .prepare(
        "INSERT INTO sports_investigations VALUES ('x','unknown','x','x','{}','now')",
      )
      .run(),
  ).rejects.toThrow(/FOREIGN KEY/);
  expect((await db.prepare("PRAGMA foreign_key_check").all()).results).toEqual(
    [],
  );
});

it("serves only verified WebM bytes under an active matching grant", async () => {
  const { game } = await (await call("court16")).json<{ game: ResearchGame }>();
  const url = `${origin}/film?grant=court16&tenant=lab&snapshot=${game.id}&branch=baseline&digest=${game.digest}`;
  const library: Pick<Fetcher, "fetch"> = {
    async fetch(_, init) {
      const headers = new Headers(init?.headers);
      headers.set("Content-Type", "video/webm");
      headers.set("Content-Length", "3");
      headers.set(
        "X-Content-SHA256",
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
      );
      return new Response("abc", { headers });
    },
  };
  const get = (range: string, who = actor, link = url) =>
    sportsReview(
      new Request(link, { headers: { Range: range } }),
      db,
      who,
      library,
    );
  expect((await sportsReview(new Request(url), db, actor)).status).toBe(404);
  expect((await get("bytes=1-2", { ...actor, id: "other" })).status).toBe(403);
  expect((await get("bytes=1-2", actor, url + "stale")).status).toBe(409);
  for (const range of ["bytes=1-2", "bytes=1-", "bytes=-2", "bytes=1-20"]) {
    const r = await get(range);
    expect(r.status).toBe(206);
    expect(r.headers.get("Content-Range")).toBe("bytes 1-2/3");
    expect(r.headers.get("Content-Type")).toBe("video/webm");
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(new Uint8Array([98, 99]));
  }
  for (const range of [
    "bytes=3-",
    "bytes=2-1",
    "bytes=-0",
    "bytes=-",
    "bytes=0-1,2-2",
  ]) {
    const r = await get(range);
    expect(r.status).toBe(416);
    expect(r.headers.get("Content-Range")).toBe("bytes */3");
  }
  await db
    .prepare("UPDATE sports_review_grants SET expires=0 WHERE id='court16'")
    .run();
  expect((await get("bytes=0-")).status).toBe(403);
});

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
import { playback } from "../src/sports-room-local";
import {
  sign,
  type RecordBody,
} from "../../../services/sports-data/qualification/assessment";
import { registry } from "../../../services/sports-data/twins/validation";
import { fingerprint } from "../../../services/sports-data/nfl-comparison";
import {
  profiles,
  network,
  brief,
  benchmark,
  stability,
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
for (const [i, sport] of (["NFL", "NBA"] as const).entries()) {
  const fixture = () => structuredClone(all[i]);
  it(`01 ${sport} future revision cannot replace a player observation`, async () => {
    const s = fixture(),
      before = await profiles(s),
      late = structuredClone(s.archive.packets[0]);
    late.revision++;
    late.ingested = stamp(25);
    late.segments[0].attack.yards = 100;
    s.archive.packets.push(late);
    expect(await profiles(s)).toEqual(before);
    expect(before.map((x) => x.n)).toEqual([12, 12]);
    s.archive.packets[0].segments[0].unit = "unknown";
    await expect(profiles(s)).rejects.toThrow();
  });
  it(`02 ${sport} historical changes use a different packet, no prior means no delta`, async () => {
    const s = fixture();
    expect((await stability(s))[0].prior).toBeTruthy();
    s.archive.packets = s.archive.packets.filter((x) => x.game.endsWith("-0"));
    expect((await stability(s))[0].changes.every((x) => x.delta === null)).toBe(
      true,
    );
  });
  it(`03 ${sport} each shared rival is excluded on both sides`, async () => {
    const n = await network(fixture());
    expect(n.exclusions).toHaveLength(1);
    const x = n.exclusions[0];
    expect(
      x.metrics.every(
        (m) =>
          m.rows.every((r) => r.rival !== x.rival) &&
          m.policy.omitted.length === 4,
      ),
    ).toBe(true);
  });
  it(`04 ${sport} counterfactual clock and archive replay`, async () => {
    const s = fixture(),
      a = await branch(s, 42);
    expect(a.paired.map((x) => x.offset)).toEqual([0, 4000, 8000, 12000]);
    expect(a).toEqual(await branch(s, 42));
    expect((await branch(s, 73)).digest).not.toBe(a.digest);
  });
  it(`06 ${sport} fixture minimum and target leakage`, async () => {
    const s = fixture(),
      r = await benchmark(s);
    expect(r.gate).toBe("ABSTAIN");
    expect(r.models.every((m) => m.shortfall === 1)).toBe(true);
    s.trials[0].game = s.game.id;
    await expect(benchmark(s)).rejects.toThrow();
  });
  it(`07 ${sport} tied ranks and missing outcomes remain distinct`, async () => {
    const s = fixture();
    for (const p of s.archive.packets)
      for (const x of p.segments) {
        x.attack.made = true;
        x.attack.yards = 24;
      }
    expect((await profiles(s)).map((p) => p.rank)).toEqual([1, 1]);
    const a = s.archive.packets[0].segments[0].attack;
    a.made = a.yards = null;
    expect((await profiles(s))[1].rank).toBeNull();
    const b = await brief(fixture());
    expect(answer(b, b.players[0].id, "Who wins?")).toContain("ABSTAIN");
  });
}
it("05 aliases cannot review their own model with a second key handle", async () => {
  const keys = (await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const alias = await crypto.subtle.importKey(
    "spki",
    await crypto.subtle.exportKey("spki", keys.publicKey),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"],
  );
  const reg = await researchRegister(
    DB,
    new Map([
      [registry.owner, keys.publicKey],
      ["alias", alias],
    ]),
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
  const head = await reg.append(await sign(model, keys.privateKey));
  await expect(
    reg.append(
      await sign(
        {
          ...model,
          kind: "review",
          owner: "alias",
          id: "review",
          payload: head.head!,
        },
        keys.privateKey,
      ),
    ),
  ).rejects.toThrow("Reviewer key reused");
});
it("08 binary range delivery is byte-exact and refuses an absent range", async () => {
  const bytes = new Uint8Array([255, 0, 223, 87]);
  const r = playback(bytes, "bytes=1-2");
  expect(r.status).toBe(206);
  expect([...new Uint8Array(await r.arrayBuffer())]).toEqual([0, 223]);
  expect(playback(bytes, "bytes=9-").status).toBe(416);
});
it("09 history is tenant scoped, stale briefs, unapproved clips and over-quota writes fail", async () => {
  const p: Principal = {
    customer: "a",
    subject: "analyst",
    role: "analyst",
    entitled: true,
    limit: 1,
    until: Date.now() + 60000,
    session: "room",
  };
  const origin = "http://localhost:4181",
    game = all[0].game.id,
    api = await workspaceApi(
      DB,
      all,
      origin,
      () => p,
      new Map([[game, new Uint8Array([1])]]),
    );
  const get = (path = "room", body?: unknown) =>
    api(
      new Request(
        `${origin}/api/sports/${path}?game=${game}`,
        body ? { method: "POST", body: JSON.stringify(body) } : {},
      ),
    );
  const { brief: b } = await (
    await get()
  ).json<{ brief: Awaited<ReturnType<typeof brief>> }>();
  const input = { player: b.players[0].id, text: "Compare players", id: b.id };
  expect((await get("reel")).status).toBe(404);
  expect((await get("room", { ...input, id: "old" })).status).toBe(409);
  expect((await get("room", input)).status).toBe(200);
  expect((await get("room", input)).status).toBe(429);
  p.customer = "b";
  expect(
    (await (await get()).json<{ history: unknown[] }>()).history,
  ).toHaveLength(0);
});

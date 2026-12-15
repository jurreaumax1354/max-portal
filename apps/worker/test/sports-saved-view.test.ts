import {
  applyD1Migrations,
  env,
  reset,
  type D1Migration,
} from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import { sources } from "./sports-studio.fixture";
import { provision, type Principal } from "../src/sports-twin-local";
import { workspaceApi } from "../src/sports-broadcast-local";
import { brief } from "../../../services/sports-data/qualification/brief";

const { DB, TEST_MIGRATIONS } = env as unknown as {
  DB: D1Database;
  TEST_MIGRATIONS: D1Migration[];
};
let fixtures: Awaited<ReturnType<typeof sources>>;
beforeAll(async () => {
  await reset();
  await applyD1Migrations(DB, TEST_MIGRATIONS);
  fixtures = await sources(DB);
  await provision(DB);
}, 30000);

for (const [index, sport] of ["NFL", "NBA"].entries()) {
  it(`${sport} restores an evidence-bound period and restriction across service reconstruction`, async () => {
    const source = fixtures[index];
    const snapshot = await brief(source);
    const principal: Principal = {
      customer: `customer-${sport}`,
      subject: "analyst",
      role: "analyst",
      session: "session",
      entitled: true,
      limit: 20,
      until: Date.now() + 60_000,
    };
    const origin = "http://localhost:4181";
    const open = () => workspaceApi(DB, fixtures, origin, () => principal);
    const view = {
      version: "investigation-view-v1",
      snapshot: snapshot.id,
      simulation: snapshot.simulation.digest,
      investigation: snapshot.investigation.id,
      periodOffset: snapshot.simulation.paired[2].offset,
      windowIndex: 1,
    };
    const body = {
      name: `saved-${sport}`,
      game: source.game.id,
      player: snapshot.players[0].id,
      seed: 42,
      digest: snapshot.source,
      view,
    };
    const call = (api: Awaited<ReturnType<typeof open>>, payload?: unknown) =>
      api(
        new Request(
          `${origin}/api/sports/investigations`,
          payload === undefined
            ? {}
            : {
                method: "POST",
                body: JSON.stringify(payload),
              },
        ),
      );
    const first = await open();
    expect(
      (await call(first, { ...body, view: { ...view, snapshot: "stale" } }))
        .status,
    ).toBe(409);
    expect(
      (await call(first, { ...body, view: { ...view, simulation: "changed" } }))
        .status,
    ).toBe(409);
    expect(
      (await call(first, { ...body, view: { ...view, windowIndex: 999 } }))
        .status,
    ).toBe(409);
    expect(
      (await call(first, { ...body, view: { ...view, periodOffset: 3 } }))
        .status,
    ).toBe(409);
    expect((await call(first, { ...body, seed: 73 })).status).toBe(400);
    const response = await call(first, body);
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      ...body,
      version: "case-v2",
      cutoff: snapshot.cutoff,
    });
    const reopened = await open();
    expect(await (await call(reopened)).json()).toContainEqual(
      expect.objectContaining({ ...body, version: "case-v2" }),
    );
    principal.customer = "another-customer";
    expect(await (await call(reopened)).json()).toEqual([]);
    principal.until = 0;
    expect((await call(reopened)).status).toBe(401);
  });
}

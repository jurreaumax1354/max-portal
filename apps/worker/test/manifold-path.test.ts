import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, expect, it } from "vitest";
import worker from "../src/index";
import type { Env } from "../src/types";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
});

async function path(root: string, target: string, authenticated = true) {
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request(
    "https://portal.test/api/manifold/path?" + new URLSearchParams({ root, target }),
    { headers: authenticated ? { Authorization: "Bearer synthetic-operator-token" } : {} },
  ), bindings, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}

it("connects Games to Institute through the Universe only for signed-in staff", async () => {
  const games = "division:max-games", institute = "division:max-institute";
  expect((await path(games, institute, false)).status).toBe(401);
  expect(await (await path(games, institute)).json()).toMatchObject({
    exists: true, path: [games, "ecosystem:max", institute],
  });
  expect((await path(games, "division:missing")).status).toBe(404);
});

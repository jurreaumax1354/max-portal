import {
  applyD1Migrations,
  createExecutionContext,
  env,
  waitOnExecutionContext,
} from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, expect, it } from "vitest";
import { sha256 } from "../../apps/worker/src/access";
import { randomToken } from "../../apps/worker/src/customer-auth";
import portalWorker from "../../apps/worker/src/index";
import marketplaceWorker from "../../apps/worker/src/marketplace-worker";
import type { Env } from "../../apps/worker/src/types";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const origin = "https://market.test";
const token = randomToken();
const customer = { Cookie: `max_session=${token}` };
const governor = { Authorization: "Bearer synthetic-test-token" };
const operator = { Authorization: "Bearer synthetic-operator-token" };

beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  await bindings.DB.batch([
    bindings.DB.prepare(
      "INSERT INTO customer_accounts(id,identity_subject,name) VALUES('buyer','test-subject','Synthetic buyer')",
    ),
    bindings.DB.prepare(
      "INSERT INTO customer_sessions(token_hash,customer_id,expires_at) VALUES(?,'buyer',?)",
    ).bind(await sha256(token), Date.now() + 600_000),
  ]);
});

async function portal(path: string, headers: HeadersInit) {
  const ctx = createExecutionContext();
  const response = await portalWorker.fetch(
    new Request(`https://portal.test${path}`, { headers }),
    bindings,
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return response;
}

function market(path: string, headers: HeadersInit) {
  return marketplaceWorker.fetch(new Request(origin + path, { headers }), {
    ...bindings,
    ALLOWED_ORIGINS: origin,
    MARKETPLACE_ORIGIN: origin,
  });
}

it("keeps customer sessions out of Portal operations and audits denials on the server", async () => {
  expect((await market("/api/account", customer)).status).toBe(200);
  for (const path of [
    "/portal/marketplace",
    "/api/session",
    "/api/marketplace/operations",
    "/api/marketplace/submissions",
    "/api/decisions",
  ]) {
    expect((await portal(path, {})).status, path).toBe(401);
    expect((await portal(path, customer)).status, path).toBe(401);
    expect((await market(path, customer)).status, path).toBe(404);
    const denied = await bindings.DB.prepare(
      "SELECT COUNT(*) AS total FROM access_audit WHERE resource=? AND status=401 AND actor='anonymous'",
    )
      .bind(path)
      .first<{ total: number }>();
    expect(denied?.total).toBeGreaterThanOrEqual(2);
  }
});

it("requires the staff role for submission review even when a valid customer session is present", async () => {
  const headers = { ...customer, ...operator };
  expect(await (await portal("/api/session", headers)).json()).toMatchObject({
    role: "Operator",
  });
  expect((await portal("/api/marketplace/submissions", headers)).status).toBe(
    403,
  );
  expect((await portal("/api/marketplace/submissions", governor)).status).toBe(
    200,
  );
  expect(await (await market("/api/account", headers)).json()).toEqual({
    id: "buyer",
    name: "Synthetic buyer",
  });
});

it("does not grant customer records to anonymous visitors or authenticated staff", async () => {
  expect((await portal("/api/session", governor)).status).toBe(200);
  for (const path of [
    "/api/account",
    "/api/orders",
    "/api/library",
    "/api/downloads",
  ]) {
    expect((await market(path, {})).status, path).toBe(401);
    expect((await market(path, governor)).status, path).toBe(401);
  }
});

it("rechecks customer session expiry on every protected read", async () => {
  expect((await market("/api/account", customer)).status).toBe(200);
  await bindings.DB.prepare(
    "UPDATE customer_sessions SET expires_at=? WHERE token_hash=?",
  )
    .bind(Date.now() - 1, await sha256(token))
    .run();
  for (const path of [
    "/api/account",
    "/api/orders",
    "/api/library",
    "/api/downloads",
  ]) {
    expect((await market(path, customer)).status, path).toBe(401);
  }
});

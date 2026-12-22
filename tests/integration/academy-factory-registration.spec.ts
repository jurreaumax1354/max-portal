import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, expect, it } from "vitest";
import worker from "../../apps/worker/src/index";
import marketplace from "../../apps/worker/src/marketplace-worker";
import type { Env } from "../../apps/worker/src/types";
import { academyFactoryRegistration } from "../../icvs/mii-readiness";
import { registerAcademyFactory } from "../../apps/worker/src/factory-registration";
import { signStaffJwt } from "../../apps/worker/src/staff-jwt";
import { factoryAuthorized } from "../../apps/worker/src/factory-authority";

const bindings = env as unknown as Env & { OTHER_DB: D1Database; TEST_MIGRATIONS: D1Migration[] };
const local = { ...bindings, ENV: "test", ENVIRONMENT: "test" };
const candidate = "max-academy-endgame-study";
const path = "/api/factory/academy-registration";
const governor = "synthetic-test-token";

beforeAll(async () => {
  await applyD1Migrations(local.DB, bindings.TEST_MIGRATIONS);
  await applyD1Migrations(bindings.OTHER_DB, bindings.TEST_MIGRATIONS);
});

async function send(request: Request, config = local) {
  const context = createExecutionContext();
  const response = await worker.fetch(request, config, context);
  await waitOnExecutionContext(context);
  return response;
}

function register(token = governor, origin = "http://localhost", body = "{}") {
  return new Request(origin + path, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body,
  });
}

it("registers the fixed Academy product once, without granting Factory execution or exposing private data", async () => {
  expect((await send(register(""))).status).toBe(401);
  expect((await send(register("synthetic-operator-token"))).status).toBe(403);
  expect((await send(register(governor, "https://portal.test"))).status).toBe(403);
  expect((await send(register(), { ...local, ENV: "production" })).status).toBe(403);
  expect((await send(register(governor, "http://localhost", '{"releaseAuthorised":true}'))).status).toBe(400);
  const simultaneous = await Promise.all([send(register()), send(register())]);
  expect(simultaneous.map(response => response.status).sort()).toEqual([200, 201]);
  const response = await simultaneous[0]!.json();
  expect(response).toMatchObject({ candidateId: candidate, productId: candidate, state: "registered", releaseAuthorised: false });
  expect(await simultaneous[1]!.json()).toEqual(response);
  const product = await local.DB.prepare("SELECT id,stage,status,division_id FROM products WHERE id=?").bind(candidate).first();
  expect(product).toEqual({ id: candidate, stage: "Idea", status: "Paused", division_id: "max-institute" });
  const audit = await local.DB.prepare("SELECT actor,details FROM security_audit WHERE id=?").bind(academyFactoryRegistration.auditId)
    .first<{ actor: string; details: string }>();
  expect(audit?.actor).toBe("governor");
  expect(JSON.parse(audit!.details)).toMatchObject({
    designation: { accountableOwner: "MAX Founder", releaseAuthority: "MAX Founder", legalOwnershipVerified: false },
    provenance: { lessonCommit: "d58e5d9e2bba5353543cfa973115b31d0554a14f", replayedSolutions: { mate: 4, stalemate: 1 } },
  });
  const runRequest = new Request(`http://localhost/api/factory/${candidate}/run`, { method: "POST", headers: { Authorization: `Bearer ${governor}` } });
  expect((await send(runRequest)).status).toBe(409);
  expect(await factoryAuthorized(local, candidate)).toBe(false);
  const actors = bindings.FACTORY_ACTOR!;
  expect((await actors.get(actors.idFromName(candidate)).fetch("https://factory.internal/run", {
    method: "POST", body: JSON.stringify({ productId: candidate }),
  })).status).toBe(403);
  const mii = await send(new Request("http://localhost/api/mii", { headers: { Authorization: `Bearer ${governor}` } }));
  expect(await mii.json()).toMatchObject({
    academyFactory: { state: "registered", productId: candidate, releaseAuthorised: false },
    academyQualification: { status: "HELD" }, priority: { lastVerifiedCommercialGates: 0 },
  });
  const customer = await marketplace.fetch(new Request(`https://portal.test/api/products/${candidate}`), local);
  expect(customer.status).toBe(404);
  expect(await customer.text()).not.toContain("MAX Founder");
  for (const table of ["factory_runs", "factory_outputs", "approvals", "marketplace_releases", "marketplace_listing_revisions", "marketplace_orders"]) {
    expect(await local.DB.prepare(`SELECT count(*) AS n FROM ${table}`).first("n"), table).toBe(0);
  }
  expect(await local.DB.prepare("SELECT count(*) AS n FROM security_audit WHERE resource=?").bind(candidate).first("n")).toBe(1);
});

it("rolls back the product if its issuing session is revoked before the audit is written", async () => {
  const config = { ...local, DB: bindings.OTHER_DB, STAFF_JWT_SECRET: "synthetic-only-factory-signing-secret-for-test" };
  const id = crypto.randomUUID();
  await config.DB.prepare("INSERT INTO staff_sessions(id,user_id,role,created_at,expires_at) VALUES(?,'governor','Governor',?,?)")
    .bind(id, Date.now(), Date.now() + 60000).run();
  const signed = await signStaffJwt(config, { userId: "governor", role: "Governor", sessionId: id, tokenId: crypto.randomUUID() });
  const request = register(signed);
  Object.defineProperty(request, "body", { get: () => new ReadableStream({
    async start(controller) {
      await config.DB.prepare("UPDATE staff_sessions SET revoked_at=? WHERE id=?").bind(Date.now(), id).run();
      controller.enqueue(new TextEncoder().encode("{}"));
      controller.close();
    },
  }) });
  expect((await registerAcademyFactory(request, config)).status).toBe(401);
  expect(await config.DB.prepare("SELECT id FROM products WHERE id=?").bind(candidate).first()).toBeNull();
  expect(await config.DB.prepare("SELECT id FROM security_audit WHERE resource=?").bind(candidate).first()).toBeNull();
});

it("preserves an unrelated product when the canonical ID already exists", async () => {
  await bindings.OTHER_DB.prepare("INSERT INTO products(id,name,description,stage) VALUES(?,'Existing','Do not replace','Idea')")
    .bind(candidate).run();
  const response = await send(register(), { ...local, DB: bindings.OTHER_DB });
  expect(response.status).toBe(409);
  expect(await bindings.OTHER_DB.prepare("SELECT name FROM products WHERE id=?").bind(candidate).first("name")).toBe("Existing");
  expect(await bindings.OTHER_DB.prepare("SELECT count(*) AS n FROM security_audit WHERE resource=?").bind(candidate).first("n")).toBe(0);
});

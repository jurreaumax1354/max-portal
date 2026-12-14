import portal from "../src/index";
import { customer } from "../src/customer-auth";
import { expect, it, vi } from "vitest";
import { signStaffJwt } from "../src/staff-jwt";
import { sha256 } from "../src/access";
import { researchRuntimeApi } from "../src/routes/research-runtime";
import marketplace from "../src/marketplace-worker";
import type { Env } from "../src/types";
import sample from "./private-inventory.example.json";

const path = "/api/runtime/private-inventory?owner=sample-domain";
async function fixture(source = sample, actor = "governor") {
  const writes: { sql: string; args: unknown[] }[] = [];
  let assignment: Record<string, unknown> | undefined;
  const tasks: Promise<unknown>[] = [];
  const db = {
    prepare(sql: string) {
      return {
        bind(...args: unknown[]) {
          return {
            async first() {
              if (sql.includes("FROM customer_sessions")) return {id:"customer:sample",name:"Synthetic"};
              if (sql.includes("FROM staff_sessions WHERE id=?") && sql.startsWith("SELECT user_id"))
                return { user_id: actor, role: "Governor", expires_at: Date.now() + 60000, revoked_at: null };
              if (sql.startsWith("SELECT a.id,") || sql.startsWith("SELECT reason FROM icv_assignments"))
                return assignment;
              if (sql.startsWith("SELECT default_icv_id")) return { default_icv_id: "research-icv" };
              if (sql.startsWith("SELECT id,role,status"))
                return { id: "research-icv", role: "research", status: "active" };
              if (sql.startsWith("UPDATE research_executions SET lease_expires_at")) return { id: args[2] };
              return null;
            },
            async run() {
              writes.push({ sql, args });
              if (sql.includes("INSERT INTO icv_assignments"))
                assignment = {
                  id: args[0],
                  workflow_id: args[1],
                  icv_id: args[2],
                  reason: args[7],
                  status: "assigned",
                };
              if (sql.includes("INSERT INTO research_acceptances")) assignment!.status = "accepted";
              return { meta: { changes: 1 } };
            },
          };
        },
      };
    },
    async batch(statements: { run: () => Promise<unknown> }[]) {
      return Promise.all(statements.map((s) => s.run()));
    },
  };
  const raw = JSON.stringify(source);
  const env = {
    DB: db,
    ENV: "test",
    STAFF_JWT_SECRET: crypto.randomUUID(),
    STAFF_CREDENTIALS: JSON.stringify([
      { id: "second", role: "Governor", tokenSha256: "a".repeat(64) },
      { id: "operator", role: "Operator", tokenSha256: await sha256("staff-operator") },
    ]),
    GOVERNOR_API_TOKEN: "test-opaque",
    RESEARCH_EXECUTION_MODE: "research",
    PRIVATE_INVENTORY: raw,
    PRIVATE_INVENTORY_GRANTS: JSON.stringify([
      {
        owner: sample.owner,
        executor: "research-icv",
        actor: "governor",
        snapshot: await sha256(raw),
        until: new Date(Date.now() + 60000).toISOString(),
      },
    ]),
  } as unknown as Env;
  const token = await signStaffJwt(env, {
    role: "Governor",
    userId: actor,
    sessionId: crypto.randomUUID(),
    tokenId: crypto.randomUUID(),
  });
  const call = async (url = path, body?: unknown, auth = token) =>
    (await researchRuntimeApi(
      new Request("https://portal.test" + url, {
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
          ...(auth ? { Authorization: "Bearer " + auth } : {}),
        },
        body: JSON.stringify(body),
      }),
      env,
      { waitUntil: (task: Promise<unknown>) => tasks.push(task) } as unknown as ExecutionContext,
    ))!;
  return { call, env, writes, tasks, token };
}
it("requires a live Governor session and matching owner grant even for discoverable resources", async () => {
  const { call, writes, env, token } = await fixture();
  for (const token of ["", "customer-session", "node-discovery"])
    expect((await call(path, undefined, token)).status).toBe(401);
  expect((await call(path, undefined, "test-opaque")).status).toBe(403);
  expect((await call("/api/runtime/private-inventory?owner=other")).status).toBe(403);
  expect(writes[0]?.args[1]).toBe("inventory_denied");
  expect((await call(path, undefined, "staff-operator")).status).toBe(403);
  expect((await (await fixture(sample, "second")).call()).status).toBe(403);
  const response = await marketplace.fetch(
    new Request("https://store.test" + path, { headers: { Authorization: "Bearer " + token } }),
    env,
  );
  expect(response.status).toBe(404);
  expect(writes).toHaveLength(1);
});
it("projects only export fields, audits access, filters before pagination and bounds the page", async () => {
  const source = structuredClone(sample);
  Object.assign(source.assets[0]!, {
    customer_id: "private-customer",
    email: "hidden@example.invalid",
    content_base64: "private-bytes",
  });
  const { call, writes } = await fixture(source);
  const response = await call(path + "&lifecycle=ready&limit=1");
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const page = await response.json();
  expect(page).toMatchObject({
    nextOffset: 1,
    assets: [
      {
        id: "sample-a",
        ownership: { integrity: "MATCH", status: "UNVERIFIED" },
        distribution: { channels: ["marketplace"], status: "UNVERIFIED" },
      },
    ],
  });
  expect(JSON.stringify(page)).not.toMatch(/private-customer|hidden@|private-bytes|governor/);
  expect(writes[0]?.args[1]).toBe("inventory_retrieved");
  expect(await (await call(path + "&lifecycle=ready&limit=1&offset=1")).json()).toMatchObject({
    nextOffset: null,
    assets: [{ id: "sample-c", ownership: { status: "UNKNOWN" }, distribution: { status: "UNKNOWN" } }],
  });
  for (const q of ["limit=21", "offset=-1", "limit=0", "limit=1&limit=2"])
    expect((await call(path + "&" + q)).status).toBe(400);
});
it("invalidates altered grants and primary records, flags expiry, rejects broken provenance", async () => {
  const source = structuredClone(sample);
  source.assets[0]!.distribution!.channels = ["other"];
  const { call, env } = await fixture(source);
  const { assets } = await (await call()).json<{ assets: unknown[] }>();
  expect(assets[0]).toMatchObject({ distribution: { status: "UNVERIFIED" } });
  expect(assets[0]).not.toHaveProperty("distribution.channels");
  expect(assets[1]).toMatchObject({ distribution: { status: "EXPIRED" } });
  env.PRIVATE_INVENTORY += " ";
  expect((await call()).status).toBe(503);
  source.assets[0]!.provenance.ref = "swapped";
  expect((await (await fixture(source)).call()).status).toBe(503);
});
it("binds a resolved assignment to one page; creation and acceptance cannot dispatch; verifies approval, readiness and results", async () => {
  const { call, env, writes, tasks } = await fixture();
  const { scope } = await (await call()).json<{ scope: { pageSha256: string } }>();
  const body = { workflowId: "wf", icvId: "research-icv", discovery: scope };
  expect((await call("/api/assignments", { ...body, discovery: { ...scope, offset: 1 } })).status).toBe(409);
  const created = await call("/api/assignments", body);
  expect(created.status).toBe(201);
  const { assignmentId } = await created.json<{ assignmentId: string }>();
  const execute = `/api/runtime/assignments/${assignmentId}/execute`;
  expect((await call(execute, {})).status).toBe(409);
  expect((await call(`/api/assignments/${assignmentId}/accept`, {})).status).toBe(200);
  expect((await call(execute, {})).status).toBe(403);
  expect((await call(execute, { approveInventorySha256: scope.pageSha256 })).status).toBe(503);
  expect((await call(execute, { approveInventorySha256: "0".repeat(64) })).status).toBe(403);
  expect((await call(`/api/runtime/assignments/${assignmentId}/result`, { summary: "manual" })).status).toBe(403);
  expect(tasks).toHaveLength(0);
  expect(writes.some((w) => w.sql.includes("INSERT INTO research_executions"))).toBe(false);
  const fetch = vi.fn(async (url: string) =>
    Response.json(
      url.endsWith("/ready")
        ? { ready: true, icvId: "research-icv", capability: "asset-discovery-v1" }
        : { pageSha256: scope.pageSha256, rankedIds: ["sample-a"], publicationApproved: true },
    ),
  );
  env.PRIVATE_RESEARCH_EXECUTOR = { fetch } as unknown as Fetcher;
  expect((await call(execute, { approveInventorySha256: scope.pageSha256 })).status).toBe(200);
  await Promise.all(tasks);
  expect(fetch).toHaveBeenCalledTimes(2);
  const approval = writes.find((w) => w.sql.includes("execution_authorized"));
  expect(approval).toBeDefined();
  const result = writes.find((w) => w.sql.includes("INSERT INTO workflow_results"));
  expect(JSON.parse(String(result?.args[6]))).toMatchObject({
    approvalRef: approval?.args[2],
    publicationApproved: false,
    rightsReviewRequired: true,
    recommendations: [{ assetId: "sample-a", provenance: "provenance-sample-a" }],
  });
});
it("requires explicit owner consent for research and fails closed on grant expiry or failed audit", async () => {
  const { env, call } = await fixture();
  const [grant] = JSON.parse(env.PRIVATE_INVENTORY_GRANTS!);
  delete grant.executor;
  env.PRIVATE_INVENTORY_GRANTS = JSON.stringify([grant]);
  const { scope } = await (await call()).json<{ scope: unknown }>();
  expect(
    (await call("/api/assignments", { workflowId: "wf", icvId: "research-icv", discovery: scope })).status,
  ).toBe(403);
  env.PRIVATE_INVENTORY_GRANTS = JSON.stringify([{ ...grant, until: "2000-01-01T00:00:00.000Z" }]);
  expect((await call()).status).toBe(403);
  env.PRIVATE_INVENTORY_GRANTS = JSON.stringify([grant]);
  const prepare = env.DB.prepare.bind(env.DB);
  env.DB.prepare = (sql: string) => {
    if (sql.includes("security_audit")) throw Error("unavailable");
    return prepare(sql);
  };
  expect((await call()).status).toBe(503);
});
it('keeps a recognized Marketplace customer cookie outside the Portal staff boundary', async () => {
  const { env, token, tasks } = await fixture();
  const ctx = { waitUntil: (task: Promise<unknown>) => tasks.push(task) } as unknown as ExecutionContext;
  const url = 'https://portal.test' + path;
  const request = new Request(url, { headers: { Cookie: 'max_session=' + 'a'.repeat(64) } });
  expect(await customer(request, env)).toMatchObject({ id: 'customer:sample' });
  expect((await portal.fetch(request, env, ctx)).status).toBe(401);
  const staff = new Request(url, { headers: { Authorization: 'Bearer ' + token } });
  expect((await portal.fetch(staff, env, ctx)).status).toBe(200);
  await Promise.all(tasks);
});

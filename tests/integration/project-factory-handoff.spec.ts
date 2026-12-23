import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, describe, expect, it, vi } from "vitest";
import worker from "../../apps/worker/src/index";
import { sha256 } from "../../apps/worker/src/access";
import type { Env } from "../../apps/worker/src/types";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[]; TEST_ROLLBACKS: Record<string, string> };
const executor = { fetch: async (_url: string, init: RequestInit) => {
  const b = JSON.parse(init.body as string) as Record<string, unknown>;
  return Response.json({ projectId: b.projectId, stepId: b.stepId, assignmentId: b.assignmentId, icvId: b.icvId, summary: "Synthetic design for review", payload: { text: "Draft" } });
} } as unknown as Fetcher;
const runtime = { ...bindings, ENV: "test", ENVIRONMENT: "test", PROJECT_ICV_EXECUTOR: executor };
let otherRuntime: Env;
const plan = { name: "Selene prototype", module: "max-games", steps: [{ key: "analysis", name: "Analyse the proposed concept", capability: "analysis", dependsOn: [] }] };
const brief = { name: "Selene prototype", description: "A fictional interactive narrative for supervised development." };
type Project = { id: string; status: string; steps: Array<{ id: string; status: string }>; factoryHandoff: { productId: string } | null; events: Array<{ eventType: string }> };
async function call(path: string, body?: unknown, key = crypto.randomUUID(), configured: Env = runtime, token = "synthetic-test-token") {
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request(`https://portal.test${path}`, body === undefined ? { headers: { Authorization: `Bearer ${token}` } } : {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "Idempotency-Key": key }, body: JSON.stringify(body),
  }), configured, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}
async function createProject(): Promise<Project> { const r = await call("/api/projects", plan); expect(r.status).toBe(201); return r.json() as Promise<Project>; }
async function completeProject(project: Project) {
  expect((await call(`/api/projects/${project.id}/start`, {})).status).toBe(202);
  const detail = await (await call(`/api/projects/${project.id}`)).json() as Project;
  expect(detail.steps[0]?.status).toBe("review");
  expect((await call(`/api/projects/${project.id}/steps/${detail.steps[0]!.id}/review`, { reason: "Draft reviewed" })).status).toBe(200);
  expect((await call(`/api/projects/${project.id}/review`, { reason: "Project reviewed" })).status).toBe(200);
}
beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  const now = new Date().toISOString();
  await bindings.DB.prepare("INSERT INTO icv_registry(id,name,role,domain,status,supervisor,updated_by,created_at,updated_at) VALUES('analysis-icv','Analysis ICV','analysis','global','inactive','governor','governor',?,?)").bind(now, now).run();
  await bindings.DB.prepare("UPDATE icv_registry SET status='active' WHERE id='analysis-icv'").run();
  otherRuntime = { ...runtime, STAFF_CREDENTIALS: JSON.stringify([{ id: "second-governor", role: "Governor", tokenSha256: await sha256("second-governor-token") }]) };
});
describe("reviewed project factory handoff", () => {
  it("requires the owner, final approval and Governor access", async () => {
    const project = await createProject();
    expect((await call(`/api/projects/${project.id}/factory-handoff`, brief)).status).toBe(409);
    expect((await call(`/api/projects/${project.id}/factory-handoff`, brief, crypto.randomUUID(), runtime, "synthetic-operator-token")).status).toBe(403);
    await completeProject(project);
    expect((await call(`/api/projects/${project.id}/factory-handoff`, brief, crypto.randomUUID(), otherRuntime, "second-governor-token")).status).toBe(409);
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM project_factory_handoffs WHERE project_id=?").bind(project.id).first()).toEqual({ n: 0 });
  });
  it.each(["final", "step"])("rolls back intake after disputed %s review", async (level) => {
    const project = await createProject();
    await completeProject(project);
    const count = () => bindings.DB.prepare("SELECT count(*) AS n FROM products").first();
    const before = await count();
    await bindings.DB.prepare(`UPDATE orchestration_events SET actor='unrelated'
      WHERE project_id=? AND event_type='review_recorded' AND (step_id IS NULL)=?`)
      .bind(project.id, Number(level === "final")).run();
    expect((await call(`/api/projects/${project.id}/factory-handoff`, brief)).status).toBe(409);
    expect(await count()).toEqual(before);
  });
  it("atomically links one factory intake and replays concurrent requests", async () => {
    const project = await createProject(); await completeProject(project);
    const path = `/api/projects/${project.id}/factory-handoff`, key = crypto.randomUUID();
    const responses = await Promise.all([call(path, brief, key), call(path, brief, key)]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 201]);
    const bodies = await Promise.all(responses.map((r) => r.json() as Promise<{ productId: string; replayed: boolean }>));
    expect(bodies[0]!.productId).toBe(bodies[1]!.productId);
    expect(bodies.map((b) => b.replayed).sort()).toEqual([false, true]);
    expect((await call(path, { ...brief, name: "Different" }, key)).status).toBe(409);
    expect((await call(path, brief, crypto.randomUUID())).status).toBe(409);
    const detail = await (await call(`/api/projects/${project.id}`)).json() as Project;
    expect(detail.factoryHandoff?.productId).toBe(bodies[0]!.productId);
    expect(detail.events.map((e) => e.eventType)).toContain("factory_handoff");
    expect(await bindings.DB.prepare("SELECT name,description,division_id FROM products WHERE id=?").bind(bodies[0]!.productId).first()).toEqual({ name: brief.name, description: brief.description, division_id: "max-games" });
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM project_factory_handoffs WHERE project_id=?").bind(project.id).first()).toEqual({ n: 1 });
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0040_project_factory_handoff"]!)).rejects.toThrow();
  });
  it("rejects invalid briefs and unavailable factory without writing records", async () => {
    const project = await createProject(); await completeProject(project);
    const path = `/api/projects/${project.id}/factory-handoff`;
    expect((await call(path, { name: "x", description: "short" })).status).toBe(400);
    expect((await call(path, brief, crypto.randomUUID(), { ...runtime, FACTORY_ACTOR: undefined })).status).toBe(503);
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM project_factory_handoffs WHERE project_id=?").bind(project.id).first()).toEqual({ n: 0 });
  });
  it("preserves the committed receipt if the post-intake diagnostic cannot be saved", async () => {
    const project = await createProject();
    await completeProject(project);
    const path = `/api/projects/${project.id}/factory-handoff`, key = crypto.randomUUID();
    const fetch = vi.fn(async () => new Response(null, { status: 503 }));
    const factory = { idFromName: (id: string) => id, get: () => ({ fetch }) } as unknown as DurableObjectNamespace;
    const db = new Proxy(bindings.DB, {
      get(target, key) {
        if (key === "prepare") return (sql: string) => {
          if (sql.includes("'factory_activation_issue'")) throw new Error("Synthetic journal outage");
          return target.prepare(sql);
        };
        const value = Reflect.get(target, key);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const first = await call(path, brief, key, { ...runtime, DB: db, FACTORY_ACTOR: factory });
      expect(first.status).toBe(201);
      const receipt = await first.json<{ productId: string }>();
      expect(log).toHaveBeenCalledWith("Project factory diagnostic unavailable", {
        projectId: project.id, productId: receipt.productId,
      });
      const replay = await call(path, brief, key, { ...runtime, FACTORY_ACTOR: factory });
      expect(replay.status).toBe(200);
      expect(await replay.json()).toMatchObject({ productId: receipt.productId, replayed: true });
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally { log.mockRestore(); }
  });
  it.each(["refused", "outcome unknown"])("keeps a single intake when activation is %s", async (outcome) => {
    const project = await createProject();
    await completeProject(project);
    const fetch = vi.fn(async () => {
      if (outcome === "refused") return new Response("Synthetic private actor detail", { status: 403 });
      throw new Error("Synthetic lost acknowledgement");
    });
    const factory = { idFromName: (id: string) => id, get: () => ({ fetch }) } as unknown as DurableObjectNamespace;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const path = `/api/projects/${project.id}/factory-handoff`, key = crypto.randomUUID();
      const configured = { ...runtime, FACTORY_ACTOR: factory };
      const first = await call(path, brief, key, configured);
      expect(first.status).toBe(201);
      const receipt = await first.json<{ productId: string }>();
      const replay = await call(path, brief, key, configured);
      expect(replay.status).toBe(200);
      expect(await replay.json()).toEqual({ projectId: project.id, productId: receipt.productId, replayed: true });
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(log.mock.calls).toEqual([[`Project factory activation ${outcome}`, {
        projectId: project.id, productId: receipt.productId, ...(outcome === "refused" ? { status: 403 } : {}),
      }]]);
      expect(await bindings.DB.prepare("SELECT stage FROM products WHERE id=?").bind(receipt.productId).first()).toEqual({ stage: "Idea" });
      const detail = await (await call(`/api/projects/${project.id}`)).json<Project>();
      expect(detail.status).toBe("completed");
      expect(detail.factoryHandoff?.productId).toBe(receipt.productId);
      expect(detail.events.filter(event => event.eventType === "factory_handoff")).toHaveLength(1);
      const issues = detail.events.filter(event => event.eventType === "factory_activation_issue");
      expect(issues).toHaveLength(1);
      expect(issues[0]).toMatchObject({ actor: "governor", stepId: null, details: {
        productId: receipt.productId, outcome: outcome === "refused" ? "refused" : "unknown",
      } });
      expect(JSON.stringify(issues)).not.toMatch(/Synthetic private|lost acknowledgement/);
    } finally { log.mockRestore(); }
  });
});

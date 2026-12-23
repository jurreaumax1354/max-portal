import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, expect, it } from "vitest";
import qualification from "../../tools/beemax-wp003/worker";
import schema from "../../tools/beemax-wp003/schema.sql?raw";
import { replay, taskFor, type Evidence } from "../../tools/beemax-wp003/replay";
import { resolveHost, type LocalEnv, type Plan } from "../../tools/beemax-wp003/host";

const bindings = env as unknown as LocalEnv & { TEST_MIGRATIONS: D1Migration[]; TEST_RUNTIME_SEED: string };
const fixture = { ...bindings, ENV:"wp003-local", ENVIRONMENT:"wp003-local",
  WP003_LOCAL:"synthetic-crates-v1", WP003_HOST:"enabled", STAFF_JWT_SECRET:"wp003-fixture-signing-key-not-for-production",
  PROJECT_ICV_EMBEDDED_ENABLED:"false", RESEARCH_SOURCE_EMBEDDED_ENABLED:"false" };
beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  await bindings.DB.exec(bindings.TEST_RUNTIME_SEED);
  await bindings.DB.prepare(schema).run();
  await bindings.DB.prepare("UPDATE icv_registry SET status='active',updated_by='governor' WHERE id='analysis-icv'").run();
});

async function call(path: string, token?: string, body?: unknown, overrides: Partial<LocalEnv> = {}, key = crypto.randomUUID()) {
  const ctx = createExecutionContext();
  const response = await qualification.fetch(new Request("https://fixture.test" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { ...(token ? { Authorization:"Bearer " + token } : {}), "Idempotency-Key":key, "Content-Type":"application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), { ...fixture, ...overrides }, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}
async function login(credential = "synthetic-test-token") {
  const response = await call("/api/auth/login",undefined,{ credential });
  expect(response.status).toBe(200);
  return (await response.json() as { accessToken:string }).accessToken;
}
async function propose(token: string, a: number, b: number) {
  const c = await call("/api/bemax/conversations",token,{ title:"Crate trial" });
  expect(c.status).toBe(201);
  const { id: conversationId } = await c.json() as { id:string };
  const key = crypto.randomUUID();
  const body = { conversationId, message:`How many crates do I have if I add ${a} and ${b}?` };
  const reply = await call("/api/bemax/chat",token,body,{},key);
  expect(reply.status,await reply.clone().text()).toBe(200);
  expect(await reply.json()).toMatchObject({ response:expect.stringContaining(`${a} and ${b}`) });
  expect((await call("/api/bemax/chat",token,body,{},key)).status).toBe(200);
  const path = "/api/local-beemax-wp003/" + conversationId;
  const plans = await (await call(path,token)).json() as { id:string; state:string }[];
  expect(plans).toHaveLength(1);
  expect(plans[0]?.state).toBe("proposed");
  return { path, conversationId, id:plans[0]!.id };
}

it("links a natural request, scoped confirmation, ICV result and verified response in one conversation", async () => {
  const owner = await login();
  const plan = await propose(owner,17,28);
  expect(await bindings.DB.prepare("SELECT COUNT(*) n FROM orchestration_projects WHERE module='wp003-fixture'").first("n")).toBe(0);
  const other = await login("synthetic-second-governor-token");
  const operator = await login("synthetic-operator-token");
  const decision = { action:"confirm",id:plan.id };
  expect((await call(plan.path,"synthetic-test-token",decision)).status).toBe(401);
  expect((await call(plan.path,operator,decision)).status).toBe(403);
  expect((await call(plan.path,other,decision)).status).toBe(404);
  expect((await call(plan.path,owner,{ ...decision, projectId:"injected-scope" })).status).toBe(400);
  expect((await call("/execute",owner,{ projectId:"injected-scope" })).status).toBe(404);
  const unrelated = await (await call("/api/bemax/conversations",owner,{ title:"Unrelated" })).json() as { id:string };
  expect((await call("/api/local-beemax-wp003/" + unrelated.id,owner,decision)).status).toBe(404);
  expect((await call("/api/bemax/chat",owner,{
    conversationId:plan.conversationId,message:"Actually, change the first group.",
  })).status).toBe(422);
  expect((await call(plan.path,await login(),decision)).status).toBe(409);
  const approvals = await Promise.all([call(plan.path,owner,decision),call(plan.path,owner,decision)]);
  expect(approvals.map(r => r.status).sort()).toEqual([202,409]);

  // Fresh session of the same owner can read evidence, never repeat the old decision.
  const reader = await login();
  const rows = await (await call(plan.path,reader)).json() as Array<{ state:string; evidence:Evidence; message:string }>;
  expect(rows).toMatchObject([{ state:"verified", message:expect.stringContaining("45 crates") }]);
  const evidence = rows[0]!.evidence;
  expect(replay(evidence)).toBe(45);
  expect(evidence.proposal.conversationId).toBe(plan.conversationId);
  expect(await bindings.DB.prepare("SELECT COUNT(*) n FROM project_icv_operations WHERE step_id=?").bind(evidence.assignment.stepId).first("n")).toBe(1);
  const conversation = await (await call(`/api/bemax/conversations/${plan.conversationId}/messages`,reader)).json();
  expect(conversation).toMatchObject([{ role:"user" },{ role:"assistant" },{
    role:"assistant",content:expect.stringContaining("Replay matched the stored result"),
    metadata:{ resultId:evidence.result.id,eventId:evidence.stored.eventId },
  }]);
  const altered = structuredClone(evidence);
  altered.result.payload.text = altered.receipt.response.payload.text = "46";
  expect(() => replay(altered)).toThrow("Replay did not match");
  expect(() => replay({ ...evidence, stored:{ ...evidence.stored, eventId:"" } })).toThrow("lineage");

  const storedPlan = await bindings.DB.prepare("SELECT * FROM wp003_plans WHERE id=?").bind(plan.id).first<Plan>();
  expect(storedPlan).toBeTruthy();
  const approval = new Request("https://fixture.test" + plan.path, { headers:{ Authorization:"Bearer " + owner } });
  const bound = resolveHost(fixture, approval, storedPlan!, createExecutionContext())!;
  const assignment = evidence.assignment;
  const send = (task: string, projectId = assignment.projectId) => bound.fetch("https://project-icv.internal/execute", {
    method:"POST", headers:{ "Idempotency-Key":assignment.stepId },
    body:JSON.stringify({ projectId, stepId:assignment.stepId,
      workflowId:assignment.workflowId, assignmentId:assignment.id, icvId:assignment.icvId,
      capability:"analysis", task, reviewedInputs:[] }),
  });
  expect((await send(taskFor(17,29))).status).toBe(403);
  expect((await send(taskFor(17,28),crypto.randomUUID())).status).toBe(403);
  expect((await send(taskFor(17,28))).status).toBe(403); // No live lease after the result was stored.

});

it("keeps rejected, cancelled, and unconfigured requests from creating a project", async () => {
  const owner = await login();
  const before = await bindings.DB.prepare("SELECT COUNT(*) n FROM orchestration_projects").first("n");
  for (const action of ["reject","cancel","confirm"]) {
    const plan = await propose(owner,6,9);
    const response = await call(plan.path,owner,{ action,id:plan.id }, action === "confirm" ? { WP003_HOST:"disabled" } : {});
    expect(response.status).toBe(action === "confirm" ? 503 : 200);
    expect(await response.json()).toMatchObject({ state:action === "confirm" ? "blocked" : action === "reject" ? "rejected" : "cancelled", evidence:null });
    expect((await call(plan.path,owner,{ action:"confirm",id:plan.id })).status).toBe(409);
  }
  expect(await bindings.DB.prepare("SELECT COUNT(*) n FROM orchestration_projects").first("n")).toBe(before);
  const host = await call("/api/icvs",owner);
  expect(host.status).toBe(503);
  expect(await host.json()).toMatchObject({ status:"UNCONFIGURED" });
  expect((await call("/wp003-health",undefined,undefined,{ ENV:"production" })).status).toBe(503);
});

it("refuses execution for an inactive unit and never publishes a success", async () => {
  const owner = await login();
  const plan = await propose(owner,2,8);
  await bindings.DB.prepare("UPDATE icv_registry SET status='suspended',updated_by='governor' WHERE id='analysis-icv'").run();
  try {
    expect((await call(plan.path,owner,{ action:"confirm",id:plan.id })).status).toBe(202);
    const state = await (await call(plan.path,owner)).json();
    expect(state).toMatchObject([{ state:"failed", evidence:null, message:expect.stringContaining("Governor start authorization") }]);
    const history = await (await call(`/api/bemax/conversations/${plan.conversationId}/messages`,owner)).json();
    expect(history).toHaveLength(2);
  } finally {
    await bindings.DB.prepare("UPDATE icv_registry SET status='active',updated_by='governor' WHERE id='analysis-icv'").run();
  }
});

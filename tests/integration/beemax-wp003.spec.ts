import { readDestination } from "../../contracts/local-checkpoint";
import validation from "../../tools/beemax-wp003/validation.sql?raw";
import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, expect, it } from "vitest";
import qualification from "../../tools/beemax-wp003/worker";
import schema from "../../tools/beemax-wp003/schema.sql?raw";
import { replay, taskFor, type Evidence } from "../../tools/beemax-wp003/replay";
import { resolveHost, type LocalEnv, type Plan } from "../../tools/beemax-wp003/host";

const bindings = env as unknown as LocalEnv & { TEST_MIGRATIONS: D1Migration[]; TEST_RUNTIME_SEED: string };
// Isolate-local test double; supervisor storage has a separate process test.
const archive=new Map<string,string>();
const CUSTODY={async fetch(url:string,init:RequestInit){
  if(init.method==="POST"){
    if(archive.has(url)) return new Response(null,{status:409});
    archive.set(url,String(init.body));
  }
  return new Response(archive.get(url));
}} as unknown as Fetcher;
const fixture = { CUSTODY, ...bindings, ENV:"wp003-local", ENVIRONMENT:"wp003-local",
  WP003_LOCAL:"synthetic-crates-v1", WP003_HOST:"enabled", STAFF_JWT_SECRET:"wp003-fixture-signing-key-not-for-production",
  PROJECT_ICV_EMBEDDED_ENABLED:"false", RESEARCH_SOURCE_EMBEDDED_ENABLED:"false" };
beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  await bindings.DB.exec(bindings.TEST_RUNTIME_SEED);
  await bindings.DB.prepare("CREATE TABLE wp005_pages(owner TEXT PRIMARY KEY,proposal TEXT NOT NULL,active TEXT NOT NULL)").run();
  await bindings.DB.prepare(schema).run();
  await bindings.DB.prepare(validation).run();
  await bindings.DB.prepare("UPDATE icv_registry SET status='active',updated_by='governor' WHERE id IN ('analysis-icv','review-icv','writer-icv')").run();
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
  const detail = "/api/projects/" + evidence.assignment.projectId;
  expect((await call(detail)).status).toBe(401);
  expect((await call(detail, other)).status).toBe(404);
  expect((await call(detail + "/start", reader, {})).status).toBe(404);
  expect(await (await call(detail, reader)).json()).toMatchObject({
    id: evidence.assignment.projectId, steps: [{ id: evidence.assignment.stepId }],
  });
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

// Model a single signed-in Governor opening multiple local threads.
let rectangleSession: Promise<string> | undefined;
const governor = () => rectangleSession ??= login();

async function rectangle(owner: string, report=false) {
  const { id:conversationId } = await (await call("/api/bemax/conversations",owner,{title:"Rectangle"})).json() as {id:string};
  const response = await call("/api/bemax/chat",owner,{conversationId,message:report?"Write a report on the area of a 9 by 13 metre rectangle.":"What's the area of a 9 by 13 metre rectangle?"});
  expect(await response.json()).toMatchObject({response:expect.stringContaining("9 by 13")});
  const path = "/api/local-beemax-wp003/"+conversationId;
  const read = async () => (await (await call(path,owner)).json() as Array<{id:string;handoff:string;state:string;evidence:Evidence}>)[0]!;
  const {id} = await read();
  return {read,id,path,decide:(action:string,resultId?:string)=>call(path,owner,{id,action,resultId})};
}

it("requires two scoped decisions and links the reviewed parent to the check",async()=>{
  const trial = await rectangle(await governor());
  expect((await trial.decide("handoff","unknown")).status).toBe(409);
  expect((await trial.decide("confirm")).status).toBe(202);
  const pending = await trial.read();
  expect(pending).toMatchObject({state:"handoff",message:expect.stringContaining("117")});
  expect((await trial.decide("confirm")).status).toBe(409);
  expect((await trial.decide("handoff","wrong")).status).toBe(409);
  expect((await trial.decide("handoff",pending.handoff)).status).toBe(202);
  expect((await trial.decide("handoff",pending.handoff)).status).toBe(409);
  const final = await trial.read();
  expect(final).toMatchObject({state:"verified",evidence:{assignment:{icvId:"review-icv"},parent:{result:{id:pending.handoff}}}});
  expect(replay(final.evidence)).toBe(117);
  const bad=structuredClone(final.evidence);
  bad.parent!.result.payload.text="118";
  expect(()=>replay(bad)).toThrow();
});

it("refuses expired and interrupted proposals and abstains on missing intermediate evidence",async()=>{
  const owner=await governor();
  const a=await rectangle(owner);
  await fixture.DB.prepare("UPDATE wp003_plans SET expires_at=0 WHERE id=?").bind(a.id).run();
  expect((await a.decide("confirm")).status).toBe(409);
  const b=await rectangle(owner);
  await fixture.DB.prepare("UPDATE wp003_plans SET state='executing' WHERE id=?").bind(b.id).run();
  expect((await b.decide("confirm")).status).toBe(409);
  const c=await rectangle(owner);
  await c.decide("confirm");
  const {handoff}=await c.read();
  await fixture.DB.prepare("DELETE FROM wp004_validation WHERE proposal=?").bind(c.id).run();
  await c.decide("handoff",handoff);
  expect(await c.read()).toMatchObject({state:"failed",evidence:null});
});

it("refuses evidence substituted from another owned conversation",async()=>{
  const token=await governor();
  const a=await rectangle(token);
  const b=await rectangle(token);
  for (const t of [a,b]) await t.decide("confirm");
  await fixture.DB.prepare("UPDATE wp003_plans SET evidence=(SELECT evidence FROM wp003_plans WHERE id=?) WHERE id=?").bind(a.id,b.id).run();
  expect((await call(b.path,token)).status).toBe(503);
  expect((await b.decide("handoff",(await a.read()).handoff)).status).toBe(202);
  expect(await b.read()).toMatchObject({state:"failed",evidence:null});
});

it("fails closed when Review loses its registration before handoff",async()=>{
  const trial=await rectangle(await governor());
  await trial.decide("confirm");
  const {handoff}=await trial.read();
  expect(handoff).toBeTruthy();
  await fixture.DB.prepare("UPDATE icv_registry SET status='suspended',updated_by='governor' WHERE id='review-icv'").run();
  try {
    await trial.decide("handoff",handoff);
    expect(await trial.read()).toMatchObject({state:"failed",evidence:null});
    const count=await fixture.DB.prepare("SELECT COUNT(*) n FROM wp004_validation WHERE proposal=? AND scope='review'").bind(trial.id).first("n");
    expect(count).toBe(0);
  } finally {
    await fixture.DB.prepare("UPDATE icv_registry SET status='active',updated_by='governor' WHERE id='review-icv'").run();
  }
});

it("requires distinct approvals for Review and Writer and refuses a caller-selected tool",async()=>{
  const token=await governor();
  const t=await rectangle(token,true);
  await t.decide("confirm");
  const first=await t.read();
  expect(first.state).toBe("handoff");
  for (const extra of [{recipient:"writer-icv"},{tool:"outside"}])
    expect((await call(t.path,token,{action:"handoff",id:t.id,resultId:first.handoff,...extra})).status).toBe(400);
  await t.decide("handoff",first.handoff);
  const review=await t.read();
  expect(review).toMatchObject({state:"handoff",recipient:"Writer"});
  expect((await t.decide("handoff",first.handoff)).status).toBe(409);
  await t.decide("handoff",review.handoff);
  const end=await t.read();
  expect(end).toMatchObject({state:"verified",evidence:{assignment:{icvId:"writer-icv"}}});
  expect(replay(end.evidence)).toBe(117);
});

it("refuses active permission removal and lease revocation before persistence",async()=>{
  const token=await governor();
  for(const kind of ["permission","lease"]){
    const t=await rectangle(token);
    let reached=false;
    const BARRIER={async fetch(url:string){
      if(url.endsWith("/computed")){
        reached=true;
        await fixture.DB.prepare(kind==="permission"?
          "UPDATE icv_registry SET permissions='[]' WHERE id='analysis-icv'":
          "UPDATE orchestration_steps SET lease_expires_at='2000-01-01' WHERE status='running'").run();
      }
      return new Response("ok");
    }} as unknown as Fetcher;
    try {
      await call(t.path,token,{action:"confirm",id:t.id},{BARRIER});
      expect(reached).toBe(true);
      expect(await t.read()).toMatchObject({state:"failed",evidence:null});
    } finally {
      await fixture.DB.prepare(`UPDATE icv_registry SET permissions='["read"]' WHERE id='analysis-icv'`).run();
    }
  }
});

it("keeps Portal home separate from exact last checkpoint across threads and earlier visits",async()=>{
  const token=await governor();
  const where=(body:unknown)=>call("/api/local-checkpoint",token,body);
  expect(await (await where({command:"OPEN PORTAL"})).json()).toEqual({href:"/"});
  expect((await where({page:"missing"})).status).toBe(404);
  const first=await propose(token,18,21);
  const second=await propose(token,30,50);
  for(const t of [first,second]){
    await call(t.path,token,{id:t.id,action:"confirm"});
    const query = { command: "OPEN LAST" };
    const destination = await (await where(query)).json<Record<string, unknown>>();
    expect(destination.version).toBe("max.beemax.checkpoint.v1");
    const { version, ...legacy } = destination;
    expect(readDestination(query, legacy)).toEqual(legacy);
    expect(() => readDestination({ page: "different" }, destination)).toThrow();
    expect(() => readDestination(query, { href: "/" })).toThrow();
    for (const change of [{ version: "unknown" }, { source: "" }, { state: "blocked" }, { href: "/" }]) {
      expect(() => readDestination(query, { ...destination, ...change })).toThrow();
    }
    expect(readDestination(query, destination)).toMatchObject({
      page:t.id,conversation:t.conversationId,project:expect.any(String),node:expect.any(String),
      checkpoint:expect.any(String),href:"/portal/bemax?checkpoint="+t.id,
    });
  }
  await where({page:first.id});
  await where({command:"OPEN PORTAL"});
  expect(await (await where({command:"OPEN LAST"})).json()).toMatchObject({page:first.id,output:expect.stringContaining("39 crates")});
  archive.delete("https://custody.internal/"+first.id+"-analysis");
  expect((await where({command:"OPEN LAST"})).status).toBe(503);
});

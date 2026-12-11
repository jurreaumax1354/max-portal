import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, expect, it, vi } from "vitest";
import worker from "../../apps/worker/src/index";
import { handleProjectICV } from "../../apps/worker/src/project-icv-gateway";
import { ConversationRepository } from "../../apps/worker/src/bemax/conversation/repository";
import type { Env } from "../../apps/worker/src/types";
import { discoverySections, MAX_LAYER } from "../../icvs/max-layer";
import { discoveryPrompt, parseDiscovery } from "../../apps/worker/src/max-layer-discovery";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const runtime = { ...bindings, ENV:"test", ENVIRONMENT:"test", PROJECT_ICV_EXECUTOR_ENABLED:"true" };
const idea = "People return to familiar radio programs after moving away. Why?";
const question = "How do radio rituals sustain belonging after relocation?";
const packageDraft = {
  ...Object.fromEntries(discoverySections.map(([key,label]) => [key, `Synthetic ${label} hypothesis`])),
  question,
  handoff: { titles:["Borrowed Air","The Sound of Home"], book:7, documentary:8, research:8, framework:5,
    bestFormat:"Documentary", recommendation:"proceed", rationale:"Compare listening diaries and interviews." },
};
beforeAll(async () => {
  await applyD1Migrations(bindings.DB,bindings.TEST_MIGRATIONS);
  const now = new Date().toISOString();
  for (const [id,role] of [["research-icv","research"],["analysis-icv","analysis"],["writer-icv","writing"],["review-icv","review"]]) {
    await bindings.DB.prepare("INSERT INTO icv_registry(id,name,role,domain,status,supervisor,updated_by,created_at,updated_at) VALUES(?,?,?,'global','inactive','governor','governor',?,?)").bind(id,id,role,now,now).run();
    await bindings.DB.prepare("UPDATE icv_registry SET status='active' WHERE id=?").bind(id).run();
  }
});
type View = { id:string; module:string; status:string; discovery:{ idea:string; format:string }; steps:Array<{
  id:string; stepKey:string; status:string; payload:Record<string,unknown> | null;
}> };
async function call(path:string, options: Partial<Env> = {}, body?: unknown, key = crypto.randomUUID(), credential = "synthetic-test-token") {
  const ctx = createExecutionContext();
  const headers = { Authorization: `Bearer ${credential}`, "Content-Type":"application/json", "Idempotency-Key":key };
  const response = await worker.fetch(new Request(`https://portal.test${path}`, {
    headers, ...(body === undefined ? {} : {method:"POST",body:JSON.stringify(body)}),
  }),{...runtime,...options},ctx);
  await waitOnExecutionContext(ctx);
  return response;
}
const plan = { template: MAX_LAYER, name:"The Sound of Home", idea, format:"Documentary" };
it("uses a handoff example that satisfies the discovery validation contract", () => {
  const example = discoveryPrompt(idea, "auto").match(/Example shape: handoff: (\{[^\n]+?\})\./)?.[1];
  expect(example).toBeTruthy();
  const handoff = JSON.parse(example!);
  const sections = Object.fromEntries(discoverySections.map(([key]) => [key, "Synthetic concise section"]));
  expect(parseDiscovery({ ...sections, handoff })).not.toBeNull();
});
const view = async (id:string) => await (await call(`/api/projects/${id}`)).json() as View;
it("filters cancelled projects from a conversation only when requested", async () => {
  const conversation = await new ConversationRepository(bindings.DB).create({ownerId:"governor"});
  const created = await call("/api/projects", {}, {...plan, conversationId:conversation.id});
  expect(created.status).toBe(201);
  const project = await created.json() as View;
  expect((await call(`/api/projects/${project.id}/cancel`, {}, {reason:"Starting fresh"})).status).toBe(200);
  const scoped = `/api/projects?conversationId=${encodeURIComponent(conversation.id)}`;
  expect(await (await call(scoped)).json()).toMatchObject({items:[{id:project.id,status:"cancelled"}]});
  expect(await (await call(`${scoped}&excludeCancelled=true`)).json()).toMatchObject({items:[],hasMore:false});
});
function executor(infer: Parameters<typeof handleProjectICV>[3]): Fetcher {
  return { fetch: async (url:string,init:RequestInit) => {
    const context = createExecutionContext();
    const response = await handleProjectICV(new Request(url,init),runtime,context,infer);
    await waitOnExecutionContext(context);
    return response;
  }} as unknown as Fetcher;
}

it("runs discovery before any research and carries the Governor-approved package across ICVs",async()=>{
  const inference = vi.fn(async (_env:Env,_model:string,input:unknown,_id:string,_lineage:unknown,profile?:string)=>{
    if (profile === "discovery") return {providerId:"workers-ai",output:{text:JSON.stringify(packageDraft)}};
    return {providerId:"workers-ai",output:{text:"Synthetic development draft."}};
  });
  const projectRuntime = {PROJECT_ICV_EXECUTOR:executor(inference)};
  const search = vi.fn(async (_url:string,init:RequestInit)=>{
    expect(JSON.parse(String(init.body))).toEqual({query:question});
    const now = new Date().toISOString();
    return Response.json({results:[{title:"Synthetic listening study",source:"Example institute",url:"https://example.gov/study",
      pageStatus:"read",pageText:"Synthetic source text about broadcast rituals.",publishedAt:now,accessedAt:now}]});
  });
  const fullRuntime = {...projectRuntime,RESEARCH_SOURCE:{fetch:search} as unknown as Fetcher};
  const key=crypto.randomUUID();
  const conversations = new ConversationRepository(bindings.DB);
  const owned = await conversations.create({ownerId:"governor"});
  const separate = await conversations.create({ownerId:"governor"});
  const otherOwner = await conversations.create({ownerId:"different-governor"});
  const linkedPlan = { ...plan, conversationId: owned.id };
  const scoped=(conversationId:string) => `/api/projects?conversationId=${encodeURIComponent(conversationId)}`;
  const creation = await call("/api/projects",fullRuntime,linkedPlan,key);
  expect(creation.status).toBe(201);
  const project=await creation.json() as View;
  expect(project).toMatchObject({module:"max-media",status:"queued",discovery:{idea,format:"Documentary"}});
  expect((await call("/api/projects",fullRuntime,linkedPlan,key)).status).toBe(200);
  expect((await call("/api/projects",fullRuntime,{...linkedPlan,idea:"Different"},key)).status).toBe(409);
  expect((await call("/api/projects",fullRuntime,{...linkedPlan,conversationId:separate.id},key)).status).toBe(409);
  expect((await call("/api/projects",fullRuntime,{...plan,conversationId:otherOwner.id})).status).toBe(404);
  expect((await call(scoped(otherOwner.id))).status).toBe(404);
  expect((await call(scoped(owned.id),{},undefined,crypto.randomUUID(),"synthetic-operator-token")).status).toBe(403);
  expect(await (await call(scoped(separate.id))).json()).toMatchObject({items:[]});
  expect(await (await call(scoped(owned.id))).json()).toMatchObject({items:[{id:project.id,name:plan.name,status:"queued"}],hasMore:false});
  expect((await call("/api/projects",fullRuntime,{...plan,steps:[]})).status).toBe(400);
  expect((await call("/api/projects",fullRuntime,plan,crypto.randomUUID(),"synthetic-operator-token")).status).toBe(403);
  const path=`/api/projects/${project.id}`;
  expect((await call(`${path}/start`,projectRuntime,{})).status).toBe(202);
  const discovery=(await view(project.id)).steps.find(step=>step.stepKey==="discovery")!;
  expect(discovery).toMatchObject({status:"review",payload:{discovery:packageDraft,requiresReview:true}});
  expect(JSON.stringify(inference.mock.calls[0]?.[2])).toContain(idea);
  expect(inference).toHaveBeenCalledTimes(1);
  expect(search).not.toHaveBeenCalled();
  const approval=`${path}/steps/${discovery.id}/review`;
  expect((await call(approval,projectRuntime,{reason:"Synthetic review"})).status).toBe(503);
  expect((await call(approval,fullRuntime,{reason:"Approved research question"})).status).toBe(200);
  expect(search).toHaveBeenCalledTimes(1);
  expect(inference).toHaveBeenCalledTimes(1);
  for (const stepKey of ["research","structure","narrative","review"]) {
    const step=(await view(project.id)).steps.find(item=>item.stepKey===stepKey)!;
    expect(step).toMatchObject({stepKey,status:"review"});
    expect((await call(`${path}/steps/${step.id}/review`,fullRuntime,{reason:"Synthetic review"})).status).toBe(200);
  }
  expect(JSON.stringify(inference.mock.calls[1]?.[2])).toContain(question);
  expect(inference).toHaveBeenCalledTimes(4);
  expect((await view(project.id)).status).toBe("review");
  expect((await call(`${path}/review`,fullRuntime,{reason:"Reviewed development plan"})).status).toBe(200);
  expect((await view(project.id)).status).toBe("completed");
  expect(await (await call(scoped(owned.id))).json()).toMatchObject({items:[{id:project.id,status:"completed"}]});
});

it("does not hand off an incomplete discovery package", async()=>{
  const log=vi.spyOn(console,"error").mockImplementation(()=>{});
  try {
  const runtime = {PROJECT_ICV_EXECUTOR:executor(async()=>({providerId:"workers-ai",output:{text:JSON.stringify({question})}}))};
  const project = await (await call("/api/projects",runtime,plan)).json() as View;
  expect((await call(`/api/projects/${project.id}/start`,runtime,{})).status).toBe(202);
  const current = await view(project.id);
  expect(current.steps.find(step=>step.stepKey==="discovery")?.payload).toBeNull();
  expect(current.steps.find(step=>step.stepKey==="research")?.status).toBe("pending");
  expect(log).toHaveBeenCalledWith("Project ICV execution failed", {stepId:current.steps.find(step=>step.stepKey==="discovery")!.id,stage:"discovery_validation"});
  expect(JSON.stringify(log.mock.calls)).not.toContain(question);
  } finally { log.mockRestore(); }
});

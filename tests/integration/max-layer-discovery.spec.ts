import { report } from "./individual-report";
import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, expect, it, vi } from "vitest";
import worker from "../../apps/worker/src/index";
import { handleProjectICV } from "../../apps/worker/src/project-icv-gateway";
import { ConversationRepository } from "../../apps/worker/src/bemax/conversation/repository";
import type { Env } from "../../apps/worker/src/types";
import { discoverySections, maxLayerSteps, MAX_LAYER } from "../../icvs/max-layer";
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
  expect(project.steps.map(step=>step.stepKey)).toEqual(["discovery"]);
  expect((await bindings.DB.prepare(`SELECT COUNT(*) AS count FROM workflows WHERE json_extract(payload,'$.projectStep.projectId')=?`).bind(project.id).first<{count:number}>())?.count).toBe(1);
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
  const trace = await report(runtime,"analysis-icv");
  expect(trace?.observations).toMatchObject([{conversationId:owned.id,projectId:project.id,stepId:discovery.id,operationStatus:"completed",requestedModel:expect.any(String)}]);
  expect(JSON.stringify(trace)).not.toContain(idea);
  expect(discovery).toMatchObject({status:"review",payload:{discovery:packageDraft,requiresReview:true}});
  expect((await view(project.id)).steps.map(step=>step.stepKey)).toEqual(["discovery"]);
  expect(JSON.stringify(inference.mock.calls[0]?.[2])).toContain(idea);
  expect(inference).toHaveBeenCalledTimes(1);
  expect(search).not.toHaveBeenCalled();
  const ask=async(message:string)=>{
    const response=await call('/api/bemax/chat',fullRuntime,{conversationId:owned.id,projectId:project.id,message});
    expect(response.status).toBe(200);
    return response.json();
  };
  expect(await ask('discovery')).toMatchObject({status:'insufficient',abstained:true,evidence:[]});
  const approval=`${path}/steps/${discovery.id}/review`;
  expect((await call(approval,projectRuntime,{reason:"Synthetic review"})).status).toBe(503);
  const reviewKey = crypto.randomUUID();
  expect((await call(approval,fullRuntime,{reason:"Approved research question"},reviewKey)).status).toBe(200);
  expect(await (await call(approval,fullRuntime,{reason:"Approved research question"},reviewKey)).json()).toMatchObject({replayed:true});
  expect((await view(project.id)).steps.map(step=>step.stepKey).sort()).toEqual(["discovery","research"]);
  expect((await bindings.DB.prepare(`SELECT COUNT(*) AS count FROM workflows WHERE json_extract(payload,'$.projectStep.projectId')=?`).bind(project.id).first<{count:number}>())?.count).toBe(2);
  expect(search).toHaveBeenCalledTimes(1);
  expect(inference).toHaveBeenCalledTimes(1);
  for (const stepKey of ["research","structure","narrative","review"]) {
    const step=(await view(project.id)).steps.find(item=>item.stepKey===stepKey)!;
    expect(step).toMatchObject({stepKey,status:"review"});
    expect((await call(`${path}/steps/${step.id}/review`,fullRuntime,{reason:"Synthetic review"})).status).toBe(200);
  }
  expect(await ask('discovery')).toMatchObject({status:'candidate',abstained:true,evidence:[expect.objectContaining({
    stepId:discovery.id,reviewId:expect.any(String),kind:'inference'})]});
  expect(await ask('research')).toMatchObject({status:'verified',abstained:false,evidence:[expect.objectContaining({
    icvId:'research-icv',reportedConfidence:'low',reviewId:expect.any(String),sources:[expect.objectContaining({sha256:expect.any(String)})]})]});
  expect(search).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(inference.mock.calls[1]?.[2])).toContain(question);
  expect(inference).toHaveBeenCalledTimes(4);
  expect((await view(project.id)).status).toBe("review");
  expect((await call(`${path}/review`,fullRuntime,{reason:"Reviewed development plan"})).status).toBe(200);
  expect((await view(project.id)).status).toBe("completed");
  expect(await (await call(scoped(owned.id))).json()).toMatchObject({items:[{id:project.id,status:"completed"}]});
  const other = await new ConversationRepository(bindings.DB).create({ownerId:"second-governor"});
  const denied = await call('/api/bemax/chat',fullRuntime,{conversationId:other.id,projectId:project.id,message:'research'},crypto.randomUUID(),'synthetic-second-governor-token');
  expect(await denied.json()).toMatchObject({status:'unavailable',abstained:true,evidence:[],excluded:[]});
  await bindings.DB.prepare("UPDATE orchestration_reviews SET actor='second-governor' WHERE step_id=?").bind(discovery.id).run();
  expect(await ask('research')).toMatchObject({abstained:true,attribution:[]});
  expect(search).toHaveBeenCalledTimes(1);
  expect(inference).toHaveBeenCalledTimes(4);
});

it("does not hand off an incomplete discovery package", async()=>{
  const log=vi.spyOn(console,"error").mockImplementation(()=>{});
  try {
  const runtime = {PROJECT_ICV_EXECUTOR:executor(async()=>({providerId:"workers-ai",output:{text:JSON.stringify({question})}}))};
  const project = await (await call("/api/projects",runtime,plan)).json() as View;
  expect((await call(`/api/projects/${project.id}/start`,runtime,{})).status).toBe(202);
  const current = await view(project.id);
  expect(current.steps.find(step=>step.stepKey==="discovery")?.payload).toBeNull();
  expect(current.steps.map(step=>step.stepKey)).toEqual(["discovery"]);
  expect((await bindings.DB.prepare(`SELECT COUNT(*) AS count FROM workflows WHERE json_extract(payload,'$.projectStep.projectId')=?`).bind(project.id).first<{count:number}>())?.count).toBe(1);
  expect(log).toHaveBeenCalledWith("Project ICV execution failed", {stepId:current.steps.find(step=>step.stepKey==="discovery")!.id,stage:"discovery_validation"});
  expect(JSON.stringify(log.mock.calls)).not.toContain(question);
  } finally { log.mockRestore(); }
});

it("does not create the next stage when a discovery is rejected", async () => {
  const projectRuntime = {PROJECT_ICV_EXECUTOR:executor(async()=>({providerId:"workers-ai",output:{text:JSON.stringify(packageDraft)}}))};
  const project = await (await call("/api/projects",projectRuntime,plan)).json() as View;
  await call(`/api/projects/${project.id}/start`,projectRuntime,{});
  const discovery = (await view(project.id)).steps[0]!;
  expect(discovery.status).toBe("review");
  expect((await call(`/api/projects/${project.id}/steps/${discovery.id}/review`,projectRuntime,{reason:"Needs more evidence",decision:"rejected"})).status).toBe(200);
  expect((await view(project.id)).steps.map(step=>step.stepKey)).toEqual(["discovery"]);
});

it("preserves already-created workflows for legacy MAX-LAYER projects", async () => {
  const projectRuntime = {PROJECT_ICV_EXECUTOR:executor(async()=>({providerId:"workers-ai",output:{text:JSON.stringify(packageDraft)}}))};
  const project = await (await call("/api/projects",projectRuntime,plan)).json() as View;
  await bindings.DB.prepare("DELETE FROM max_layer_sequential_projects WHERE project_id=?").bind(project.id).run();
  const info = await bindings.DB.prepare("SELECT actor,correlation_id FROM orchestration_projects WHERE id=?").bind(project.id).first<{actor:string;correlation_id:string}>();
  const now = new Date().toISOString();
  const ids = new Map([["discovery",project.steps[0]!.id]]);
  for (const step of maxLayerSteps.slice(1)) {
    const id=crypto.randomUUID(), workflowId=crypto.randomUUID();
    ids.set(step.key,id);
    const payload = JSON.stringify({workflowId,name:step.name,module:"max-media",status:"draft",progress:0,assignedIcvs:[],steps:[],createdAt:now,createdBy:info!.actor,correlationId:info!.correlation_id,projectStep:{projectId:project.id,stepId:id,capability:step.capability}});
    await bindings.DB.batch([
      bindings.DB.prepare("INSERT INTO workflows(workflow_id,name,module_name,status,progress,correlation_id,created_by,created_at,updated_at,updated_by,revision,payload) VALUES(?,?,?,'draft',0,?,?,?,?,?,1,?)").bind(workflowId,step.name,"max-media",info!.correlation_id,info!.actor,now,now,info!.actor,payload),
      bindings.DB.prepare("UPDATE workflows SET status='queued',payload=json_set(payload,'$.status','queued') WHERE workflow_id=?").bind(workflowId),
      bindings.DB.prepare("INSERT INTO orchestration_steps(id,project_id,workflow_id,assignment_id,step_key,name,capability,icv_id,status,next_attempt_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,'pending',?,?,?)").bind(id,project.id,workflowId,crypto.randomUUID(),step.key,step.name,step.capability,step.capability === "writing" ? "writer-icv" : `${step.capability}-icv`,now,now,now),
      ...step.dependsOn.map(key=>bindings.DB.prepare("INSERT INTO orchestration_dependencies(project_id,step_id,depends_on) VALUES(?,?,?)").bind(project.id,id,ids.get(key))),
    ]);
  }
  await call(`/api/projects/${project.id}/start`,projectRuntime,{});
  const before = await view(project.id);
  const discovery = before.steps.find(step=>step.stepKey==="discovery")!;
  expect(discovery.status).toBe("review");
  const researchSource = {fetch:async()=>Response.json({results:[]})} as unknown as Fetcher;
  expect((await call(`/api/projects/${project.id}/steps/${discovery.id}/review`,{...projectRuntime,RESEARCH_SOURCE:researchSource},{reason:"Approved"})).status).toBe(200);
  const after = await view(project.id);
  expect(after.steps).toHaveLength(5);
  expect(after.steps.find(step=>step.stepKey==="research")?.id).toBe(ids.get("research"));
});

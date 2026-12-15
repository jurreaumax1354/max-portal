import { processProject } from "../../apps/worker/src/project-orchestration";
import { applyD1Migrations, createExecutionContext, createScheduledController, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, describe, expect, it, vi } from "vitest";
import worker from "../../apps/worker/src/index";
import { handleProjectICV } from "../../apps/worker/src/project-icv-gateway";
import { providerHealth } from "../../apps/worker/src/providers";
import type { Env } from "../../apps/worker/src/types";
import { withEmbeddedProjectICV } from "../../apps/worker/src/embedded-project-icv";

const bindings=env as unknown as Env & {TEST_MIGRATIONS:D1Migration[];TEST_ROLLBACKS:Record<string,string>};
const runtime={...bindings,ENV:"test",ENVIRONMENT:"test",PROJECT_ICV_EXECUTOR_ENABLED:"true"};
beforeAll(async()=>{
  await applyD1Migrations(bindings.DB,bindings.TEST_MIGRATIONS);
  const now=new Date().toISOString();
  await bindings.DB.prepare("INSERT INTO icv_registry(id,name,role,domain,status,supervisor,updated_by,created_at,updated_at) VALUES('analysis-icv','Analysis','analysis','global','inactive','governor','governor',?,?)").bind(now,now).run();
  await bindings.DB.prepare("UPDATE icv_registry SET status='active' WHERE id='analysis-icv'").run();
});
const projectPlan={name:"Synthetic analysis",module:"max-games",steps:[{key:"analysis",name:"Analyze test data",capability:"analysis",dependsOn:[]}]};
async function create() {
  const ctx=createExecutionContext();
  const response=await worker.fetch(new Request("https://portal.test/api/projects",{method:"POST",headers:{Authorization:"Bearer synthetic-test-token","Content-Type":"application/json","Idempotency-Key":crypto.randomUUID()},body:JSON.stringify(projectPlan)}),runtime,ctx);
  await waitOnExecutionContext(ctx);expect(response.status).toBe(201);
  return response.json() as Promise<{id:string;steps:{id:string;workflowId:string;assignmentId:string}[]}>;
}
async function claim() {
  const project=await create(),step=project.steps[0]!,now=new Date().toISOString();
  await bindings.DB.prepare("UPDATE orchestration_projects SET status='running',updated_at=? WHERE id=?").bind(now,project.id).run();
  await bindings.DB.prepare("UPDATE orchestration_steps SET status='running',lease_owner='test-owner',lease_expires_at=?,attempts=1,updated_at=? WHERE id=?")
    .bind(new Date(Date.now()+120000).toISOString(),now,step.id).run();
  return {project,step,body:{projectId:project.id,stepId:step.id,workflowId:step.workflowId,assignmentId:step.assignmentId,icvId:"analysis-icv",capability:"analysis",task:"Analyze test data",reviewedInputs:[]}};
}
function request(body:Record<string,unknown>,key=String(body.stepId)) {
  return new Request("https://project-icv.internal/execute",{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":key},body:JSON.stringify(body)});
}
const successful=async()=>({providerId:"workers-ai",output:{text:"Synthetic analysis draft"}});

describe("project ICV executor",()=>{
  it("requires explicit activation and complete provider configuration before exposing the embedded executor",()=>{
    const context=createExecutionContext(), existing={fetch:async()=>new Response()} as unknown as Fetcher;
    const configured={...runtime,PROJECT_ICV_EMBEDDED_ENABLED:"true",CLOUDFLARE_ACCOUNT_ID:"a".repeat(32),CLOUDFLARE_API_TOKEN:"synthetic-token",
      BEEMAX_REASONING_MODEL:"@cf/meta/llama-3.1-8b-instruct-fp8-fast",BEEMAX_MAX_BILLED_USD:"0.00",BEEMAX_DAILY_FREE_NEURON_LIMIT:"9000"};
    expect(withEmbeddedProjectICV({...configured,PROJECT_ICV_EMBEDDED_ENABLED:undefined},context).PROJECT_ICV_EXECUTOR).toBeUndefined();
    expect(withEmbeddedProjectICV({...configured,PROJECT_ICV_EXECUTOR_ENABLED:undefined},context).PROJECT_ICV_EXECUTOR).toBeUndefined();
    expect(withEmbeddedProjectICV({...configured,CLOUDFLARE_API_TOKEN:undefined},context).PROJECT_ICV_EXECUTOR).toBeUndefined();
    expect(withEmbeddedProjectICV({...configured,BEEMAX_MAX_BILLED_USD:"1"},context).PROJECT_ICV_EXECUTOR).toBeUndefined();
    expect(withEmbeddedProjectICV({...configured,PROJECT_ICV_EXECUTOR:existing},context).PROJECT_ICV_EXECUTOR).toBe(existing);
    expect(withEmbeddedProjectICV(configured,context).PROJECT_ICV_EXECUTOR).toBeDefined();
  });
  it("recovers a pending project through the embedded executor on the scheduled handler",async()=>{
    const project=await create(), model="@cf/meta/llama-3.1-8b-instruct-fp8-fast";
    await bindings.DB.prepare("UPDATE orchestration_projects SET status='running',updated_at=? WHERE id=?").bind(new Date().toISOString(),project.id).run();
    const external=vi.fn(async()=>Response.json({model,choices:[{message:{content:"Synthetic recovered draft"}}],usage:{prompt_tokens:100,completion_tokens:20}}));
    vi.stubGlobal("fetch",external);
    try {
      const context=createExecutionContext();
      await worker.scheduled(createScheduledController({cron:"* * * * *"}),{...runtime,PROJECT_ICV_EMBEDDED_ENABLED:"true",CLOUDFLARE_ACCOUNT_ID:"a".repeat(32),
        CLOUDFLARE_API_TOKEN:"synthetic-token",BEEMAX_REASONING_MODEL:model,BEEMAX_DAILY_FREE_NEURON_LIMIT:"9000",BEEMAX_MAX_BILLED_USD:"0.00"},context);
      await waitOnExecutionContext(context);
      expect(await bindings.DB.prepare("SELECT status FROM orchestration_steps WHERE id=?").bind(project.steps[0]!.id).first()).toEqual({status:"review"});
      expect(external).toHaveBeenCalledOnce();
    } finally {vi.unstubAllGlobals();}
  });
  it("connects an actual executor service contract to project orchestration",async()=>{
    const project=await create();let calls=0;
    const binding={fetch:async(url:string,init:RequestInit)=>{
      const serviceCtx=createExecutionContext();
      const response=await handleProjectICV(new Request(url,init),runtime,serviceCtx,async()=>{calls++;return successful();});
      await waitOnExecutionContext(serviceCtx);return response;
    }} as unknown as Fetcher;
    const ctx=createExecutionContext();
    const response=await worker.fetch(new Request(`https://portal.test/api/projects/${project.id}/start`,{method:"POST",headers:{Authorization:"Bearer synthetic-test-token","Idempotency-Key":crypto.randomUUID(),"Content-Type":"application/json"},body:"{}"}),{...runtime,PROJECT_ICV_EXECUTOR:binding},ctx);
    await waitOnExecutionContext(ctx);
    expect(response.status).toBe(202);expect(calls).toBe(1);
    const state=await bindings.DB.prepare("SELECT status FROM orchestration_steps WHERE id=?").bind(project.steps[0]!.id).first();
    expect(state).toEqual({status:"review"});
    const stored=await bindings.DB.prepare("SELECT payload FROM orchestration_results WHERE step_id=?").bind(project.steps[0]!.id).first<{payload:string}>();
    expect(JSON.parse(stored!.payload)).toMatchObject({text:"Synthetic analysis draft",provider:"workers-ai",completedBy:"analysis-icv",requiresReview:true});
  });
  it.each([false,true])("recovers a lost reply only from matching immutable evidence (model drift: %s)",async(drift)=>{
    const {project,step,body}=await claim(), ctx=createExecutionContext(), infer=vi.fn(successful);
    expect((await handleProjectICV(request(body),runtime,ctx,infer)).status).toBe(200);
    await waitOnExecutionContext(ctx);
    // Crash after operation persistence but before the runner's result insert.
    await bindings.DB.prepare("UPDATE orchestration_steps SET lease_expires_at='2000-01-01' WHERE id=?").bind(step.id).run();
    const fetch=vi.fn(async()=>new Response(null,{status:500}));
    const recovery={...runtime,...(drift?{PROJECT_ICV_MODEL:"different"}:{}),PROJECT_ICV_EXECUTOR:{fetch} as unknown as Fetcher};
    await Promise.all([processProject(recovery,project.id),processProject(recovery,project.id)]);
    await processProject(recovery,project.id);
    expect(fetch).not.toHaveBeenCalled();expect(infer).toHaveBeenCalledTimes(1);
    expect(await bindings.DB.prepare(`SELECT s.status,s.failure_code,count(r.id) n FROM orchestration_steps s
      LEFT JOIN orchestration_results r ON r.step_id=s.id WHERE s.id=?`).bind(step.id).first()).toEqual(
      drift?{status:"failed",failure_code:"RECONCILIATION_REQUIRED",n:0}:{status:"review",failure_code:null,n:1});
  });
  it("deduplicates concurrent requests and replays the stored result",async()=>{
    const {step,body}=await claim();let calls=0, release!:()=>void, entered!:()=>void;
    const pending=new Promise<void>((resolve)=>{release=resolve;}),started=new Promise<void>((resolve)=>{entered=resolve;});
    const infer=async()=>{calls++;entered();await pending;return successful();};
    const ctx=createExecutionContext();const first=handleProjectICV(request(body),runtime,ctx,infer);await started;
    const concurrent=await handleProjectICV(request(body),runtime,createExecutionContext(),infer);
    expect(concurrent.status).toBe(202);release();expect((await first).status).toBe(200);await waitOnExecutionContext(ctx);
    const replay=await handleProjectICV(request(body),runtime,createExecutionContext(),infer);
    expect(replay.status).toBe(200);expect(calls).toBe(1);
    expect(await bindings.DB.prepare("SELECT status FROM project_icv_operations WHERE step_id=?").bind(step.id).first()).toEqual({status:"completed"});
  });
  it("does not invoke the executor when its capability was withdrawn after claim", async () => {
    const { body } = await claim();
    const infer = vi.fn(successful);
    const registration = await bindings.DB.prepare("DELETE FROM capability_registry WHERE capability_name='analysis' RETURNING capability_id,created_at").first<{ capability_id: string; created_at: string }>();
    try {
      expect((await handleProjectICV(request(body), runtime, createExecutionContext(), infer)).status).toBe(409);
      expect(infer).not.toHaveBeenCalled();
    } finally {
      await bindings.DB.prepare("INSERT INTO capability_registry VALUES(?,'analysis','analysis-icv',?)")
        .bind(registration!.capability_id, registration!.created_at).run();
    }
  });
  it("rejects fabricated inputs and leaves unknown provider outcomes fenced",async()=>{
    const {step,body}=await claim();let calls=0;
    expect((await handleProjectICV(request({...body,reviewedInputs:[{summary:"fabricated"}]}),runtime,createExecutionContext(),successful)).status).toBe(409);
    const log=vi.spyOn(console,"error").mockImplementation(()=>{});
    try {
      const bad=async()=>{calls++;throw new Error("synthetic private provider detail");};const ctx=createExecutionContext();
      expect((await handleProjectICV(request(body),runtime,ctx,bad)).status).toBe(503);await waitOnExecutionContext(ctx);
      expect((await handleProjectICV(request(body),runtime,createExecutionContext(),bad)).status).toBe(409);expect(calls).toBe(1);
      expect(log).toHaveBeenCalledWith("Project ICV execution failed",{stepId:step.id,stage:"provider"});
      expect(JSON.stringify(log.mock.calls)).not.toContain("synthetic private provider detail");
      expect(await bindings.DB.prepare("SELECT status FROM project_icv_operations WHERE step_id=?").bind(step.id).first()).toEqual({status:"uncertain"});
      await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0035_project_icv_executor"]!)).rejects.toThrow(/CHECK/);
    } finally {log.mockRestore();}
  });
  it("refuses execution unless enabled and the assignment is running",async()=>{
    const {body}=await claim();
    expect((await handleProjectICV(request(body),{...runtime,PROJECT_ICV_EXECUTOR_ENABLED:undefined},createExecutionContext(),successful)).status).toBe(503);
    expect((await handleProjectICV(request({...body,assignmentId:crypto.randomUUID()}),runtime,createExecutionContext(),successful)).status).toBe(409);
  });
});


describe("Workers AI provider integration",()=>{
  it("accounts for one bounded model call and replays its result",async()=>{
    const {step,body}=await claim(), model="@cf/meta/llama-3.1-8b-instruct-fp8-fast";
    const upstream=vi.fn(async()=>Response.json({model,choices:[{message:{content:"Synthetic model output"}}],usage:{prompt_tokens:100,completion_tokens:20}}));
    vi.stubGlobal("fetch",upstream);
    const configured={...runtime,CLOUDFLARE_ACCOUNT_ID:"a".repeat(32),CLOUDFLARE_API_TOKEN:"synthetic-token",BEEMAX_REASONING_MODEL:model,BEEMAX_DAILY_FREE_NEURON_LIMIT:"9000",BEEMAX_MAX_BILLED_USD:"0.00"};
    try {
      const context=createExecutionContext();
      const response=await handleProjectICV(request(body),configured,context);await waitOnExecutionContext(context);
      expect(response.status).toBe(200);
      expect((await response.json() as {payload:{text:string}}).payload.text).toBe("Synthetic model output");
      const replay=await handleProjectICV(request(body),configured,createExecutionContext());expect(replay.status).toBe(200);
      expect(upstream).toHaveBeenCalledTimes(1);
      expect(await bindings.DB.prepare("SELECT status FROM beemax_call_accounting WHERE call_id=?").bind(`project-icv-${step.id}`).first()).toEqual({status:"completed"});
      expect(await bindings.DB.prepare("SELECT count(*) AS n FROM workers_ai_neuron_reservations WHERE operation_id=?").bind(`project-icv-${step.id}`).first()).toEqual({n:1});
    } finally { vi.unstubAllGlobals(); }
  });
});

describe("model-agnostic project routing",()=>{
  it("requires approval and a positive budget, pins the provider, and replays without a second call",async()=>{
    const {body}=await claim();
    const providers=["synthetic-a","synthetic-b"].map((id)=>({id,name:id,type:"local",models:["test-model"],capabilities:["reasoning"],credentialConfigured:true,enabled:true,budgetUsd:1,staleAfterMs:60000}));
    const calls:string[]=[];let healthFailure=false;
    const gateway={fetch:async(url:string,init:RequestInit)=>{
      const input=JSON.parse(init.body as string);
      if (url.endsWith("/health")) return Response.json({providerId:input.providerId,operationId:input.operationId,healthy:!healthFailure});
      calls.push(input.providerId);
      return Response.json({providerId:input.providerId,operationId:input.operationId,costUsd:0,output:{text:"Synthetic routed draft"}});
    }} as unknown as Fetcher;
    const configured={...runtime,INTELLIGENCE_PROVIDERS:JSON.stringify(providers),INTELLIGENCE_GATEWAY:gateway,PROJECT_ICV_PROVIDER_ID:"synthetic-a",PROJECT_ICV_MODEL:"test-model",PROJECT_ICV_ALLOW_BILLABLE_PROVIDER:"true",BEEMAX_MAX_BILLED_USD:"0.00"};
    expect((await handleProjectICV(request(body),configured,createExecutionContext())).status).toBe(503);
    expect(calls).toEqual([]);
    const approved={...configured,BEEMAX_MAX_BILLED_USD:"1.00"};
    await providerHealth(approved,"synthetic-a");
    await providerHealth(approved,"synthetic-b");
    const ctx=createExecutionContext(),response=await handleProjectICV(request(body),approved,ctx);await waitOnExecutionContext(ctx);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({payload:{text:"Synthetic routed draft",provider:"synthetic-a",model:"test-model",requiresReview:true}});
    healthFailure=true;await providerHealth(approved,"synthetic-a");
    expect((await handleProjectICV(request(body),approved,createExecutionContext())).status).toBe(200);
    expect((await handleProjectICV(request(body),{...approved,PROJECT_ICV_PROVIDER_ID:"synthetic-b"},createExecutionContext())).status).toBe(409);
    expect(calls).toEqual(["synthetic-a"]);
  });
  it("does not fall back when the selected provider fails",async()=>{
    const {body}=await claim();
    const configuredProviders=["fail-a","fallback-b"].map((id)=>({id,name:id,type:"local",models:["test-model"],capabilities:["reasoning"],credentialConfigured:true,enabled:true,budgetUsd:1,staleAfterMs:60000}));
    const calls:string[]=[];
    const gateway={fetch:async(url:string,init:RequestInit)=>{
      const input=JSON.parse(init.body as string);
      if (url.endsWith("/health")) return Response.json({providerId:input.providerId,operationId:input.operationId,healthy:true});
      calls.push(input.providerId);throw new Error("simulated timeout");
    }} as unknown as Fetcher;
    const configured={...runtime,INTELLIGENCE_PROVIDERS:JSON.stringify(configuredProviders),INTELLIGENCE_GATEWAY:gateway,PROJECT_ICV_PROVIDER_ID:"fail-a",PROJECT_ICV_MODEL:"test-model",PROJECT_ICV_ALLOW_BILLABLE_PROVIDER:"true",BEEMAX_MAX_BILLED_USD:"1.00"};
    await providerHealth(configured,"fail-a");await providerHealth(configured,"fallback-b");
    const ctx=createExecutionContext();expect((await handleProjectICV(request(body),configured,ctx)).status).toBe(503);await waitOnExecutionContext(ctx);
    expect((await handleProjectICV(request(body),configured,createExecutionContext())).status).toBe(409);
    expect(calls).toEqual(["fail-a"]);
    expect(await bindings.DB.prepare("SELECT status FROM project_icv_operations WHERE step_id=?").bind(body.stepId).first()).toEqual({status:"uncertain"});
  });
});

describe("project ICV cancellation",()=>{
  it("does not persist a late model result after a project is cancelled",async()=>{
    const {project,step,body}=await claim();let release!:()=>void,entered!:()=>void;
    const waiting=new Promise<void>((resolve)=>{release=resolve;}),started=new Promise<void>((resolve)=>{entered=resolve;});
    const infer=async()=>{entered();await waiting;return successful();};
    const serviceCtx=createExecutionContext(),work=handleProjectICV(request(body),runtime,serviceCtx,infer);await started;
    const ctx=createExecutionContext();
    const cancelled=await worker.fetch(new Request(`https://portal.test/api/projects/${project.id}/cancel`,{method:"POST",headers:{Authorization:"Bearer synthetic-test-token","Content-Type":"application/json","Idempotency-Key":crypto.randomUUID()},body:JSON.stringify({reason:"Cancel synthetic work"})}),runtime,ctx);
    await waitOnExecutionContext(ctx);expect(cancelled.status).toBe(200);
    release();expect((await work).status).toBe(409);await waitOnExecutionContext(serviceCtx);
    expect(await bindings.DB.prepare("SELECT count(*) AS n FROM orchestration_results WHERE step_id=?").bind(step.id).first()).toEqual({n:0});
    expect(await bindings.DB.prepare("SELECT status,response FROM project_icv_operations WHERE step_id=?").bind(step.id).first()).toEqual({status:"uncertain",response:null});
  });
});

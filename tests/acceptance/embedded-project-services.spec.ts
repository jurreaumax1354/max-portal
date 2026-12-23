import { miiPlan } from "../../icvs/project-plan";
import { projectFindings } from "../../apps/worker/src/bemax/evidence/project";
import { applyD1Migrations, createExecutionContext, env, reset, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { expect, it, vi } from "vitest";
import worker from "../../apps/worker/src/index";
import type { Env } from "../../apps/worker/src/types";

it.each([
  { plan: {name:"Synthetic research project",module:"max-sport",steps:[
      {key:"research",name:"Research New York sportsbook regulations",capability:"research",dependsOn:[]},
      {key:"analysis",name:"Analyze the research",capability:"analysis",dependsOn:["research"]},
      {key:"writing",name:"Write the report",capability:"writing",dependsOn:["analysis"]},
      {key:"review",name:"Review the report",capability:"review",dependsOn:["writing"]},
    ]}, sequence: ["research","analysis","writing","review"] },
  { plan: miiPlan("New York sportsbook regulations", "portal-os1"), sequence: ["research","continuity","dependencies","readiness"] },
])("coordinates reviewed research and three ICVs inside the Portal Worker: $plan.module", async ({ plan, sequence }) => {
  const bindings=env as unknown as Env & {TEST_MIGRATIONS:D1Migration[]};
  await reset();
  await applyD1Migrations(bindings.DB,bindings.TEST_MIGRATIONS);
  const now=new Date().toISOString();
  for (const [id,role] of [["research-icv","research"],["analysis-icv","analysis"],["writer-icv","writing"],["review-icv","review"]]) {
    await bindings.DB.prepare("INSERT INTO icv_registry(id,name,role,domain,status,supervisor,updated_by,created_at,updated_at) VALUES(?,?,?,'global','inactive','governor','governor',?,?)").bind(id,id,role,now,now).run();
    await bindings.DB.prepare("UPDATE icv_registry SET status='active' WHERE id=?").bind(id).run();
  }
  const reader={idFromName:(host:string)=>host,get:()=>({fetch:async()=>Response.json({pageStatus:"read",pageText:"Synthetic agency excerpt",contentSha256:"a".repeat(64),fetchedAt:new Date().toISOString()})})} as unknown as DurableObjectNamespace;
  const quota={idFromName:(name:string)=>name,get:()=>({fetch:async()=>new Response(null,{status:204})})} as unknown as DurableObjectNamespace;
  const sourceEnv={RESEARCH_SOURCE_EMBEDDED_ENABLED:"true",WEB_DOMAIN_READER:reader,WEB_ALLOWED_DOMAINS:"agency.gov",BROWSER:{} as Pick<BrowserRun,"quickAction">,
    RESEARCH_READER_QUOTA:quota,RESEARCH_READER_DAILY_LIMIT:"5",RESEARCH_SOURCE_CATALOG:JSON.stringify([{url:"https://agency.gov/rules",title:"Synthetic New York sportsbook rules",source:"Synthetic agency",publishedAt:now,keywords:["sportsbook","regulations"]}])};
  const model="@cf/meta/llama-3.1-8b-instruct-fp8-fast";
  const runtime={...bindings,...sourceEnv,ENV:"test",ENVIRONMENT:"test",PROJECT_ICV_EXECUTOR_ENABLED:"true",CLOUDFLARE_ACCOUNT_ID:"a".repeat(32),CLOUDFLARE_API_TOKEN:"synthetic-only-token",BEEMAX_REASONING_MODEL:model,BEEMAX_DAILY_FREE_NEURON_LIMIT:"9000",BEEMAX_MAX_BILLED_USD:"0.00"};
  const configured={...runtime,PROJECT_ICV_EMBEDDED_ENABLED:"true"};
  async function call(path:string,body?:unknown) {
    const context=createExecutionContext(),response=await worker.fetch(new Request(`https://portal.test${path}`,body===undefined ? {headers:{Authorization:"Bearer synthetic-test-token"}} : {method:"POST",headers:{Authorization:"Bearer synthetic-test-token","Content-Type":"application/json","Idempotency-Key":crypto.randomUUID()},body:JSON.stringify(body)}),configured,context);
    await waitOnExecutionContext(context);return response;
  }
  const external=vi.fn(async()=>Response.json({model,choices:[{message:{content:"Synthetic model draft"}}],usage:{prompt_tokens:100,completion_tokens:20}}));
  vi.stubGlobal("fetch",external);
  try {
    const created=await call("/api/projects",plan);
    expect(created.status).toBe(201);const project=await created.json() as {id:string};
    expect((await call(`/api/projects/${project.id}/start`,{})).status).toBe(202);
    for (const name of sequence) {
      const current=await (await call(`/api/projects/${project.id}`)).json() as {steps:{id:string;stepKey:string;status:string;resultId:string|null}[]};
      if (name === "continuity") {
        expect(current.steps.find(item => item.stepKey === "dependencies")?.status).toBe("review");
        expect((await call(`/api/projects/${project.id}/review`,{reason:"Premature"})).status).toBe(409);
      }
      if (name === "dependencies") {
        expect(current.steps.find(item => item.stepKey === "readiness")?.status).toBe("pending");
        expect(external).toHaveBeenCalledTimes(2);
      }
      const step=current.steps.find((item)=>item.stepKey===name)!;
      expect(step.status,name).toBe("review");expect(step.resultId).toBeTruthy();
      expect((await call(`/api/projects/${project.id}/steps/${step.id}/review`,{reason:`Reviewed synthetic ${name} output`})).status).toBe(200);
    }
    const completed=await call(`/api/projects/${project.id}/review`,{reason:"Reviewed synthetic project"});
    expect((await completed.json() as {status:string}).status).toBe("completed");
    // Neither an approved Portal MII assessment nor a sports project grants Games intake.
    const intake = await call(`/api/projects/${project.id}/factory-handoff`, {
      name: "Synthetic intake", description: "A complete brief for an unrelated Games intake.",
    });
    expect(intake.status).toBe(409);
    expect(await bindings.DB.prepare("SELECT product_id FROM project_factory_handoffs WHERE project_id=?")
      .bind(project.id).first()).toBeNull();
    const retained = await (await call(`/api/projects/${project.id}`)).json<{status:string; module:string; factoryHandoff:unknown}>();
    expect(retained).toMatchObject({ status: "completed", module: plan.module, factoryHandoff: null });
    expect(external).toHaveBeenCalledTimes(3);
    expect(await projectFindings(bindings.DB,"governor",project.id,Date.now(),"research")).toHaveLength(4);
    expect(await projectFindings(bindings.DB,"second-governor",project.id,Date.now(),"research")).toEqual([]);
    expect(await bindings.DB.prepare("SELECT count(*) AS n FROM orchestration_results r JOIN orchestration_steps s ON s.id=r.step_id WHERE s.project_id=?").bind(project.id).first()).toEqual({n:4});
    expect(await bindings.DB.prepare("SELECT count(*) AS n FROM project_icv_operations WHERE project_id=? AND status='completed'").bind(project.id).first()).toEqual({n:3});
  } finally {vi.unstubAllGlobals();}
},30000);

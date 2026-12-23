import { projectsApi } from "../../apps/worker/src/routes/projects";
import { projectFindings } from "../../apps/worker/src/bemax/evidence/project";
import { investigationPlan } from "../../icvs/project-plan";
import { projectObjective } from "../../apps/pages/src/components/project-status";
import type { Project } from "../../apps/pages/src/api/projects";
import { ConversationRepository } from "../../apps/worker/src/bemax/conversation/repository";
import { report } from "./individual-report";
import { applyD1Migrations, createExecutionContext, env, reset, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, describe, expect, it, vi } from "vitest";
import worker from "../../apps/worker/src/index";
import { processProject, recoverProjects } from "../../apps/worker/src/project-orchestration";
import sourceGateway, { WebDomainReader } from "../../apps/worker/src/research-source-gateway";
import type { Env } from "../../apps/worker/src/types";
import { signStaffJwt } from "../../apps/worker/src/staff-jwt";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const source = { fetch: async () => {
  const now = new Date().toISOString();
  return Response.json({ results: [{ title:"Synthetic regulation",source:"Example agency",url:"https://example.gov/regulation",pageStatus:"read",pageText:"Synthetic source text.",publishedAt:now,accessedAt:now }] });
} } as unknown as Fetcher;
let executionCount = 0;
const executor = { fetch: async (_url: string, init: RequestInit) => {
  executionCount++;
  const body = JSON.parse(init.body as string) as Record<string, unknown>;
  expect((init.headers as Record<string,string>)["Idempotency-Key"]).toBe(body.stepId);
  expect(body.reviewedInputs).toEqual(expect.arrayContaining([expect.objectContaining({ stepKey:"research" })]));
  return Response.json({ projectId:body.projectId,stepId:body.stepId,assignmentId:body.assignmentId,icvId:body.icvId,summary:"Synthetic analysis",payload:{ text:"Analysis for testing" } });
} } as unknown as Fetcher;
const runtime = { ...bindings, ENV:"test", ENVIRONMENT:"test",RESEARCH_SOURCE:source,PROJECT_ICV_EXECUTOR:executor };
async function seed() {
  await applyD1Migrations(bindings.DB,bindings.TEST_MIGRATIONS);
  const now = new Date().toISOString();
  for (const [id,role] of [["research-icv","research"],["analysis-icv","analysis"],["writer-icv","writing"],["review-icv","review"]]) {
    await bindings.DB.prepare("INSERT INTO icv_registry(id,name,role,domain,status,supervisor,updated_by,created_at,updated_at) VALUES(?,?,?,'global','inactive','governor','governor',?,?)").bind(id,id,role,now,now).run();
    await bindings.DB.prepare("UPDATE icv_registry SET status='active' WHERE id=?").bind(id).run();
  }
}
beforeAll(seed);
async function call(path:string, body?:unknown, key=crypto.randomUUID(), selected=runtime, token="synthetic-test-token") {
  const ctx=createExecutionContext();
  const response=await worker.fetch(new Request(`https://portal.test${path}`,body === undefined ? {headers:{Authorization:`Bearer ${token}`}} : {
    method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json","Idempotency-Key":key},body:JSON.stringify(body)
  }),selected,ctx);
  await waitOnExecutionContext(ctx);
  return response;
}
const plan = { name:"Synthetic multi-ICV project",module:"max-sport",steps:[
  { key:"research",name:"Synthetic research",capability:"research",dependsOn:[] },
  { key:"analysis",name:"Analyze reviewed research",capability:"analysis",dependsOn:["research"] },
] };
type View = { id:string;status:string;steps:{id:string;stepKey:string;status:string;workflowId:string;assignmentId:string;resultId:string|null}[];events:{eventType:string}[];replayed:boolean };
async function createProject():Promise<View> { const response=await call("/api/projects",plan); expect(response.status).toBe(201);return response.json() as Promise<View>; }
async function view(id:string):Promise<View> { return (await call(`/api/projects/${id}`)).json() as Promise<View>; }

describe("project orchestration", () => {
  it("filters cancelled projects before pagination while preserving the default list and history", async () => {
    const projects = await Promise.all([createProject(), createProject(), createProject()]);
    projects.sort((a, b) => a.id.localeCompare(b.id));
    const cancelled = projects[1]!;
    expect((await call(`/api/projects/${cancelled.id}/cancel`, { reason: "Starting fresh" })).status).toBe(200);

    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const response = await call(`/api/projects?excludeCancelled=true&limit=1${cursor ? `&cursor=${cursor}` : ""}`);
      expect(response.status).toBe(200);
      const page = await response.json() as { items: { id: string; status: string }[]; nextCursor: string | null };
      expect(page.items.every(item => item.status !== "cancelled")).toBe(true);
      seen.push(...page.items.map(item => item.id));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toEqual(expect.arrayContaining([projects[0]!.id, projects[2]!.id]));
    expect(seen).not.toContain(cancelled.id);
    expect((await view(cancelled.id)).status).toBe("cancelled");
    const all = await (await call("/api/projects?limit=100")).json() as { items: { id: string }[] };
    expect(all.items.map(item => item.id)).toContain(cancelled.id);
    expect((await call("/api/projects?excludeCancelled=maybe")).status).toBe(400);
  });
  it("runs two ICVs in dependency order, requires reviews and retains workflow lineage", async () => {
    const queued = await call("/api/projects", investigationPlan("Assess the available sources", "max-sport"));
    expect(queued.status).toBe(201);
    const project = await queued.json<View>();
    expect(project.status).toBe("queued");
    expect(project.steps).toHaveLength(2);
    const startKey = crypto.randomUUID();
    await bindings.DB.prepare("UPDATE icv_registry SET role='review' WHERE id='analysis-icv'").run();
    try {
      expect((await call(`/api/projects/${project.id}/start`, {}, startKey)).status).toBe(409);
      expect(await bindings.DB.prepare("SELECT 1 FROM orchestration_starts WHERE project_id=?").bind(project.id).first()).toBeNull();
    } finally {
      await bindings.DB.prepare("UPDATE icv_registry SET role='analysis' WHERE id='analysis-icv'").run();
    }
    for (const token of ["synthetic-operator-token", "synthetic-second-governor-token"]) {
      expect((await call(`/api/projects/${project.id}/start`, {}, crypto.randomUUID(), runtime, token)).status).toBe(403);
    }
    expect((await view(project.id)).status).toBe("queued");
    const started=await call(`/api/projects/${project.id}/start`,{},startKey);
    expect(started.status).toBe(202);
    expect((await call(`/api/projects/${project.id}/start`,{},startKey)).status).toBe(200);
    let current=await view(project.id);
    const research=current.steps.find((s)=>s.stepKey === "research")!, analysis=current.steps.find((s)=>s.stepKey === "analysis")!;
    expect(research.status).toBe("review"); expect(analysis.status).toBe("pending"); expect(executionCount).toBe(0);
    expect(await bindings.DB.prepare("SELECT status FROM workflows WHERE workflow_id=?").bind(research.workflowId).first()).toEqual({status:"review"});
    const review=await call(`/api/projects/${project.id}/steps/${research.id}/review`,{reason:"Synthetic source reviewed"}); expect(review.status).toBe(200);
    current=await view(project.id);
    expect(current.steps.find((s)=>s.stepKey === "analysis")?.status).toBe("review");
    const analysisStep=current.steps.find((s)=>s.stepKey === "analysis")!;
    const handoff=await bindings.DB.prepare(`SELECT details FROM orchestration_events WHERE step_id=? AND event_type='inputs_bound'`)
      .bind(analysis.id).first<{details:string}>();
    const approval=await bindings.DB.prepare("SELECT id FROM orchestration_reviews WHERE step_id=?").bind(research.id).first<{id:string}>();
    expect(JSON.parse(handoff!.details)).toMatchObject({assignmentId:analysis.assignmentId,parents:[{
      stepId:research.id,assignmentId:research.assignmentId,workflowId:research.workflowId,resultId:research.resultId,reviewId:approval!.id
    }]});
    expect(analysisStep.resultId).toBeTruthy(); expect(executionCount).toBe(1);
    expect((await call(`/api/projects/${project.id}/steps/${analysisStep.id}/review`,{reason:"Synthetic analysis reviewed"})).status).toBe(200);
    expect((await view(project.id)).status).toBe("review");
    expect((await call(`/api/projects/${project.id}/review`,{reason:"Synthetic project reviewed"})).status).toBe(200);
    current=await view(project.id);
    expect(current.status).toBe("completed");
    const assessed = projectObjective(await (await call(`/api/projects/${project.id}`)).json<Project>(), project.id, "governor");
    expect(assessed).toMatchObject({blocked:false, done:2, lineage:[
      {step:"research",result:research.resultId,review:approval!.id}, {step:"analysis",result:analysisStep.resultId},
    ]});
    expect(current.events.map((e)=>e.eventType)).toEqual(expect.arrayContaining(["project_created","step_started","result_stored","review_recorded","project_completed"]));
    expect(await bindings.DB.prepare("SELECT status FROM icv_assignments WHERE id=?").bind(analysisStep.assignmentId).first()).toEqual({status:"completed"});
    expect((await bindings.DB.prepare("SELECT COUNT(*) AS n FROM workflow_history WHERE workflow_id=?").bind(analysisStep.workflowId).first<{n:number}>())?.n).toBeGreaterThan(2);
  });
  it("withholds downstream approval and evidence after capability withdrawal", async () => {
    const project = await createProject();
    const parent = project.steps.find(s => s.stepKey === "research")!;
    const child = project.steps.find(s => s.stepKey === "analysis")!;
    const approve = (id: string) => call(`/api/projects/${project.id}/steps/${id}/review`, { reason: "Checked" });
    await call(`/api/projects/${project.id}/start`, {});
    try {
      await bindings.DB.prepare("UPDATE icv_registry SET role='review' WHERE id='research-icv'").run();
      expect((await approve(parent.id)).status).toBe(409);
      await bindings.DB.prepare("UPDATE icv_registry SET role='research' WHERE id='research-icv'").run();
      expect((await approve(parent.id)).status).toBe(200);
      await bindings.DB.prepare("UPDATE icv_registry SET status='suspended' WHERE id='research-icv'").run();
      expect((await approve(child.id)).status).toBe(409);
      expect(await projectFindings(bindings.DB, "governor", project.id, Date.now(), "research")).toEqual([]);
    } finally {
      await bindings.DB.prepare("UPDATE icv_registry SET role='research',status='active' WHERE id='research-icv'").run();
    }
  });
  it("blocks review when the result journal conflicts with storage",async()=>{
    const project=await createProject();
    await call(`/api/projects/${project.id}/start`,{});
    const parent=(await view(project.id)).steps.find(s=>s.stepKey==="research")!;
    await bindings.DB.prepare(`UPDATE orchestration_events SET details='{"resultId":"other"}' WHERE step_id=? AND event_type='result_stored'`).bind(parent.id).run();
    const snapshot = await (await call(`/api/projects/${project.id}`)).json<Project>();
    expect(projectObjective(snapshot, project.id, "governor")).toMatchObject({blocked:true, done:0, reason:expect.stringMatching(/receipt/)});
    for (const decision of ["approved","rejected"]) {
      expect((await call(`/api/projects/${project.id}/steps/${parent.id}/review`,{reason:"Inspect",decision})).status).toBe(409);
    }
    expect((await view(project.id)).steps.find(s=>s.stepKey==="analysis")?.status).toBe("pending");
  });
  it.each(["wrong review ID", "review before result"])("withholds disputed approval from handoff and continuity: %s", async (fault) => {
    const project = await createProject();
    const parent = project.steps.find(s => s.stepKey === "research")!;
    const child = project.steps.find(s => s.stepKey === "analysis")!;
    const approve = (id: string) => call(`/api/projects/${project.id}/steps/${id}/review`, { reason: "Checked inputs" });
    const observation = async () => (await report(runtime))?.observations.find(row => row.stepId === parent.id);
    await call(`/api/projects/${project.id}/start`, {});
    expect((await approve(parent.id)).status).toBe(200);
    expect((await observation())?.review).toBe("approved");
    expect((await view(project.id)).steps.find(s => s.id === child.id)?.status).toBe("review");

    const findings = () => projectFindings(bindings.DB, "governor", project.id, Date.now(), "research");
    expect(await findings()).toMatchObject([{ evidence: { status: "verified" } }]);
    const mutation = fault === "wrong review ID"
      ? "details=json_set(details,'$.reviewId','other')"
      : "rowid=-rowid";
    await bindings.DB.prepare(`UPDATE orchestration_events SET ${mutation} WHERE step_id=? AND event_type='review_recorded'`)
      .bind(parent.id).run();
    const snapshot = await (await call(`/api/projects/${project.id}`)).json<Project>();
    expect(projectObjective(snapshot, project.id, "governor")).toMatchObject({ blocked: true });
    expect(await findings()).toMatchObject([{ evidence: { status: "unavailable", reason: expect.stringContaining("journal") } }]);
    expect(await observation()).toMatchObject({ resultId: expect.any(String), review: null, reviewedAt: null, reviewer: null });
    expect((await approve(child.id)).status).toBe(409);
  });
  it("withholds a third ICV's approval when an earlier ancestor loses its proof", async () => {
    const project = await (await call("/api/projects", { ...plan, steps: [...plan.steps,
      { key:"draft", name:"Draft reviewed analysis", capability:"writing", dependsOn:["analysis"] },
    ] })).json() as View;
    const local = { ...runtime, PROJECT_ICV_EXECUTOR: { fetch: async (_: string, init: RequestInit) => {
      const { projectId, stepId, assignmentId, icvId } = JSON.parse(init.body as string);
      return Response.json({ projectId, stepId, assignmentId, icvId, summary:"Scoped draft", payload:{ text:"Draft" } });
    } } as unknown as Fetcher };
    const step = (key: string) => project.steps.find(s => s.stepKey === key)!;
    const approve = (key: string) => call(`/api/projects/${project.id}/steps/${step(key).id}/review`,
      { reason:"Checked lineage" }, crypto.randomUUID(), local);
    expect((await call(`/api/projects/${project.id}/start`, {}, crypto.randomUUID(), local)).status).toBe(202);
    expect((await approve("research")).status).toBe(200);
    expect((await approve("analysis")).status).toBe(200);
    expect((await view(project.id)).steps.find(s => s.stepKey === "draft")?.status).toBe("review");
    const conversations = new ConversationRepository(bindings.DB);
    const conversation = await conversations.create({ ownerId: "governor" });
    const evidence = async (message: string) => (await call("/api/bemax/chat", {
      conversationId: conversation.id, projectId: project.id, message,
    })).json();
    expect(await evidence("Synthetic research")).toMatchObject({
      evidence: [expect.objectContaining({ status: "verified", assignmentId: step("research").assignmentId,
        workflowId: step("research").workflowId, projectId: project.id })],
    });
    expect(await evidence("analysis")).toMatchObject({ status: "candidate", abstained: true });
    const reviewTime = await bindings.DB.prepare("SELECT reviewed_at FROM orchestration_reviews WHERE step_id=?")
      .bind(step("research").id).first<string>("reviewed_at");
    const setReviewTime = (at: string) => bindings.DB.prepare("UPDATE orchestration_reviews SET reviewed_at=? WHERE step_id=?")
      .bind(at, step("research").id).run();
    await setReviewTime("2999-01-01T00:00:00Z");
    expect(await evidence("Synthetic research")).toMatchObject({ status: "unavailable", attribution: [] });
    expect((await approve("draft")).status).toBe(409);
    await setReviewTime(reviewTime!);
    expect(await evidence("analysis")).toMatchObject({ status: "candidate" });
    await bindings.DB.prepare("UPDATE orchestration_events SET details='{}' WHERE step_id=? AND event_type='result_stored'")
      .bind(step("research").id).run();
    expect(await evidence("analysis")).toMatchObject({ evidence: [], attribution: [], abstained: true });
    expect(await conversations.messages(conversation.id, "governor")).toEqual([]);
    expect((await approve("draft")).status).toBe(409);
    expect(await bindings.DB.prepare("SELECT id FROM orchestration_reviews WHERE step_id=?").bind(step("draft").id).first()).toBeNull();
  });
  it("detects a completed dependency without a stored result or approval",async()=>{
    const project=await createProject();
    await bindings.DB.prepare("UPDATE orchestration_steps SET status='completed' WHERE project_id=? AND step_key='research'").bind(project.id).run();
    await call(`/api/projects/${project.id}/start`,{});
    expect((await view(project.id)).steps.find(s=>s.stepKey==="analysis")).toMatchObject({failureCode:"HANDOFF_INCOMPLETE",resultId:null});
  });
  it("replays the same plan without duplicating project workflows",async()=>{
    const key=crypto.randomUUID(), first=await call("/api/projects",plan,key), second=await call("/api/projects",plan,key);
    expect(first.status).toBe(201);expect(second.status).toBe(200);
    const a=await first.json() as View,b=await second.json() as View; expect(b.id).toBe(a.id);expect(b.replayed).toBe(true);
    expect((await call("/api/projects",{...plan,name:"Different"},key)).status).toBe(409);
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM orchestration_steps WHERE project_id=?").bind(a.id).first()).toEqual({n:2});
  });
  it("does not start without an executor or Governor authorization",async()=>{
    const project=await createProject();
    expect((await call(`/api/projects/${project.id}/start`,{},crypto.randomUUID(),{...runtime,PROJECT_ICV_EXECUTOR:undefined})).status).toBe(503);
    expect((await call(`/api/projects/${project.id}/start`,{},crypto.randomUUID(),runtime,"synthetic-operator-token")).status).toBe(403);
    expect((await view(project.id)).status).toBe("queued");
  });
  it("allows only one concurrent claim",async()=>{
    const project=await createProject();
    const now=new Date().toISOString();
    await bindings.DB.prepare("UPDATE orchestration_projects SET status='running',updated_at=? WHERE id=?").bind(now,project.id).run();
    await Promise.all([processProject(runtime,project.id),processProject(runtime,project.id)]);
    const current=await view(project.id), research=current.steps.find((s)=>s.stepKey === "research")!;
    expect(research.status).toBe("review");
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM orchestration_results WHERE step_id=?").bind(research.id).first()).toEqual({n:1});
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM icv_assignments WHERE workflow_id=?").bind(research.workflowId).first()).toEqual({n:1});
  });
});

describe("project recovery and fencing", () => {
  const single = { name:"Synthetic analysis project",module:"max-sport",steps:[{key:"analysis",name:"Analyze input",capability:"analysis",dependsOn:[]}] };
  async function running() {
    const response=await call("/api/projects",single);expect(response.status).toBe(201);
    const project=await response.json() as View;
    await bindings.DB.prepare("UPDATE orchestration_projects SET status='running',updated_at=? WHERE id=?").bind(new Date().toISOString(),project.id).run();
    return project;
  }
  it("isolates project execution details and lists between Governor owners", async () => {
    const project = await running(), token = "synthetic-second-governor-token";
    expect((await call("/api/projects/"+project.id,undefined,crypto.randomUUID(),runtime,token)).status).toBe(404);
    const page = await (await call("/api/projects",undefined,crypto.randomUUID(),runtime,token)).json() as {items:{id:string}[]};
    expect(page.items.some(row=>row.id===project.id)).toBe(false);
  });
  it("escalates an ambiguous 503 even with an idempotency key",async()=>{
    const project=await running(), calls:string[]=[];
    const adapter={fetch:async (_url:string,init:RequestInit)=>{
      const body=JSON.parse(init.body as string); calls.push((init.headers as Record<string,string>)["Idempotency-Key"]!);
      return calls.length===1 ? new Response("temporary",{status:503}) : Response.json({projectId:body.projectId,stepId:body.stepId,assignmentId:body.assignmentId,icvId:body.icvId,summary:"Recovered",payload:{value:1}});
    }} as unknown as Fetcher;
    const configured={...runtime,PROJECT_ICV_EXECUTOR:adapter};
    await processProject(configured,project.id);
    await processProject(configured,project.id);
    const current=await view(project.id), step=current.steps[0]!;
    expect(step).toMatchObject({status:"failed",failureCode:"RECONCILIATION_REQUIRED",resultId:null});
    expect((await call(`/api/projects/${project.id}/steps/${step.id}/retry`,{reason:"ID alone"},crypto.randomUUID(),configured)).status).toBe(409);
    expect(calls).toEqual([step.id]);
  });
  it("rejects the stale result after an expired lease is reclaimed",async()=>{
    const project=await running();
    let unblock!:()=>void, started!:()=>void;
    const wait=new Promise<void>((resolve)=>{unblock=resolve;});
    const entered=new Promise<void>((resolve)=>{started=resolve;});
    let calls=0;
    const adapter={fetch:async (_url:string,init:RequestInit)=>{
      const body=JSON.parse(init.body as string), attempt=++calls;
      if (attempt===1) {started();await wait;}
      return Response.json({projectId:body.projectId,stepId:body.stepId,assignmentId:body.assignmentId,icvId:body.icvId,summary:`Attempt ${attempt}`,payload:{attempt}});
    }} as unknown as Fetcher;
    const configured={...runtime,PROJECT_ICV_EXECUTOR:adapter};
    const stale=processProject(configured,project.id);await entered;
    await bindings.DB.prepare("UPDATE orchestration_steps SET lease_expires_at='2000-01-01T00:00:00.000Z' WHERE project_id=?").bind(project.id).run();
    await processProject(configured,project.id);unblock();await stale;
    const current=await view(project.id);
    expect(current.steps[0]).toMatchObject({status:"failed",failureCode:"RECONCILIATION_REQUIRED",resultId:null});
    expect(calls).toBe(1);
    expect(current.events.map((event)=>event.eventType)).toContain("step_reclaimed");
  });
  it("discards a successful result when capability is suspended in flight", async () => {
    const project = await running();
    const adapter = { fetch: async (_url: string, init: RequestInit) => {
      const b = JSON.parse(String(init.body));
      await bindings.DB.prepare("UPDATE icv_registry SET status='suspended' WHERE id=?").bind(b.icvId).run();
      return Response.json({...b, summary:"Late success",payload:{value:1}});
    }} as unknown as Fetcher;
    try {
      await processProject({...runtime,PROJECT_ICV_EXECUTOR:adapter},project.id);
      const current = await view(project.id);
      expect(current.status).toBe("failed");
      expect(current.steps[0]?.resultId).toBeNull();
    } finally { await bindings.DB.prepare("UPDATE icv_registry SET status='active' WHERE id='analysis-icv'").run(); }
  });
  it("fails a project when an ICV is suspended before its step is claimed",async()=>{
    const project=await running();
    await bindings.DB.prepare("UPDATE icv_registry SET status='suspended' WHERE id='analysis-icv'").run();
    try { await processProject(runtime,project.id); expect((await view(project.id)).status).toBe("failed"); }
    finally { await bindings.DB.prepare("UPDATE icv_registry SET status='active' WHERE id='analysis-icv'").run(); }
  });
  it("pauses a production project when the originating authorization is unavailable",async()=>{
    const project=await running();
    await processProject({...runtime,ENV:"production",ENVIRONMENT:"production",PROJECT_ORCHESTRATION_ENABLED:"true"},project.id);
    expect((await view(project.id)).status).toBe("paused");
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM orchestration_results WHERE step_id=?").bind(project.steps[0]!.id).first()).toEqual({n:0});
  });
});

it("waits for the actual reader's crawl delay before retrying a research project",async()=>{
  let now=Date.now();
  const clock=vi.spyOn(Date,"now").mockImplementation(()=>now);
  const storage=new Map<string,unknown>();
  const state={storage:{get:async(key:string)=>storage.get(key),put:async(key:string,value:unknown)=>{storage.set(key,value);}},
    blockConcurrencyWhile:async<T>(fn:()=>Promise<T>)=>fn()} as unknown as DurableObjectState;
  const browser=vi.fn(async()=>Response.json({success:true,result:"Synthetic regulator excerpt for review."}));
  const reader=new WebDomainReader(state,{WEB_ALLOWED_DOMAINS:"agency.gov",BROWSER:{quickAction:browser} as unknown as Pick<BrowserRun,"quickAction">});
  const namespace={idFromName:(name:string)=>name,get:()=>({fetch:(url:string,init:RequestInit)=>reader.fetch(new Request(url,init))})} as unknown as DurableObjectNamespace;
  const sourceEnv={WEB_DOMAIN_READER:namespace,WEB_ALLOWED_DOMAINS:"agency.gov",RESEARCH_SOURCE_CATALOG:JSON.stringify([{url:"https://agency.gov/rules",title:"Synthetic regulations",source:"Synthetic agency",publishedAt:new Date(now-1000).toISOString(),keywords:["synthetic","regulations"]}])};
  const source={fetch:(url:string,init:RequestInit)=>sourceGateway.fetch(new Request(url,init),sourceEnv)} as unknown as Fetcher;
  const configured={...runtime,RESEARCH_SOURCE:source};
  vi.stubGlobal("fetch",vi.fn(async(url:string)=>{
    expect(url).toBe("https://agency.gov/robots.txt");
    return new Response("User-agent: MAXInternet\nCrawl-delay: 30\n");
  }));
  try {
    const input={name:"Synthetic project",module:"max-sport",steps:[{key:"research",name:"Research synthetic regulations",capability:"research",dependsOn:[]}]};
    const created=await call("/api/projects",input,crypto.randomUUID(),configured);expect(created.status).toBe(201);
    const project=await created.json() as View;
    const started=Date.now();
    expect((await call(`/api/projects/${project.id}/start`,{},crypto.randomUUID(),configured)).status).toBe(202);
    const pending=await bindings.DB.prepare("SELECT status,attempts,next_attempt_at FROM orchestration_steps WHERE project_id=?").bind(project.id).first<{status:string;attempts:number;next_attempt_at:string}>();
    expect(pending).toMatchObject({status:"pending",attempts:1});
    expect(Date.parse(pending!.next_attempt_at)).toBeGreaterThanOrEqual(started+30_000);
    await processProject(configured,project.id);expect(browser).not.toHaveBeenCalled();
    now+=30_001;
    await bindings.DB.prepare("UPDATE orchestration_steps SET next_attempt_at='2000-01-01T00:00:00.000Z' WHERE project_id=?").bind(project.id).run();
    await processProject(configured,project.id);
    const current=await view(project.id);
    expect(current.steps[0]?.status).toBe("review");
    expect(browser).toHaveBeenCalledOnce();
    expect(await bindings.DB.prepare("SELECT summary FROM orchestration_results WHERE step_id=?").bind(current.steps[0]!.id).first()).toEqual({summary:"Source excerpts collected for review."});
  } finally {vi.unstubAllGlobals();clock.mockRestore();}
});

describe("project controls", () => {
  it("replays concurrent start requests and creates one execution",async()=>{
    const project=await createProject(),key=crypto.randomUUID();
    const responses=await Promise.all([call(`/api/projects/${project.id}/start`,{},key),call(`/api/projects/${project.id}/start`,{},key)]);
    expect(responses.map((r)=>r.status).sort()).toEqual([200,202]);
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM orchestration_starts WHERE project_id=?").bind(project.id).first()).toEqual({n:1});
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM orchestration_results r JOIN orchestration_steps s ON s.id=r.step_id WHERE s.project_id=?").bind(project.id).first()).toEqual({n:1});
  });
  it("rejects reviews before a result and replays an approved review",async()=>{
    const project=await createProject(),step=project.steps.find((s)=>s.stepKey==='research')!;
    expect((await call(`/api/projects/${project.id}/steps/${step.id}/review`,{reason:"Premature"})).status).toBe(409);
    await call(`/api/projects/${project.id}/start`,{});
    const key=crypto.randomUUID(),body={reason:"Checked source"};
    expect((await call(`/api/projects/${project.id}/steps/${step.id}/review`,body,key)).status).toBe(200);
    const replay=await call(`/api/projects/${project.id}/steps/${step.id}/review`,body,key);
    expect((await replay.json() as View).replayed).toBe(true);
    expect((await call(`/api/projects/${project.id}/steps/${step.id}/review`,{reason:"Different"},key)).status).toBe(409);
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM orchestration_reviews WHERE step_id=?").bind(step.id).first()).toEqual({n:1});
  });
  it("resumes a paused project with a fresh Governor session",async()=>{
    const project=await createProject(),now=Date.now(),sessionId=crypto.randomUUID();
    await bindings.DB.prepare("UPDATE orchestration_projects SET status='paused' WHERE id=?").bind(project.id).run();
    await bindings.DB.prepare("INSERT INTO staff_sessions(id,user_id,role,created_at,expires_at) VALUES(?,?,'Governor',?,?)").bind(sessionId,"governor",now,now+60000).run();
    const production={...runtime,ENV:"production",ENVIRONMENT:"production",PROJECT_ORCHESTRATION_ENABLED:"true",STAFF_JWT_SECRET:"synthetic-only-signing-key-at-least-32-characters"};
    const token=await signStaffJwt(production,{userId:"governor",role:"Governor",sessionId,tokenId:crypto.randomUUID()});
    expect((await call(`/api/projects/${project.id}/start`,{},crypto.randomUUID(),production,token)).status).toBe(202);
    expect((await view(project.id)).steps.find((s)=>s.stepKey==='research')?.status).toBe("review");
  });
});

describe("project authorization changes during execution",()=>{
  it("does not let a revoked owner's late response pause or overwrite a resumed session",async()=>{
    const input={ name:"Authorization fencing",module:"max-sport",steps:[{key:"analysis",name:"Analyze input",capability:"analysis",dependsOn:[]}] };
    const created=await call("/api/projects",input);const project=await created.json() as View;
    const now=Date.now(), firstSession=crypto.randomUUID(), nextSession=crypto.randomUUID();
    for (const session of [firstSession,nextSession]) await bindings.DB.prepare("INSERT INTO staff_sessions(id,user_id,role,created_at,expires_at) VALUES(?,?,'Governor',?,?)").bind(session,"governor",now,now+60000).run();
    await bindings.DB.prepare("UPDATE orchestration_projects SET status='running',session_id=? WHERE id=?").bind(firstSession,project.id).run();
    let unblock!:()=>void, entered!:()=>void, calls=0;
    const waiting=new Promise<void>((resolve)=>{unblock=resolve;}), started=new Promise<void>((resolve)=>{entered=resolve;});
    const adapter={fetch:async (_url:string,init:RequestInit)=>{const body=JSON.parse(init.body as string),attempt=++calls;
      if (attempt===1) {entered();await waiting;}
      return Response.json({projectId:body.projectId,stepId:body.stepId,assignmentId:body.assignmentId,icvId:body.icvId,summary:`Session ${attempt}`,payload:{attempt}});
    }} as unknown as Fetcher;
    const production={...runtime,ENV:"production",ENVIRONMENT:"production",PROJECT_ORCHESTRATION_ENABLED:"true",STAFF_JWT_SECRET:"synthetic-only-signing-key-at-least-32-characters",PROJECT_ICV_EXECUTOR:adapter};
    const stale=processProject(production,project.id);await started;
    await bindings.DB.prepare("UPDATE staff_sessions SET revoked_at=? WHERE id=?").bind(Date.now(),firstSession).run();
    await processProject(production,project.id);
    expect((await view(project.id)).status).toBe("paused");
    const token=await signStaffJwt(production,{userId:"governor",role:"Governor",sessionId:nextSession,tokenId:crypto.randomUUID()});
    expect((await call(`/api/projects/${project.id}/start`,{},crypto.randomUUID(),production,token)).status).toBe(202);
    unblock();await stale;
    const current=await view(project.id);
    expect(current.steps[0]).toMatchObject({status:"failed",failureCode:"RECONCILIATION_REQUIRED",resultId:null});
    expect(calls).toBe(1);
    const revokedToken=await signStaffJwt(production,{userId:"governor",role:"Governor",sessionId:firstSession,tokenId:crypto.randomUUID()});
    await expect(report(production,"analysis-icv",revokedToken)).rejects.toThrow("Governor required");
    const trace=await report(production,"analysis-icv",token);
    const recovered=trace?.observations.find(r=>r.assignmentId===current.steps[0]!.assignmentId);
    expect(recovered).toMatchObject({interrupted:true,projectId:project.id,resultId:current.steps[0]!.resultId});
    expect(await bindings.DB.prepare("SELECT summary FROM orchestration_results WHERE step_id=?").bind(current.steps[0]!.id).first()).toBeNull();
  });
  it("does not overwrite a child workflow cancelled during execution",async()=>{
    const input={ name:"Cancellation fencing",module:"max-sport",steps:[{key:"analysis",name:"Analyze input",capability:"analysis",dependsOn:[]}] };
    const created=await call("/api/projects",input);const project=await created.json() as View;
    await bindings.DB.prepare("UPDATE orchestration_projects SET status='running' WHERE id=?").bind(project.id).run();
    let unblock!:()=>void, entered!:()=>void;
    const waiting=new Promise<void>((resolve)=>{unblock=resolve;}), started=new Promise<void>((resolve)=>{entered=resolve;});
    const adapter={fetch:async (_url:string,init:RequestInit)=>{const body=JSON.parse(init.body as string);entered();await waiting;
      return Response.json({projectId:body.projectId,stepId:body.stepId,assignmentId:body.assignmentId,icvId:body.icvId,summary:"Late result",payload:{value:1}});
    }} as unknown as Fetcher;
    const run=processProject({...runtime,PROJECT_ICV_EXECUTOR:adapter},project.id);await started;
    const workflow=project.steps[0]!.workflowId;
    await bindings.DB.prepare("UPDATE workflows SET status='cancelled',revision=revision+1,payload=json_set(payload,'$.status','cancelled') WHERE workflow_id=?").bind(workflow).run();
    unblock();await run;
    expect(await bindings.DB.prepare("SELECT status FROM workflows WHERE workflow_id=?").bind(workflow).first()).toEqual({status:"cancelled"});
    expect((await view(project.id)).status).toBe("failed");
  });
});

describe("project review rejection",()=>{
  it("records rejection and prevents dependent execution",async()=>{
    const project=await createProject();await call(`/api/projects/${project.id}/start`,{});
    const step=(await view(project.id)).steps.find((item)=>item.stepKey==="research")!;
    const response=await call(`/api/projects/${project.id}/steps/${step.id}/review`,{reason:"Evidence incomplete",decision:"rejected"});
    expect(response.status).toBe(200);
    const current=await view(project.id);expect(current.status).toBe("failed");
    expect(current.steps.find((item)=>item.stepKey==="research")?.status).toBe("failed");
    expect(current.steps.find((item)=>item.stepKey==="analysis")?.status).toBe("pending");
    expect(await bindings.DB.prepare("SELECT decision FROM orchestration_reviews WHERE step_id=?").bind(step.id).first()).toEqual({decision:"rejected"});
  });
});

describe("project cancellation",()=>{
  it("stops in-flight work and rejects a late result",async()=>{
    const input={name:"Cancellation test",module:"max-games",steps:[{key:"analysis",name:"Analyze",capability:"analysis",dependsOn:[]}]};
    const project=await (await call("/api/projects",input)).json() as View;
    await bindings.DB.prepare("UPDATE orchestration_projects SET status='running' WHERE id=?").bind(project.id).run();
    let unblock!:()=>void, entered!:()=>void;
    const waiting=new Promise<void>((resolve)=>{unblock=resolve;}), started=new Promise<void>((resolve)=>{entered=resolve;});
    const adapter={fetch:async (_url:string,init:RequestInit)=>{const body=JSON.parse(init.body as string);entered();await waiting;
      return Response.json({projectId:body.projectId,stepId:body.stepId,assignmentId:body.assignmentId,icvId:body.icvId,summary:"Late result",payload:{value:1}});
    }} as unknown as Fetcher;
    const run=processProject({...runtime,PROJECT_ICV_EXECUTOR:adapter},project.id);await started;
    const key=crypto.randomUUID();
    expect((await call(`/api/projects/${project.id}/cancel`,{reason:"Stop the project"},key)).status).toBe(200);
    const replay=await call(`/api/projects/${project.id}/cancel`,{reason:"Stop the project"},key);
    expect((await replay.json() as View).replayed).toBe(true);
    unblock();await run;
    const current=await view(project.id);expect(current.status).toBe("cancelled");
    expect(current.steps[0]?.status).toBe("failed");expect(current.steps[0]?.resultId).toBeNull();
    expect(await bindings.DB.prepare("SELECT status FROM workflows WHERE workflow_id=?").bind(current.steps[0]!.workflowId).first()).toEqual({status:"cancelled"});
    expect(current.events.map((event)=>event.eventType)).toContain("cancellation_recorded");
  });
});

describe("manual project recovery",()=>{
  it("retries a failed step after its ICV is reactivated and retains failure history",async()=>{
    const input={name:"Retry project",module:"max-games",steps:[{key:"analysis",name:"Analyze",capability:"analysis",dependsOn:[]}]};
    const project=await (await call("/api/projects",input)).json() as View;
    await bindings.DB.prepare("UPDATE orchestration_projects SET status='running' WHERE id=?").bind(project.id).run();
    await bindings.DB.prepare("UPDATE icv_registry SET status='suspended' WHERE id='analysis-icv'").run();
    try { await processProject(runtime,project.id); }
    finally { await bindings.DB.prepare("UPDATE icv_registry SET status='active' WHERE id='analysis-icv'").run(); }
    let current=await view(project.id);expect(current.status).toBe("failed");const step=current.steps[0]!;
    const key=crypto.randomUUID();
    const adapter={fetch:async(_url:string,init:RequestInit)=>{const body=JSON.parse(init.body as string);return Response.json({projectId:body.projectId,stepId:body.stepId,assignmentId:body.assignmentId,icvId:body.icvId,summary:"Recovered",payload:{value:1}});}} as unknown as Fetcher;
    const response=await call(`/api/projects/${project.id}/steps/${step.id}/retry`,{reason:"Executor restored"},key,{...runtime,PROJECT_ICV_EXECUTOR:adapter});
    expect(response.status).toBe(202);
    current=await view(project.id);expect(current.steps[0]?.status).toBe("review");
    expect(current.events.map((item)=>item.eventType)).toEqual(expect.arrayContaining(["step_failed","step_retry_requested","result_stored"]));
    const replay=await call(`/api/projects/${project.id}/steps/${step.id}/retry`,{reason:"Executor restored"},key,{...runtime,PROJECT_ICV_EXECUTOR:adapter});
    expect((await replay.json() as View).replayed).toBe(true);
  });
  it("does not overwrite an immutable rejected result through retry",async()=>{
    const project=await createProject();await call(`/api/projects/${project.id}/start`,{});
    const step=(await view(project.id)).steps.find((item)=>item.stepKey==="research")!;
    await call(`/api/projects/${project.id}/steps/${step.id}/review`,{reason:"Evidence incomplete",decision:"rejected"});
    expect((await call(`/api/projects/${project.id}/steps/${step.id}/retry`,{reason:"Try again"})).status).toBe(409);
    const revised={...plan,reworkOf:step.resultId,name:"Revised research"},key=crypto.randomUUID();
    expect((await call("/api/projects",revised,key,runtime,"synthetic-second-governor-token")).status).toBe(404);
    const replacement=await (await call("/api/projects",revised,key)).json() as View;
    expect(replacement.status).toBe("queued");
    expect(replacement.events).toContainEqual(expect.objectContaining({eventType:"rework_requested",details:expect.objectContaining({
      projectId:project.id,assignmentId:step.assignmentId,resultId:step.resultId,icvId:"research-icv"})}));
    expect((await (await call("/api/projects",revised,key)).json() as View).id).toBe(replacement.id);
    await call(`/api/projects/${replacement.id}/start`,{});
    const fresh=(await view(replacement.id)).steps.find(s=>s.stepKey==="research")!;
    expect(fresh.status).toBe("review");expect(fresh.assignmentId).not.toBe(step.assignmentId);
    expect((await view(project.id)).steps.find(s=>s.id===step.id)).toMatchObject({status:"failed",resultId:step.resultId});
  });
});

describe("parallel project failure",()=>{
  it("fences a sibling's old execution before manual recovery resumes the project",async()=>{
    const input={name:"Parallel project",module:"max-media",steps:[
      {key:"analysis",name:"Analyze",capability:"analysis",dependsOn:[]},
      {key:"writing",name:"Write",capability:"writing",dependsOn:[]}
    ]};
    const project=await (await call("/api/projects",input)).json() as View;
    await bindings.DB.prepare("UPDATE orchestration_steps SET created_at=CASE step_key WHEN 'analysis' THEN '2000-01-01' ELSE '2000-01-02' END WHERE project_id=?").bind(project.id).run();
    await bindings.DB.prepare("UPDATE orchestration_projects SET status='running' WHERE id=?").bind(project.id).run();
    let unblock!:()=>void, entered!:()=>void;
    const waiting=new Promise<void>((resolve)=>{unblock=resolve;}), started=new Promise<void>((resolve)=>{entered=resolve;});
    const oldAdapter={fetch:async(_url:string,init:RequestInit)=>{const body=JSON.parse(init.body as string);entered();await waiting;
      return Response.json({projectId:body.projectId,stepId:body.stepId,assignmentId:body.assignmentId,icvId:body.icvId,summary:"Stale",payload:{value:1}});
    }} as unknown as Fetcher;
    const old=processProject({...runtime,PROJECT_ICV_EXECUTOR:oldAdapter},project.id);await started;
    await bindings.DB.prepare("UPDATE icv_registry SET status='suspended' WHERE id='writer-icv'").run();
    try { await processProject(runtime,project.id); }
    finally { await bindings.DB.prepare("UPDATE icv_registry SET status='active' WHERE id='writer-icv'").run(); }
    let current=await view(project.id);expect(current.status).toBe("failed");
    expect(current.steps.find((step)=>step.stepKey==="analysis")?.status).toBe("pending");
    const failed=current.steps.find((step)=>step.stepKey==="writing")!;
    const recovered={fetch:async(_url:string,init:RequestInit)=>{const body=JSON.parse(init.body as string);
      return Response.json({projectId:body.projectId,stepId:body.stepId,assignmentId:body.assignmentId,icvId:body.icvId,summary:"Recovered",payload:{value:2}});
    }} as unknown as Fetcher;
    expect((await call(`/api/projects/${project.id}/steps/${failed.id}/retry`,{reason:"Restored"},crypto.randomUUID(),{...runtime,PROJECT_ICV_EXECUTOR:recovered})).status).toBe(202);
    unblock();await old;current=await view(project.id);
    const analysis=current.steps.find((step)=>step.stepKey==="analysis")!;
    expect(analysis).toMatchObject({status:"failed",failureCode:"RECONCILIATION_REQUIRED",resultId:null});
  });
});

describe("project retry exhaustion",()=>{
  it("fails a pending step that already exhausted its claims",async()=>{
    const input={name:"Exhausted project",module:"max-sport",steps:[{key:"analysis",name:"Analyze",capability:"analysis",dependsOn:[]}]};
    const project=await (await call("/api/projects",input)).json() as View;
    await bindings.DB.prepare("UPDATE orchestration_projects SET status='running' WHERE id=?").bind(project.id).run();
    await bindings.DB.prepare("UPDATE orchestration_steps SET attempts=3,next_attempt_at='2000-01-01T00:00:00.000Z' WHERE project_id=?").bind(project.id).run();
    await processProject(runtime,project.id);
    expect((await view(project.id)).status).toBe("failed");
    expect(await bindings.DB.prepare("SELECT failure_code FROM orchestration_steps WHERE project_id=?").bind(project.id).first()).toEqual({failure_code:"RETRIES_EXHAUSTED"});
  });
});

it('reconstructs concurrent assignments under the same identity and isolates owners and units',async()=>{
  await reset();
  await seed();
  const projects=await Promise.all([createProject(),createProject()]);
  await Promise.all(projects.map(p=>call(`/api/projects/${p.id}/start`,{})));
  const trace=await report(runtime);
  expect(trace?.available).toBe(true);
  expect(trace?.observations.map(r=>r.projectId).sort()).toEqual(projects.map(p=>p.id).sort());
  expect(new Set(trace?.observations.map(r=>r.assignmentId)).size).toBe(2);
  expect(await report({...runtime})).toEqual(trace);
  const other=(env as unknown as {OTHER_DB:D1Database}).OTHER_DB;
  await applyD1Migrations(other,bindings.TEST_MIGRATIONS);
  await other.exec((env as unknown as {TEST_RUNTIME_SEED:string}).TEST_RUNTIME_SEED);
  expect((await report({...runtime,DB:other}))?.observations).toEqual([]);
  expect((await report(runtime,'analysis-icv'))?.observations).toEqual([]);
  expect((await report(runtime,'research-icv','synthetic-second-governor-token'))?.observations).toEqual([]);
  await expect(report(runtime,'research-icv','synthetic-operator-token')).rejects.toThrow('Governor required');
  await bindings.DB.prepare("UPDATE icv_registry SET status='suspended' WHERE id='research-icv'").run();
  expect(await report(runtime)).toMatchObject({available:false,registration:'suspended',observations:trace!.observations});
});

it('compares repeated tasks across assignment windows without scoring rejection as execution failure',async()=>{
  await reset();
  await seed();
  for(const decision of ['approved','rejected']) {
    const p=await createProject();
    await call(`/api/projects/${p.id}/start`,{});
    const step=p.steps.find(s=>s.stepKey==='research')!;
    await call(`/api/projects/${p.id}/steps/${step.id}/review`,{decision,reason:'Synthetic review'});
  }
  const latest=(await report(runtime))!.observations[0]!;
  const compare=()=>report(runtime,'research-icv','synthetic-test-token',new Date(latest.assignedAt));
  const trace=await compare();
  expect(await compare()).toEqual(trace);
  expect(trace?.baselines).toMatchObject([{previous:{approval:{value:1}},current:{rejected:1,failures:0,attribution:{value:1},correctness:null,calibration:null}}]);
  expect(trace?.baselines?.[0].changes).toContainEqual({metric:'approval',delta:-1,regression:true});
  expect(trace?.projectBaselines).toHaveLength(2);
  const project = trace!.projectBaselines!.find(group => group.projectId === latest.projectId)!;
  expect(project.baselines).toMatchObject([{ previous:{assignments:0}, current:{assignments:1,rejected:1} }]);
  expect(project.baselines[0]!.changes.every(change => change.delta === null)).toBe(true);
  await bindings.DB.prepare("UPDATE orchestration_reviews SET actor='unrelated' WHERE step_id=?").bind(latest.stepId).run();
  const reread = await compare();
  expect(reread?.observations[0]).toMatchObject({review:null, reviewer:null, reviewedAt:null});
  expect(reread?.baselines?.[0].current).toMatchObject({unreviewed:1, approval:{value:null}});
  const byProject = reread!.projectBaselines!;
  expect(byProject.find(row => row.projectId === latest.projectId)?.baselines[0]?.current)
    .toMatchObject({unreviewed:1, approval:{value:null}});
  expect(byProject.find(row => row.projectId !== latest.projectId))
    .toEqual(trace!.projectBaselines!.find(row => row.projectId !== latest.projectId));
});

it('replays fixed records with incomplete, disputed and failed outcomes independently',async()=>{
  await reset();
  await seed();
  const citation={id:'ref',source:'Fixture',url:'https://agency.gov/rules',contentSha256:'a'.repeat(64),
    publishedAt:'2025-01-01',accessedAt:'2025-01-02'};
  const draft={completedBy:'research-icv',findings:[{text:'Claim awaiting verification',citation:'ref'}],citations:[citation]};
  for(const [index,payload] of [draft,{...draft,citations:[]},{...draft,citations:[citation,citation]},null].entries()) {
    const p=await createProject();
    const step=p.steps.find(s=>s.stepKey==='research')!;
    const time=`2025-02-0${index+1}T00:00:00.000Z`;
    // Replay archived shapes through the normal D1 assignment/result/review triggers.
    await bindings.DB.prepare("UPDATE orchestration_projects SET status='running' WHERE id=?").bind(p.id).run();
    await bindings.DB.prepare(`UPDATE orchestration_steps SET status='running',lease_owner='fixture',attempts=1,
      lease_expires_at='2099-01-01',updated_at=? WHERE id=?`).bind(time,step.id).run();
    if (!payload) {
      await bindings.DB.prepare("UPDATE orchestration_steps SET status='failed',failure_code='SOURCE_UNAVAILABLE' WHERE id=?").bind(step.id).run();
      continue;
    }
    await bindings.DB.prepare('INSERT INTO orchestration_results VALUES(?,?,?,?,?,?)')
      .bind(crypto.randomUUID(),step.id,'fixture','Fixture',JSON.stringify(payload),time).run();
    if(index===0) await call(`/api/projects/${p.id}/steps/${step.id}/review`,{decision:'rejected',reason:'Claim disputed despite citation'});
  }
  const read=()=>report(runtime,'research-icv','synthetic-test-token',new Date('2025-02-02'));
  const snapshot=await read();
  expect(await read()).toEqual(snapshot);
  expect(snapshot?.baselines).toMatchObject([{previous:{rejected:1,attribution:{value:1},correctness:null},
    current:{failures:1,unreviewed:2,missingEvidence:2,delivery:{count:2,total:3},approval:{value:null},completeness:{value:0}}}]);
  expect(snapshot?.baselines?.[0].changes).toContainEqual({metric:'attribution',delta:-1,regression:true});
});


it("continues scheduled recovery in another space after a project read fails", async () => {
  await reset();
  await seed();
  const first = await createProject();
  const second = await (await call("/api/projects", { ...plan, module: "portal-os1" })).json<View>();
  for (const [index, project] of [first, second].entries()) {
    await bindings.DB.prepare("UPDATE orchestration_projects SET status='running', updated_at=? WHERE id=?")
      .bind(`2025-01-0${index + 1}`, project.id).run();
  }
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const db = new Proxy(bindings.DB, {
    get(target, key) {
      if (key === "prepare") return (sql: string) => {
        const stmt = target.prepare(sql);
        if (!sql.includes("SELECT id,actor,session_id,status FROM orchestration_projects")) return stmt;
        return { bind(id: string) {
          if (id === first.id) throw new Error("Synthetic read failure");
          return stmt.bind(id);
        }};
      };
      return Reflect.get(target, key);
    },
  });
  try {
    await recoverProjects({ ...runtime, DB: db });
    expect(log).toHaveBeenCalledWith("Project recovery failed", { projectId: first.id });
    expect((await view(first.id)).steps.every(step => !step.resultId)).toBe(true);
    expect((await view(second.id)).steps.find(step => step.stepKey === "research")?.status).toBe("review");
  } finally { log.mockRestore(); }
});

it.each(["queue", "start", "cancel"])("refuses %s when the session ends between sign-in and persistence", async action => {
  await reset();
  await seed();
  const project = await createProject();
  const sessionId = crypto.randomUUID(), now = Date.now();
  const production = { ...runtime, ENV:"production", ENVIRONMENT:"production", PROJECT_ORCHESTRATION_ENABLED:"true",
    STAFF_JWT_SECRET:"synthetic-only-signing-key-at-least-32-characters" };
  await bindings.DB.prepare("INSERT INTO staff_sessions(id,user_id,role,created_at,expires_at) VALUES(?,?,'Governor',?,?)")
    .bind(sessionId,"governor",now,now+60000).run();
  const token = await signStaffJwt(production,{userId:"governor",role:"Governor",sessionId,tokenId:crypto.randomUUID()});
  let revoked = false;
  const db = new Proxy(bindings.DB, {
    get(target, key) {
      if (key === "prepare") return (sql: string) => {
        const stmt = target.prepare(sql);
        if (!sql.startsWith("SELECT user_id,role,expires_at,revoked_at FROM staff_sessions")) return stmt;
        return { bind(id: string) { return { async first() {
          const session = await stmt.bind(id).first();
          await target.prepare("UPDATE staff_sessions SET revoked_at=? WHERE id=?").bind(Date.now(),id).run();
          revoked = true;
          return session;
        } }; } };
      };
      if (key === "batch") return target.batch.bind(target);
      return Reflect.get(target,key);
    },
  });
  const ctx = createExecutionContext();
  const path = action === "queue" ? "" : `/${project.id}/${action}`;
  const response = await projectsApi(new Request(`https://portal.test/api/projects${path}`, {
    method:"POST", headers:{ Authorization:`Bearer ${token}`, "Content-Type":"application/json", "Idempotency-Key":crypto.randomUUID() },
    body:JSON.stringify(action === "queue" ? plan : action === "cancel" ? {reason:"Stop"} : {}),
  }),{...production,DB:db},ctx);
  await waitOnExecutionContext(ctx);
  expect(revoked).toBe(true);
  expect(response?.status).toBe(action === "queue" ? 503 : 409);
  expect(await bindings.DB.prepare("SELECT count(*) AS n FROM orchestration_projects").first()).toEqual({n:1});
  expect((await view(project.id)).status).toBe("queued");
});

it.each(["revoked_at", "expires_at"] as const)("pauses work waiting for review after session %s changes", async (column) => {
  await reset();
  await seed();
  const project = await createProject();
  const sessionId = crypto.randomUUID(), now = Date.now();
  await bindings.DB.prepare("INSERT INTO staff_sessions(id,user_id,role,created_at,expires_at) VALUES(?,?,'Governor',?,?)")
    .bind(sessionId,"governor",now,now+60000).run();
  const local = { ...runtime, STAFF_JWT_SECRET:"synthetic-only-signing-key-at-least-32-characters" };
  const jwt = await signStaffJwt(local,{userId:"governor",role:"Governor",sessionId,tokenId:crypto.randomUUID()});
  expect((await call(`/api/projects/${project.id}/start`,{},crypto.randomUUID(),local,jwt)).status).toBe(202);
  const before = await view(project.id);
  expect(before.steps.find(step => step.stepKey === "research")?.status).toBe("review");
  await recoverProjects(local);
  expect((await view(project.id)).status).toBe("running");
  await bindings.DB.prepare(`UPDATE staff_sessions SET ${column}=? WHERE id=?`).bind(now - 1,sessionId).run();
  await recoverProjects(local);
  await recoverProjects(local);
  const after = await view(project.id);
  expect(after.status).toBe("paused");
  expect(after.steps).toEqual(before.steps);
  expect(after.events.filter(event => event.eventType === "project_paused")).toHaveLength(1);
  expect(after.events.filter(event => event.eventType === "inputs_bound")).toHaveLength(1);
});

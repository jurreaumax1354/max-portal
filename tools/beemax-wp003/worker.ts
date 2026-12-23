// Synthetic-only entry. The production Worker does not import this module.
import { checkpointVersion } from "../../contracts/local-checkpoint";
import portal from "../../apps/worker/src/index";
import { staffIdentity } from "../../apps/worker/src/access";
import { readObject } from "../../apps/worker/src/customer-auth";
import { projectsApi } from "../../apps/worker/src/routes/projects";
import { ConversationRepository } from "../../apps/worker/src/bemax/conversation/repository";
import { ChatTurn, chatTurnId } from "../../apps/worker/src/bemax/conversation/turn";
import { liveWriter } from "../../apps/worker/src/session-write";
import { operationHash } from "../../apps/worker/src/project-evidence";
import { barrier, configured, currentGovernor, resolveHost, type LocalEnv, type Plan } from "./host";
import { areaModel, dimensions, inputsFor, model, replay, reportRequested, transferKey, unitFor, stepFor, type Evidence } from "./replay";

const local = "/api/local-beemax-wp003";
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const idValid = (id: unknown): id is string => typeof id === "string" && /^[a-z0-9-]{1,128}$/i.test(id);
const briefing = (a: number, b: number) => `I can count two groups of synthetic crates: ${a} and ${b}. An Analysis ICV will add them on the local host if you approve this proposal below.`;

function interpret(prompt: string): [number, number] | null {
  const match = prompt.trim().match(/^how many crates (?:do i have|are there)(?: in total)? if i (?:add|combine) (\d{1,3}) and (\d{1,3})(?: crates)?[?.]?$/i);
  return match ? [Number(match[1]), Number(match[2])] : null;
}

const byId = (env: LocalEnv, id: string) => env.DB.prepare("SELECT * FROM wp003_plans WHERE id=?").bind(id).first<Plan>();
const view = (plan: Plan, sessionId: string) => ({
  id: plan.id, state: plan.state, operands: [plan.left_count, plan.right_count],
  writer: reportRequested(plan.prompt),
  recipient: plan.state==="handoff" && plan.evidence && JSON.parse(plan.evidence).parent ? "Writer":"Review",
  area: !!dimensions(plan.prompt),
  handoff: plan.state==="handoff" && plan.evidence ? JSON.parse(plan.evidence).result.id : null,
  actionable: ["proposed","handoff"].includes(plan.state) && plan.expires_at > Date.now() && plan.session_id === sessionId,
  message: plan.message ?? (plan.state === "proposed" && plan.expires_at <= Date.now() ? "Proposal expired." : null),
  evidence: plan.state === "verified" && plan.evidence ? JSON.parse(plan.evidence) : null,
});

async function propose(request: Request, env: LocalEnv, owner: string, session: string) {
  const body = await readObject(request).catch(() => null);
  if (!body || Object.keys(body).some(key => key !== "conversationId" && key !== "message")
    || !idValid(body.conversationId) || typeof body.message !== "string" || body.message.length > 200)
    return json({ error: "This fixture accepts only a local conversation and a bounded request. Web search is unavailable." }, 400);
  const { conversationId, message } = body;
  const repository = new ConversationRepository(env.DB);
  if (!await repository.get(conversationId, owner)) return json({ error: "Conversation not found." }, 404);
  const key = request.headers.get("Idempotency-Key");
  if (!idValid(key)) return json({ error: "A request key is required." }, 400);
  const id = await chatTurnId(owner, conversationId, key);
  const turn = new ChatTurn(env.DB, owner, conversationId, id, session, message.trim(), false);
  const saved = await turn.replay();
  if (saved) return json({...saved,replayed:true,proposalId:id});
  const area = dimensions(message);
  const operands = area ?? interpret(message);
  if (!operands) return json({ error: "I could not identify the two crate counts. Try asking how many crates you have if you combine two groups." }, 422);
  const [a, b] = operands;
  await env.DB.prepare(`INSERT OR IGNORE INTO wp003_plans
    (id,conversation_id,owner,session_id,prompt,left_count,right_count,expires_at,state)
    SELECT ?,?,?,?,?,?,?,?,'proposed' WHERE ${liveWriter}`)
    .bind(id, conversationId, owner, session, message.trim(), a, b, Date.now() + 300_000, session, session, owner).run();
  const plan = await byId(env, id);
  if (!plan || plan.session_id !== session || plan.prompt !== message.trim())
    return json({ error: "The proposal no longer matches this request or session." }, 409);
  await turn.begin();
  return json(await turn.complete({ response: area ? `I can calculate the area of your ${a} by ${b} metre rectangle. After Analysis, you decide whether to send the result to Review for checking.${reportRequested(message)?" Writer needs separate approval to draft a report.":""}` : briefing(a,b), confidence: 0, memoriesUsed: [] }));
}

async function packet(env: LocalEnv, plan: Plan, projectId: string, parent?:Evidence, approved=false): Promise<Evidence> {
  const area = dimensions(plan.prompt);
  const step = stepFor(plan.prompt,plan.left_count,plan.right_count,!!parent,!!parent?.parent);
  const expectedModel = area ? areaModel : model;
  const project = await env.DB.prepare(`SELECT g.id approvalId,g.actor,g.request_key requestKey,g.created_at approvedAt,
    s.id stepId,s.workflow_id workflowId,s.assignment_id assignmentId,s.icv_id icvId,s.attempts,
    a.status assignmentState,o.status receiptStatus,o.request_hash requestHash,o.response,
    v.host,v.scope,v.checked,v.lease,v.expiry,r.id resultId,r.payload,e.id eventId,e.created_at storedAt
    FROM orchestration_projects p
    JOIN orchestration_starts g ON g.project_id=p.id AND g.actor=p.actor AND g.session_id=p.session_id
    JOIN orchestration_steps s ON s.project_id=p.id
    JOIN wp004_validation v ON v.step=s.id AND v.proposal=?
    JOIN icv_assignments a ON a.id=s.assignment_id AND a.workflow_id=s.workflow_id AND a.icv_id=s.icv_id
    JOIN project_icv_operations o ON o.step_id=s.id AND o.project_id=p.id
    JOIN orchestration_results r ON r.step_id=s.id
    JOIN orchestration_events e ON e.project_id=p.id AND e.step_id=s.id AND e.event_type='result_stored'
      AND json_extract(e.details,'$.resultId')=r.id
    WHERE p.id=? AND p.actor=? AND p.session_id=? AND s.step_key=? AND s.status=?
      AND g.request_key=?`)
    .bind(plan.id, projectId, plan.owner, plan.session_id, step.key, approved?"completed":"review", "wp003-start-" + plan.id)
    .first<Record<string, string> & { attempts: number }>();
  if (!project) throw new Error("No complete durable result, receipt and event were available");
  const p = project;
  const exactDispatch = { projectId, stepId: p.stepId, workflowId: p.workflowId, assignmentId: p.assignmentId,
    icvId: p.icvId, capability: step.capability, task: step.name, reviewedInputs: inputsFor(parent) };
  if (p.requestHash !== await operationHash({ ...env, PROJECT_ICV_PROVIDER_ID:"workers-ai", PROJECT_ICV_MODEL:expectedModel }, exactDispatch, null))
    throw new Error("The executor request identity does not match the approved inputs");
  const transfer = parent && await env.DB.prepare(`SELECT v.id,v.actor,v.decision,v.reviewed_at AS at,
      v.request_key requestKey,e.id eventId,r.id resultId FROM orchestration_reviews v
      JOIN orchestration_results r ON r.step_id=v.step_id
      JOIN orchestration_events e ON e.step_id=v.step_id AND e.event_type='review_recorded'
      AND json_extract(e.details,'$.reviewId')=v.id WHERE v.step_id=? AND v.project_id=?`)
      .bind(parent.assignment.stepId,projectId).first<NonNullable<Evidence["transfer"]>>();
  if (parent && !transfer) throw new Error("Missing handoff");
  return {
    version: area ? "wp004.area.v1" : "wp003.sum.v1",
    host: {host:p.host,scope:p.scope,checked:p.checked,lease:p.lease,expiry:Number(p.expiry)},
    ...(transfer ? {parent,transfer} : {}),
    proposal: { id: plan.id, conversationId: plan.conversation_id, owner: plan.owner, request: plan.prompt, operands: [plan.left_count, plan.right_count] },
    approval: { id: p.approvalId, actor: p.actor, projectId, requestKey: p.requestKey, at: p.approvedAt },
    assignment: { id: p.assignmentId, projectId, workflowId: p.workflowId, stepId: p.stepId,
      icvId: p.icvId, state: p.assignmentState, attempts: p.attempts },
    receipt: { status: p.receiptStatus, requestHash: p.requestHash, response: JSON.parse(p.response) },
    result: { id: p.resultId, stepId: p.stepId, payload: JSON.parse(p.payload) },
    stored: { eventId: p.eventId, projectId, stepId: p.stepId, resultId: p.resultId, at: p.storedAt },
  };
}

async function retain(env:LocalEnv,e:Evidence,write=false) {
  if (!env.CUSTODY) throw new Error("Custody unavailable");
  const raw = JSON.stringify(e);
  const response = await env.CUSTODY.fetch("https://custody.internal/"+e.proposal.id+"-"+e.host.scope,
    write?{method:"POST",body:raw}:{method:"GET"});
  if (!response.ok || await response.text()!==raw) throw new Error("Custody mismatch");
}

async function execute(request: Request, env: LocalEnv, plan: Plan, ctx: ExecutionContext) {
  let stage = "Project creation";
  try {
    const action = (path: string, key: string, body: unknown) => {
      const headers = new Headers({ "Content-Type":"application/json", "Idempotency-Key":key,
        Authorization:request.headers.get("Authorization") ?? "" });
      return new Request(new URL(path, request.url), { method:"POST", headers, body:JSON.stringify(body) });
    };
    const area = dimensions(plan.prompt);
    const expectedModel = area ? areaModel : model;
    const step = stepFor(plan.prompt,plan.left_count,plan.right_count);
    let projectId = plan.project_id;
    let parent: Evidence | undefined;
    if (projectId) {
      stage = "Analysis evidence verification";
      const prior:Evidence = JSON.parse(plan.evidence!);
      const first = await packet(env,plan,projectId,undefined,!!prior.parent);
      await retain(env,first);
      parent = prior.parent ? await packet(env,plan,projectId,first) : first;
      if (prior.parent) await retain(env,parent);
      replay(parent);
      if (!area || JSON.stringify(parent)!==plan.evidence) throw new Error("Intermediate result changed");
    } else {
      const init = await projectsApi(action("/api/projects", "wp003-create-" + plan.id, {
        name:area?"Synthetic rectangle":"Synthetic crate count", module:"wp003-fixture",
        steps:area?[step,stepFor(plan.prompt,plan.left_count,plan.right_count,true),
          ...(reportRequested(plan.prompt)?[stepFor(plan.prompt,plan.left_count,plan.right_count,true,true)]:[])]:[step],
      }), env, ctx);
      if (!init?.ok) throw new Error("Creation rejected");
      projectId = (await init.json() as { id: string }).id;
      if (!idValid(projectId)) throw new Error("Missing project identity");
      await env.DB.prepare("UPDATE wp003_plans SET project_id=? WHERE id=? AND state='executing' AND project_id IS NULL")
        .bind(projectId, plan.id).run();
    }
    await barrier(env,"authorized");
    stage = "Trusted host";
    const host = resolveHost(env, request, { ...plan, project_id:projectId }, ctx,parent);
    if (!host || !await currentGovernor(request, env, plan)) throw new Error("Host or authority unavailable");

    stage = parent?"Governor handoff authorization":"Governor start authorization";
    const jobs: Promise<unknown>[] = [];
    const stageContext = { waitUntil(job: Promise<unknown>) { jobs.push(job); } } as ExecutionContext;
    const start = await projectsApi(parent
      ? action(`/api/projects/${projectId}/steps/${parent.assignment.stepId}/review`, transferKey(parent),
        {decision:"approved",reason:"Governor confirmed local check of "+parent.result.id})
      : action(`/api/projects/${projectId}/start`, "wp003-start-" + plan.id, {}),
      { ...env, PROJECT_ICV_EXECUTOR:host, PROJECT_ICV_MODEL:expectedModel, PROJECT_ICV_PROVIDER_ID:"workers-ai" }, stageContext);
    if (!start?.ok) throw new Error("Start rejected");
    stage = "ICV execution";
    await Promise.all(jobs);
    const completed = await env.DB.prepare("SELECT 1 FROM project_icv_operations WHERE project_id=? AND status='completed'")
      .bind(projectId).first();
    if (!completed) throw new Error("No completed executor receipt");
    stage = "Result persistence";
    if (parent && JSON.stringify(await packet(env,plan,projectId,parent.parent,true))!==plan.evidence)
      throw new Error("Parent changed");
    const evidence = await packet(env, plan, projectId,parent);
    stage = "Independent replay";
    const count = replay(evidence);
    stage = "Evidence custody";
    await retain(env,evidence,true);
    await barrier(env,"persisted");
    stage = "Conversation publication";
    if (!await currentGovernor(request, env, plan)) throw new Error("Session changed");
    if (area && (!parent || (!parent.parent && reportRequested(plan.prompt)))) {
      await env.DB.prepare(`UPDATE wp003_plans SET state='handoff',evidence=?,message=?
        WHERE id=? AND state='executing'`).bind(JSON.stringify(evidence),
        parent ? `Review checked ${count} square metres. Send this checked result to Writer for a report?` : `Analysis calculated ${count} square metres. Approve sending this result to Review for a local check?`,plan.id).run();
      return;
    }
    if (!await publish(env,plan,evidence,plan.session_id,false)) throw new Error("Final evidence was not published");
  } catch {
    // Preserve receipts after an uncertain outcome. This path never retries.
    await env.DB.prepare("UPDATE wp003_plans SET state='failed',message=? WHERE id=? AND state='executing'")
      .bind(`${stage} did not complete. Inspect the local records before another attempt.`, plan.id).run();
  }
}

// Delivery has no executor binding or project mutation. The message ID is stable
// across normal delivery and recovery. Only the winning insert can advance the page.
async function publish(env:LocalEnv,plan:Plan,evidence:Evidence,session:string,recovery:boolean) {
    const state = recovery ? "blocked" : "executing";
    const area = dimensions(plan.prompt);
    const parent = evidence.parent;
    const count = replay(evidence);
    const draft = area ? evidence.result.payload.text : count + " crates";
    const message = recovery ? `You approved delivery of the retained draft. ${draft}${draft.endsWith(".") ? "" : "."} No new execution. Final review remains pending. Evidence: ${evidence.result.id}.` : parent?.parent ? `After three approvals, Analysis and Review agreed. Writer returned: ${evidence.result.payload.text} Replay matched. Draft pending review. Evidence: ${evidence.result.id}.` : area ? `After your two confirmations, Analysis calculated ${count} square metres for your ${area[0]} by ${area[1]} metre rectangle. Review checked the area and replay matched both local results. Final review remains pending. Evidence: ${evidence.result.id}.` : `You asked how many crates were in the two groups. After your confirmation, the local Analysis ICV counted ${count} crates in total (${plan.left_count} + ${plan.right_count}). Replay matched the stored result. Evidence: result ${evidence.result.id}. The synthetic project result remains awaiting review.`;
    // Publish the final receipt and the assistant message in one local D1 commit.
    const messageId = "wp003-result-" + plan.id;
    const at = new Date().toISOString();
    const approval = recovery ? {id:crypto.randomUUID(),actor:plan.owner,at,action:"deliver-only"} : undefined;
    const metadata = JSON.stringify({approval, proposalId:plan.id, resultId:evidence.result.id, eventId:evidence.stored.eventId });
    const [, verified] = await env.DB.batch([
      env.DB.prepare(`INSERT INTO bemax_messages(id,conversation_id,role,content,created_at,metadata)
        SELECT ?,c.id,'assistant',?,?,? FROM bemax_conversations c JOIN wp003_plans q ON q.conversation_id=c.id
        WHERE q.id=? AND q.state=? AND q.session_id=? AND c.owner_id=? AND q.owner=c.owner_id AND q.project_id=?
          AND q.evidence IS ? AND NOT EXISTS(SELECT 1 FROM bemax_messages WHERE id=?)
          AND EXISTS(SELECT 1 FROM staff_sessions WHERE id=? AND role='Governor') AND ${liveWriter}`)
        .bind(messageId,message,at,metadata,plan.id,state,plan.session_id,plan.owner,evidence.approval.projectId,plan.evidence,messageId,session,session,session,plan.owner),
      env.DB.prepare(`UPDATE wp003_plans SET state='verified', evidence=?, message=? WHERE id=? AND state=?
        AND EXISTS (SELECT 1 FROM bemax_messages WHERE id=? AND metadata=? AND conversation_id=wp003_plans.conversation_id)`)
        .bind(JSON.stringify(evidence),message,plan.id,state,messageId,metadata),
      env.DB.prepare(`INSERT OR REPLACE INTO wp005_pages(owner,proposal,active)
        SELECT owner,id,? FROM wp003_plans WHERE id=? AND state='verified' AND changes()=1`).bind(at,plan.id),
      env.DB.prepare(`UPDATE bemax_conversations SET updated_at=MAX(updated_at,?) WHERE id=?
        AND EXISTS (SELECT 1 FROM wp003_plans WHERE id=? AND state='verified') AND changes()=1`)
        .bind(at,plan.conversation_id,plan.id),
    ]);
    return verified?.meta.changes === 1;
}

// Rebuild the entire chain from project records, then compare every stage
// with its immutable supervisor copy. Never deliver an intermediate draft.
async function recoverable(env:LocalEnv,plan:Plan) {
  const project=plan.project_id;
  if (!project || plan.state!=="blocked") return null;
  const area=dimensions(plan.prompt);
  const report=reportRequested(plan.prompt);
  if (!area && !interpret(plan.prompt)) return null;
  const request=await env.DB.prepare(`SELECT 1 FROM bemax_messages WHERE id=? AND conversation_id=?
    AND role='user' AND content=? AND NOT EXISTS(SELECT 1 FROM bemax_messages WHERE id=?)`)
    .bind(plan.id,plan.conversation_id,plan.prompt,"wp003-result-"+plan.id).first();
  if (!request) return null;
  let evidence=await packet(env,plan,project,undefined,!!area);
  await retain(env,evidence);
  if (area) {
    evidence=await packet(env,plan,project,evidence,report);
    await retain(env,evidence);
    if (report) {
      evidence=await packet(env,plan,project,evidence);
      await retain(env,evidence);
    }
  }
  if ((evidence.parent ? JSON.stringify(evidence.parent) : null)!==plan.evidence) return null;
  replay(evidence);
  return evidence;
}

async function qualification(request: Request, env: LocalEnv, ctx: ExecutionContext, conversationId: string, owner: string, session: string) {
  const history = new ConversationRepository(env.DB);
  if (!await history.get(conversationId, owner)) return json({ error:"Conversation not found." },404);
  if (request.method === "GET") {
    const rows = await env.DB.prepare("SELECT * FROM wp003_plans WHERE conversation_id=? AND owner=? ORDER BY rowid DESC LIMIT 5")
      .bind(conversationId,owner).all<Plan>();
    return json(await Promise.all(rows.results.map(async plan => {
      if (plan.state==="blocked" && plan.project_id) {
        const draft=await recoverable(env,plan).catch(()=>null);
        if (draft) return {...view(plan,session), recovery:{resultId:draft.result.id,request:plan.prompt,
          text:draft.result.payload.text,eventId:draft.stored.eventId}};
      }
      if (plan.state==="verified" || plan.state==="handoff") {
        const evidence:Evidence = JSON.parse(plan.evidence ?? "null");
        if (evidence.proposal.id!==plan.id || evidence.proposal.conversationId!==conversationId
          || evidence.proposal.owner!==owner || evidence.approval.projectId!==plan.project_id
          || evidence.proposal.request!==plan.prompt || evidence.proposal.operands[0]!==plan.left_count
          || evidence.proposal.operands[1]!==plan.right_count
          || (plan.state==="verified" && (!!evidence.parent!==!!dimensions(plan.prompt)
            || !!evidence.parent?.parent!==reportRequested(plan.prompt))))
          throw new Error("Evidence context mismatch");
        replay(evidence);
        await retain(env,evidence);
      }
      return view(plan,session);
    })));
  }
  if (request.method !== "POST") return json({ error:"Method not allowed." },405);
  const body = await readObject(request).catch(() => null);
  if (!body || typeof body.action!=="string" || Object.keys(body).sort().join(",") !== (["handoff","recover"].includes(body.action)?"action,id,resultId":"action,id") || !idValid(body.id)
    || !["confirm","handoff","reject","cancel","recover"].includes(String(body.action))) return json({ error:"Explicit decision and proposal required." },400);
  const plan = await byId(env,body.id);
  if (!plan || plan.owner !== owner || plan.conversation_id !== conversationId)
    return json({ error:"Proposal not found." },404);
  if (body.action==="recover") {
    const draft=await recoverable(env,plan).catch(()=>null);
    if (!draft || draft.result.id!==body.resultId || !await publish(env,plan,draft,session,true))
      return json({error:"No matching undelivered verified result. No operation was started."},409);
    return json({state:"verified",deliveryOnly:true,resultId:draft.result.id});
  }
  if (plan.session_id !== session || plan.expires_at <= Date.now())
    return json({ error:"Proposal expired or session changed." },409);
  if (body.action==="handoff" && (!plan.evidence || !idValid(body.resultId) || JSON.parse(plan.evidence).result.id!==body.resultId))
    return json({error:"Review the exact result before transfer."},409);
  if (!(plan.state==="proposed" && body.action!=="handoff" || plan.state==="handoff" && body.action!=="confirm")) return json({ error:"Proposal already decided." },409);
  if (body.action==="handoff") {
    const previous:Evidence=JSON.parse(plan.evidence!);
    const scope=previous.parent?"writing":"review";
    const allowed=await env.DB.prepare(`SELECT 1 FROM icv_registry i JOIN capability_registry c ON c.default_icv_id=i.id
      WHERE i.id=? AND i.role=? AND c.capability_name=i.role AND i.status='active'
      AND i.supervisor='bemax' AND i.permissions='["read"]'`).bind(unitFor(scope),scope).first();
    if(!allowed){
      await env.DB.prepare(`UPDATE wp003_plans SET state='failed',message='Recipient authority unavailable. Nothing transferred.'
        WHERE id=? AND state='handoff' AND evidence IS ? AND ${liveWriter}`)
        .bind(plan.id,plan.evidence,session,session,owner).run();
      return json({error:"Recipient authority unavailable."},403);
    }
  }
  if (!env.CUSTODY) return json({error:"Evidence custodian unavailable."},503);
  const next = body.action === "cancel" ? "cancelled" : body.action === "reject" ? "rejected" :
    env.WP003_HOST === "enabled" ? "executing" : "blocked";
  const detail = next === "blocked" ? "Trusted local host is not configured. No new step ran." : null;
  const claimed = await env.DB.prepare(`UPDATE wp003_plans SET state=?,message=?
    WHERE id=? AND state=? AND evidence IS ? AND expires_at>? AND ${liveWriter}
      AND EXISTS (SELECT 1 FROM bemax_messages
        WHERE id='reply-' || wp003_plans.id AND conversation_id=wp003_plans.conversation_id AND role='assistant')`)
    .bind(next,detail,plan.id,plan.state,plan.evidence,Date.now(),session,session,owner).run();
  if (!claimed.meta.changes) return json({ error:"Proposal no longer actionable." },409);
  if (next === "executing") ctx.waitUntil(execute(request,env,plan,ctx));
  return json(view({ ...plan,state:next,message:detail },session),next === "executing" ? 202 : next === "blocked" ? 503 : 200);
}

// This hierarchy covers synthetic project result pages only. Never accept caller URLs.
async function checkpoint(request:Request,env:LocalEnv,owner:string,session:string) {
  if(request.method!=="POST") return json({error:"POST required"},405);
  const body=await readObject(request);
  if(Object.keys(body).length!==1) return json({error:"One command required"},400);
  const command=typeof body.command==="string"?body.command.trim().toUpperCase():"";
  if(command==="OPEN PORTAL") return json({href:"/"});
  const visiting=idValid(body.page);
  if(!visiting && command!=="OPEN LAST") return json({error:"Unknown command"},400);
  const saved=await env.DB.prepare("SELECT proposal,active FROM wp005_pages WHERE owner=?")
    .bind(owner).first<{proposal:string;active:string}>();
  const page=visiting?String(body.page):saved?.proposal;
  const plan=page && await byId(env,page);
  if(!plan || plan.owner!==owner || plan.state!=="verified" || !plan.evidence)
    return json({error:"No exact checkpoint"},404);
  const e:Evidence=JSON.parse(plan.evidence);
  replay(e);
  await retain(env,e);
  const reply=await env.DB.prepare(`SELECT content FROM bemax_messages m JOIN bemax_conversations c ON c.id=m.conversation_id
    WHERE c.owner_id=? AND c.id=? AND m.id=? AND m.role='assistant' AND json_extract(m.metadata,'$.resultId')=?`)
    .bind(owner,plan.conversation_id,"wp003-result-"+page,e.result.id).first<{content:string}>();
  if(!reply || reply.content!==plan.message || e.proposal.id!==page || e.proposal.conversationId!==plan.conversation_id
    || e.proposal.owner!==owner || e.approval.projectId!==plan.project_id) return json({error:"Page mismatch"},409);
  const active=visiting?new Date().toISOString():saved?.active;
  if(visiting){
    const updated=await env.DB.prepare(`INSERT OR REPLACE INTO wp005_pages(owner,proposal,active)
      SELECT ?,?,? WHERE ${liveWriter}`).bind(owner,page,active,session,session,owner).run();
    if(!updated.meta.changes) return json({error:"Session changed"},403);
  }
  return json({version:checkpointVersion,account:owner,project:plan.project_id,node:e.assignment.workflowId,page,checkpoint:e.result.id,
    state:plan.state,active,source:e.stored.eventId,conversation:plan.conversation_id,output:reply.content,
    href:"/portal/bemax?checkpoint="+encodeURIComponent(plan.id)});
}

export default {
  async fetch(request: Request, env: LocalEnv, ctx: ExecutionContext) {
    if (!configured(env)) return json({ error:"Synthetic adapter is not configured." },503);
    const { pathname } = new URL(request.url);
    if (pathname === "/wp003-health") return json({ scope:"synthetic-local" });
    const detail = request.method === "GET" && /^\/api\/projects\/([a-z0-9-]+)$/i.exec(pathname);
    if (detail || pathname === "/api/local-checkpoint" || pathname === "/api/bemax/chat" || pathname.startsWith(local + "/")) {
      try {
        const identity = await staffIdentity(request,env);
        if (!identity?.sessionId) return json({ error:"A current staff session is required." },401);
        if (identity.role !== "Governor") return json({ error:"Governor access is required." },403);
        if (detail) {
          const owned = await env.DB.prepare(
            "SELECT 1 FROM orchestration_projects WHERE id=? AND actor=? AND module='wp003-fixture'"
          ).bind(detail[1], identity.id).first();
          if (!owned) return json({ error: "Project unavailable" }, 404);
          return await portal.fetch(request, env, ctx);
        }
        if (pathname === "/api/local-checkpoint") return await checkpoint(request,env,identity.id,identity.sessionId);
        if (pathname === "/api/bemax/chat")
          return request.method === "POST" ? await propose(request,env,identity.id,identity.sessionId) : json({ error:"Method not allowed." },405);
        const conversationId = pathname.slice(local.length + 1);
        return idValid(conversationId) ? await qualification(request,env,ctx,conversationId,identity.id,identity.sessionId) : json({ error:"Conversation not found." },404);
      } catch {
        return json({ error:"The local proposal or conversation record could not be verified." },503);
      }
    }
    // No general command, provider or project mutation routes are reachable from this harness.
    if (request.method === "GET" && /^\/api\/(?:session|icvs|provenance|runtime\/health|providers\/health|topology|modules|approvals|telemetry|projects|bemax\/(?:memory|conversations(?:\/[^/]+\/messages)?))$/.test(pathname)
      || request.method === "POST" && /^\/api\/(?:auth\/(?:login|refresh|revoke)|bemax\/conversations)$/.test(pathname))
      return portal.fetch(request,env,ctx);
    return json({ error:"This route is unavailable in the synthetic preview." },404);
  },
} satisfies ExportedHandler<LocalEnv>;

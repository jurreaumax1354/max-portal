import { registeredDependency, approvedEvidence, claimCount, completedReceipt, readyDependencies, storedEvidence } from "../project-evidence.js";
import { factoryGrant } from "../factory-authority.js";
import { sha256, staffIdentity } from "../access.js";
import { readObject } from "../customer-auth.js";
import { capabilityTargets, parseProjectPlan, validProjectRef as idValid } from "../project-plan.js";
import { processProject } from "../project-orchestration.js";
import { ConversationRepository } from "../bemax/conversation/repository.js";
import { maxLayerSteps } from "../../../../icvs/max-layer.js";
import type { Env } from "../types.js";

const liveGovernor = `(? IS NULL OR EXISTS (SELECT 1 FROM staff_sessions auth WHERE auth.id=? AND auth.user_id=?
  AND auth.role='Governor' AND auth.revoked_at IS NULL AND auth.expires_at>(julianday('now')-2440587.5)*86400000))`;
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const keyValid = (value: string | null): value is string => !!value && /^[\x21-\x7e]{8,255}$/.test(value);
async function detail(env: Env, id: string) {
  const project = await env.DB.prepare(`SELECT id,name,module,status,actor,correlation_id AS correlationId,created_at AS createdAt,updated_at AS updatedAt
    FROM orchestration_projects WHERE id=?`).bind(id).first();
  if (!project) return null;
  const steps = await env.DB.prepare(`SELECT s.id,s.step_key AS stepKey,s.name,s.capability,s.icv_id AS icvId,s.workflow_id AS workflowId,
    s.assignment_id AS assignmentId,s.status,s.attempts,s.failure_code AS failureCode,r.id AS resultId,r.summary,r.payload
    FROM orchestration_steps s LEFT JOIN orchestration_results r ON r.step_id=s.id WHERE s.project_id=? ORDER BY s.created_at,s.step_key`).bind(id).all<Record<string, unknown>>();
  const edges = await env.DB.prepare(`SELECT s.step_key AS stepKey,dep.step_key AS dependsOn FROM orchestration_dependencies d
    JOIN orchestration_steps s ON s.id=d.step_id JOIN orchestration_steps dep ON dep.id=d.depends_on WHERE d.project_id=? ORDER BY s.step_key,dep.step_key`).bind(id).all();
  const events = await env.DB.prepare(`SELECT id,step_id AS stepId,event_type AS eventType,actor,correlation_id AS correlationId,details,created_at AS createdAt
    FROM orchestration_events WHERE project_id=? ORDER BY rowid`).bind(id).all<Record<string, unknown>>();
  const handoff = await env.DB.prepare("SELECT product_id AS productId,created_at AS createdAt FROM project_factory_handoffs WHERE project_id=?").bind(id).first();
  const discovery = await env.DB.prepare("SELECT template,raw_idea AS idea,preferred_format AS format FROM orchestration_max_layer WHERE project_id=?").bind(id).first();
  return { ...project, ...(discovery ? { discovery } : {}), factoryHandoff: handoff ?? null, steps: steps.results.map((step) => ({ ...step, payload: step.payload ? JSON.parse(step.payload as string) : null })),
    dependencies: edges.results, events: events.results.map((event) => ({ ...event, details: JSON.parse(event.details as string) })) };
}

export async function projectsApi(request: Request, env: Env, ctx: ExecutionContext): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (!/^\/api\/projects(?:\/|$)/.test(path)) return null;
  const identity = await staffIdentity(request, env);
  if (!identity) return json({ code: "AUTH_001", error: "Staff sign-in required" }, 401);
  if (identity.role !== "Governor") return json({ code: "AUTHZ_001", error: "Governor permission required" }, 403);
  const match = path.match(/^\/api\/projects\/([^/]+)(?:\/(start|cancel|review|factory-handoff|steps\/([^/]+)\/(?:review|retry)))?$/);
  if (path !== "/api/projects" && (!match || !idValid(match[1]!) || (match[3] && !idValid(match[3])))) return json({ error: "Project not found" }, 404);
  if (request.method === "POST" && !keyValid(request.headers.get("Idempotency-Key"))) return json({ error: "Idempotency-Key must contain 8–255 visible characters" }, 400);
  const key = request.headers.get("Idempotency-Key") ?? "";
  try {
    if (match && match[2] !== "factory-handoff" && match[2] !== "start" && !await env.DB.prepare(
      "SELECT id FROM orchestration_projects WHERE id=? AND actor=?").bind(match[1],identity.id).first())
      return json({error:"Project not found"},404);
    if (path === "/api/projects" && request.method === "GET") {
      const params = new URL(request.url).searchParams;
      if (["limit", "cursor", "conversationId", "excludeCancelled"].some(name => params.getAll(name).length > 1)) return json({ error:"Invalid project query" },400);
      const rawLimit = params.get("limit"), cursor = params.get("cursor"), conversationId = params.get("conversationId"), excludeCancelled = params.get("excludeCancelled");
      if ((rawLimit !== null && (!/^\d{1,3}$/.test(rawLimit) || Number(rawLimit)<1 || Number(rawLimit)>100)) ||
          (cursor !== null && !idValid(cursor)) || (conversationId !== null && !idValid(conversationId)) ||
          (excludeCancelled !== null && excludeCancelled !== "true" && excludeCancelled !== "false")) return json({ error:"Invalid project query" },400);
      const limit = rawLimit === null ? 25 : Number(rawLimit);
      const statusFilter = excludeCancelled === "true" ? " AND p.status != 'cancelled'" : "";
      if (conversationId && !await new ConversationRepository(env.DB).get(conversationId, identity.id)) return json({ error: "Conversation not found" }, 404);
      const rows = await (conversationId
        ? env.DB.prepare(`SELECT p.id,p.name,p.module,p.status,p.actor,p.correlation_id AS correlationId,p.created_at AS createdAt,p.updated_at AS updatedAt
            FROM bemax_conversation_projects b JOIN orchestration_projects p ON p.id=b.project_id
            WHERE b.conversation_id=? AND p.actor=? AND b.project_id>?${statusFilter} ORDER BY b.project_id LIMIT ?`).bind(conversationId, identity.id, cursor ?? "", limit+1)
        : env.DB.prepare(`SELECT p.id,p.name,p.module,p.status,p.actor,p.correlation_id AS correlationId,p.created_at AS createdAt,p.updated_at AS updatedAt
            FROM orchestration_projects p WHERE p.actor=? AND p.id>?${statusFilter} ORDER BY p.id LIMIT ?`).bind(identity.id,cursor ?? "", limit+1)).all<{id:string}>();
      const items=rows.results.slice(0,limit), hasMore=rows.results.length>limit;
      return json({items,hasMore,nextCursor:hasMore ? items[items.length-1]!.id : null});
    }
    if (path === "/api/projects" && request.method === "POST") {
      let body: Record<string, unknown>;
      try { body = await readObject(request); } catch { return json({ error: "Invalid request" }, 400); }
      const { reworkOf, ...input } = body;
      if (reworkOf !== undefined && !idValid(reworkOf)) return json({error:"Invalid rework result"},400);
      const plan = parseProjectPlan(input);
      if (!plan) return json({ error: "Invalid project plan or dependency graph" }, 400);
      if (plan.conversationId && !await new ConversationRepository(env.DB).get(plan.conversationId, identity.id)) return json({ error: "Conversation not found" }, 404);
      const hash = await sha256(JSON.stringify({...plan,reworkOf}));
      const replay = async () => {
        const prior = await env.DB.prepare("SELECT id,request_hash FROM orchestration_projects WHERE actor=? AND request_key=?").bind(identity.id,key).first<{ id: string; request_hash: string }>();
        return prior ? prior.request_hash === hash ? json({ ...(await detail(env, prior.id))!, replayed: true }, 200) : json({ error: "Idempotency key was used for a different plan" }, 409) : null;
      };
      const prior = await replay(); if (prior) return prior;
      // Rework is a new owner-approved plan. Never copy the previous authority or draft.
      const rejected = reworkOf && await env.DB.prepare(`SELECT p.id projectId,p.correlation_id correlationId,
        s.id stepId,s.assignment_id assignmentId,s.workflow_id workflowId,s.icv_id icvId,r.id resultId,v.id reviewId
        FROM orchestration_results r JOIN orchestration_steps s ON s.id=r.step_id
        JOIN orchestration_projects p ON p.id=s.project_id JOIN orchestration_reviews v ON v.project_id=p.id AND v.step_id=s.id
        WHERE r.id=? AND p.actor=? AND v.actor=p.actor AND v.decision='rejected' AND s.failure_code='REVIEW_REJECTED'`)
        .bind(reworkOf,identity.id).first();
      if (reworkOf && !rejected) return json({error:"Rejected result not found"},404);
      for (const capability of new Set(plan.steps.map((step) => step.capability))) {
        const row = await env.DB.prepare(`SELECT i.id FROM icv_registry i JOIN capability_registry c ON c.default_icv_id=i.id
          WHERE i.id=? AND i.role=? AND c.capability_name=?`).bind(capabilityTargets[capability],capability,capability).first();
        if (!row) return json({ error: `Register the ${capability} ICV before creating this project` }, 409);
      }
      const now = new Date().toISOString(), projectId = crypto.randomUUID(), correlationId = crypto.randomUUID();
      const ids = new Map(plan.steps.map((step) => [step.key, { step: crypto.randomUUID(), workflow: crypto.randomUUID(), assignment: crypto.randomUUID() }]));
      const statements = [env.DB.prepare(`INSERT INTO orchestration_projects(id,name,module,status,actor,session_id,correlation_id,request_key,request_hash,created_at,updated_at)
        VALUES(?,?,?,'queued',CASE WHEN ${liveGovernor} THEN ? END,?,?,?,?,?,?)`)
        .bind(projectId,plan.name,plan.module,identity.sessionId ?? null,identity.sessionId ?? null,identity.id,
          identity.id,identity.sessionId ?? null,correlationId,key,hash,now,now)];
      if (rejected) statements.push(env.DB.prepare(`INSERT INTO orchestration_events
        VALUES(?,?,NULL,'rework_requested',?,?,?,?)`)
        .bind(crypto.randomUUID(),projectId,identity.id,correlationId,JSON.stringify(rejected),now));
      if (plan.discovery) statements.push(env.DB.prepare(
        "INSERT INTO orchestration_max_layer(project_id,template,raw_idea,preferred_format) VALUES(?,?,?,?)",
      ).bind(projectId,plan.discovery.template,plan.discovery.idea,plan.discovery.format));
      if (plan.discovery) statements.push(env.DB.prepare("INSERT INTO max_layer_sequential_projects(project_id) VALUES(?)").bind(projectId));
      if (plan.conversationId) statements.push(env.DB.prepare(
        "INSERT INTO bemax_conversation_projects(project_id,conversation_id) VALUES(?,?)",
      ).bind(projectId,plan.conversationId));
      const initialSteps = plan.discovery ? plan.steps.slice(0, 1) : plan.steps;
      for (const step of initialSteps) {
        const id = ids.get(step.key)!;
        const workflow = { workflowId: id.workflow, name: step.name, module: plan.module, status: "draft", progress: 0,
          assignedIcvs: [], steps: [], createdAt: now, createdBy: identity.id, correlationId,
          projectStep: { projectId, stepId: id.step, capability: step.capability } };
        statements.push(env.DB.prepare(`INSERT INTO workflows(workflow_id,name,module_name,status,progress,correlation_id,created_by,created_at,updated_at,updated_by,revision,payload)
          VALUES(?,?,?,'draft',0,?,?,?,?,?,1,?)`).bind(id.workflow,step.name,plan.module,correlationId,identity.id,now,now,identity.id,JSON.stringify(workflow)));
        statements.push(env.DB.prepare(`UPDATE workflows SET status='queued',updated_at=?,revision=revision+1,payload=json_set(payload,'$.status','queued') WHERE workflow_id=?`).bind(now,id.workflow));
        statements.push(env.DB.prepare(`INSERT INTO orchestration_steps(id,project_id,workflow_id,assignment_id,step_key,name,capability,icv_id,status,next_attempt_at,created_at,updated_at)
          VALUES(?,?,?,?,?,?,?,?,'pending',?,?,?)`).bind(id.step,projectId,id.workflow,id.assignment,step.key,step.name,step.capability,capabilityTargets[step.capability],now,now,now));
      }
      for (const step of initialSteps) for (const dependency of step.dependsOn) statements.push(env.DB.prepare("INSERT INTO orchestration_dependencies(project_id,step_id,depends_on) VALUES(?,?,?)").bind(projectId,ids.get(step.key)!.step,ids.get(dependency)!.step));
      try { await env.DB.batch(statements); } catch (cause) { const concurrent = await replay(); if (concurrent) return concurrent; throw cause; }
      return json({ ...(await detail(env, projectId))!, replayed: false }, 201);
    }
    if (match && !match[2] && request.method === "GET") {
      const result = await detail(env, match[1]!);
      return result ? json(result) : json({ error: "Project not found" }, 404);
    }
    if (match && request.method === "POST" && match[2] === "start") {
      const projectId = match[1]!;
      const project = await env.DB.prepare("SELECT id,status,actor FROM orchestration_projects WHERE id=?").bind(projectId).first<{ id: string; status: string; actor: string }>();
      if (!project) return json({ error: "Project not found" }, 404);
      if (project.actor !== identity.id) return json({ error: "Only the requesting Governor can start this project" }, 403);
      const existingStart = await env.DB.prepare("SELECT project_id FROM orchestration_starts WHERE actor=? AND request_key=?")
        .bind(identity.id,key).first<{ project_id: string }>();
      if (existingStart) return existingStart.project_id === projectId ? json({ ...(await detail(env,projectId))!, replayed: true }) : json({ error: "Idempotency key was used for another project" },409);
      if (!["queued", "paused"].includes(project.status)) return json({ error: "Project is not queued or paused" }, 409);
      const production = env.ENV?.toLowerCase() === "production" || env.ENVIRONMENT?.toLowerCase() === "production";
      if (production && (env.PROJECT_ORCHESTRATION_ENABLED !== "true" || !identity.sessionId)) return json({ error: "Project execution is not enabled for this session" }, 503);
      const requirements = await env.DB.prepare(`SELECT s.capability,s.icv_id,i.status FROM orchestration_steps s JOIN icv_registry i ON i.id=s.icv_id WHERE s.project_id=?`).bind(projectId).all<{ capability: string; icv_id: string; status: string }>();
      if (requirements.results.some((item) => item.status !== "active")) return json({ error: "All project ICVs must be active" }, 409);
      if (await env.DB.prepare("SELECT 1 FROM max_layer_sequential_projects WHERE project_id=?").bind(projectId).first()) {
        for (const capability of new Set(maxLayerSteps.map(step => step.capability))) {
          if (!await env.DB.prepare(`SELECT 1 FROM icv_registry i JOIN capability_registry c ON c.default_icv_id=i.id
            WHERE i.id=? AND i.role=? AND i.status='active' AND c.capability_name=?`).bind(capabilityTargets[capability],capability,capability).first())
            return json({ error: "All project ICVs must be active" }, 409);
        }
      }
      const discoveryPending = await env.DB.prepare(`SELECT 1 FROM orchestration_max_layer m
        JOIN orchestration_steps s ON s.project_id=m.project_id
        WHERE m.project_id=? AND s.step_key='discovery' AND s.status!='completed'`).bind(projectId).first();
      if (!discoveryPending && requirements.results.some((item) => item.capability === "research") && !env.RESEARCH_SOURCE) return json({ error: "Research source service is not configured" }, 503);
      if (requirements.results.some((item) => item.capability !== "research") && !env.PROJECT_ICV_EXECUTOR) return json({ error: "Project ICV executor is not configured" }, 503);
      try {
        // Recheck the entire queued plan in the same statement that records start authority.
        const start = await env.DB.prepare(`INSERT INTO orchestration_starts(id,project_id,actor,session_id,request_key,created_at)
          SELECT ?,p.id,p.actor,?,?,? FROM orchestration_projects p
          WHERE p.id=? AND p.actor=? AND p.status IN ('queued','paused') AND ${liveGovernor}
            AND EXISTS (SELECT 1 FROM orchestration_steps WHERE project_id=p.id)
            AND NOT EXISTS (SELECT 1 FROM orchestration_steps s WHERE s.project_id=p.id AND NOT EXISTS (
              SELECT 1 FROM capability_registry c JOIN icv_registry i ON i.id=c.default_icv_id
              WHERE c.capability_name=s.capability AND i.id=s.icv_id AND i.role=s.capability AND i.status='active'))
          RETURNING id`)
          .bind(crypto.randomUUID(),identity.sessionId ?? null,key,new Date().toISOString(),projectId,identity.id,identity.sessionId ?? null,identity.sessionId ?? null,identity.id).first();
        if (!start) {
          const replay = await env.DB.prepare("SELECT 1 FROM orchestration_starts WHERE actor=? AND request_key=? AND project_id=?")
            .bind(identity.id,key,projectId).first();
          return replay ? json({ ...(await detail(env,projectId))!, replayed:true }) : json({ error:"Project or ICV capabilities changed; review before starting" },409);
        }
      } catch {
        const concurrent = await env.DB.prepare("SELECT project_id FROM orchestration_starts WHERE actor=? AND request_key=?").bind(identity.id,key).first<{ project_id:string }>();
        if (concurrent?.project_id === projectId) return json({ ...(await detail(env,projectId))!, replayed:true });
        return json({ error:"Project changed or idempotency key conflicts" },409);
      }
      ctx.waitUntil(processProject(env,projectId).catch(() => console.error("Project recovery is pending")));
      return json({ ...(await detail(env,projectId))!, replayed: false },202);
    }
    if (match && request.method === "POST" && match[2] === "factory-handoff") {
      let body: Record<string, unknown>;
      try { body = await readObject(request, 8192); } catch { return json({ error: "Invalid factory brief" }, 400); }
      const name = typeof body.name === "string" ? body.name.trim() : "";
      const description = typeof body.description === "string" ? body.description.trim() : "";
      if (Object.keys(body).some((field) => !["name", "description"].includes(field)) || name.length < 2 || name.length > 120 || description.length < 20 || description.length > 4000)
        return json({ error: "Use a name of 2–120 characters and a brief of 20–4000 characters" }, 400);
      const projectId = match[1]!, hash = await sha256(JSON.stringify({ projectId, name, description }));
      const replay = async () => {
        const prior = await env.DB.prepare("SELECT project_id AS projectId,product_id AS productId,request_hash AS requestHash FROM project_factory_handoffs WHERE actor=? AND request_key=?")
          .bind(identity.id, key).first<{ projectId: string; productId: string; requestHash: string }>();
        if (!prior) return null;
        return prior.projectId === projectId && prior.requestHash === hash ? json({ projectId, productId: prior.productId, replayed: true }) : json({ error: "Idempotency key was used for a different handoff" }, 409);
      };
      const prior = await replay(); if (prior) return prior;
      const production = env.ENV?.toLowerCase() === "production" || env.ENVIRONMENT?.toLowerCase() === "production";
      if (production && !identity.sessionId) return json({ error: "A Governor session is required" }, 503);
      const project = await env.DB.prepare("SELECT id FROM orchestration_projects WHERE id=? AND actor=? AND module='max-games' AND status='completed'")
        .bind(projectId, identity.id).first();
      if (!project) return json({ error: "An owned, completed MAX-GAMES project is required" }, 409);
      if (!env.FACTORY_ACTOR) return json({ error: "Factory actor is unavailable" }, 503);
      const productId = crypto.randomUUID(), now = new Date().toISOString();
      try {
        await env.DB.batch([
          factoryGrant(env.DB, productId, identity.id, identity.sessionId),
          env.DB.prepare("INSERT INTO products(id,name,description,division_id,stage) VALUES (?,?,?,'max-games','Idea')").bind(productId,name,description),
          // A lost approval must roll back the product and grant in this same batch.
          env.DB.prepare(`INSERT INTO project_factory_handoffs(project_id,product_id,actor,request_key,request_hash,created_at)
            VALUES((SELECT p.id FROM orchestration_projects p
              JOIN orchestration_reviews v ON v.project_id=p.id AND v.step_id IS NULL AND v.actor=p.actor
              WHERE p.id=? AND v.decision='approved' AND length(trim(v.reason))>0
                AND (SELECT count(*) FROM orchestration_reviews x WHERE x.project_id=p.id AND x.step_id IS NULL)=1
                AND (SELECT count(*)=1 AND (j.actor,j.correlation_id,j.created_at,json_extract(j.details,'$.reviewId'),
                  json_extract(j.details,'$.decision'),json_extract(j.details,'$.reason'))
                  IS (p.actor,p.correlation_id,v.reviewed_at,v.id,v.decision,v.reason)
                  FROM orchestration_events j WHERE j.project_id=p.id AND j.step_id IS NULL AND j.event_type='review_recorded')
                AND julianday(v.reviewed_at) BETWEEN (SELECT max(julianday(reviewed_at)) FROM orchestration_reviews
                  WHERE project_id=p.id AND step_id IS NOT NULL) AND julianday('now')
                AND NOT EXISTS (SELECT 1 FROM orchestration_steps dep WHERE dep.project_id=p.id AND NOT ${approvedEvidence})
            ),?,?,?,?,?)`).bind(projectId,productId,identity.id,key,hash,now),
          env.DB.prepare("INSERT INTO activity(id,product_id,title,department) VALUES(?,?,?,'STRAT')").bind(crypto.randomUUID(),productId,`${name} entered the intake queue from a reviewed project`),
          env.DB.prepare(`INSERT INTO orchestration_events(id,project_id,step_id,event_type,actor,correlation_id,details,created_at)
            SELECT ?,id,NULL,'factory_handoff',?,correlation_id,json_object('productId',?),? FROM orchestration_projects WHERE id=?`)
            .bind(crypto.randomUUID(),identity.id,productId,now,projectId),
        ]);
      } catch {
        const concurrent = await replay(); if (concurrent) return concurrent;
        return json({ error: "Project handoff is unavailable or already exists" }, 409);
      }
      // Intake is already durable. Keep the receipt stable if activation needs reconciliation.
      let issue: { outcome: "refused"; status: number } | { outcome: "unknown" } | undefined;
      try {
        const response = await env.FACTORY_ACTOR.get(env.FACTORY_ACTOR.idFromName(productId))
          .fetch("https://factory.internal/run", { method: "POST", body: JSON.stringify({ productId }) });
        if (!response.ok) issue = { outcome: "refused", status: response.status };
      } catch {
        issue = { outcome: "unknown" };
      }
      if (issue) {
        if (issue.outcome === "refused") console.error("Project factory activation refused", { projectId, productId, status: issue.status });
        else console.error("Project factory activation outcome unknown", { projectId, productId });
        // A diagnostic failure must never turn committed intake into a retryable submission.
        try {
          await env.DB.prepare(`INSERT INTO orchestration_events(id,project_id,step_id,event_type,actor,correlation_id,details,created_at)
            SELECT ?,p.id,NULL,'factory_activation_issue',h.actor,p.correlation_id,?,?
            FROM orchestration_projects p JOIN project_factory_handoffs h ON h.project_id=p.id AND h.actor=p.actor
            WHERE p.id=? AND h.product_id=?`)
            .bind(crypto.randomUUID(),JSON.stringify({ productId, ...issue }),new Date().toISOString(),projectId,productId).run();
        } catch {
          console.error("Project factory diagnostic unavailable", { projectId, productId });
        }
      }
      return json({ projectId, productId, replayed: false }, 201);
    }
    if (match && request.method === "POST" && match[2] === "cancel") {
      let body: Record<string, unknown>;
      try { body = await readObject(request); } catch { return json({ error:"Cancellation reason is required" },400); }
      if (typeof body.reason !== "string" || !body.reason.trim() || body.reason.length > 500 || Object.keys(body).some((name)=>name!=="reason")) return json({ error:"Cancellation reason is required" },400);
      const projectId=match[1]!, reason=body.reason.trim();
      const replay=async()=> {
        const prior=await env.DB.prepare("SELECT project_id,reason FROM orchestration_cancellations WHERE actor=? AND request_key=?")
          .bind(identity.id,key).first<{project_id:string;reason:string}>();
        return prior ? prior.project_id===projectId && prior.reason===reason ? json({ ...(await detail(env,projectId))!,replayed:true }) : json({error:"Idempotency key was used for another cancellation"},409) : null;
      };
      const previous=await replay(); if(previous) return previous;
      const production=env.ENV?.toLowerCase()==="production" || env.ENVIRONMENT?.toLowerCase()==="production";
      if(production && !identity.sessionId) return json({error:"A Governor session is required"},503);
      try { const cancelled = await env.DB.prepare("INSERT INTO orchestration_cancellations(id,project_id,actor,request_key,reason,created_at) SELECT ?,?,?,?,?,? WHERE " + liveGovernor + " RETURNING id")
        .bind(crypto.randomUUID(),projectId,identity.id,key,reason,new Date().toISOString(),identity.sessionId ?? null,identity.sessionId ?? null,identity.id).first();
        if (!cancelled) return json({error:"Live Governor session required"},409); }
      catch { const concurrent=await replay(); if(concurrent) return concurrent; return json({error:"Project cannot be cancelled"},409); }
      return json({ ...(await detail(env,projectId))!,replayed:false });
    }
    if (match && request.method === "POST" && match[2]?.endsWith("/retry") && match[3]) {
      let body: Record<string, unknown>;
      try { body=await readObject(request); } catch { return json({error:"Retry reason is required"},400); }
      if (typeof body.reason !== "string" || !body.reason.trim() || body.reason.length>500 || Object.keys(body).some((name)=>name!=="reason")) return json({error:"Retry reason is required"},400);
      const projectId=match[1]!,stepId=match[3],reason=body.reason.trim();
      const replay=async()=>{
        const prior=await env.DB.prepare("SELECT project_id,step_id,reason FROM orchestration_retries WHERE actor=? AND request_key=?")
          .bind(identity.id,key).first<{project_id:string;step_id:string;reason:string}>();
        return prior ? prior.project_id===projectId && prior.step_id===stepId && prior.reason===reason ? json({ ...(await detail(env,projectId))!,replayed:true }) : json({error:"Idempotency key was used for another retry"},409) : null;
      };
      const previous=await replay(); if(previous) return previous;
      const production=env.ENV?.toLowerCase()==="production" || env.ENVIRONMENT?.toLowerCase()==="production";
      if(production && (env.PROJECT_ORCHESTRATION_ENABLED!=="true" || !identity.sessionId)) return json({error:"Project execution is not enabled for this session"},503);
      try {
        const retry = await env.DB.prepare(`INSERT INTO orchestration_retries(id,project_id,step_id,actor,session_id,request_key,reason,created_at)
          SELECT ?,s.project_id,s.id,?,?,?,?,? FROM orchestration_steps s WHERE s.project_id=? AND s.id=? AND ${liveGovernor}
          AND (s.capability='research' OR ${completedReceipt} OR (${claimCount}=0 AND s.attempts=0
            AND NOT EXISTS (SELECT 1 FROM project_icv_operations WHERE step_id=s.id)))`)
          .bind(crypto.randomUUID(),identity.id,identity.sessionId ?? null,key,reason,new Date().toISOString(),projectId,stepId,
            identity.sessionId ?? null,identity.sessionId ?? null,identity.id).run();
        if (!retry.meta.changes) return json({error:"Retry requires live authority and reconciled operation evidence"},409);
      }
      catch { const concurrent=await replay();if(concurrent)return concurrent;return json({error:"Project step cannot be retried"},409); }
      ctx.waitUntil(processProject(env,projectId).catch(()=>console.error("Project recovery is pending")));
      return json({ ...(await detail(env,projectId))!,replayed:false },202);
    }
    if (match && request.method === "POST" && (match[2] === "review" || match[3])) {
      let body: Record<string, unknown>;
      try { body = await readObject(request); } catch { return json({ error: "Review reason is required" },400); }
      if (typeof body.reason !== "string" || !body.reason.trim() || body.reason.length > 500 || Object.keys(body).some((name) => !["reason","decision"].includes(name)) || (body.decision !== undefined && (typeof body.decision !== "string" || !["approved","rejected"].includes(body.decision)))) return json({ error: "Review reason is required" },400);
      const projectId = match[1]!, stepId = match[3] ?? null, decision = body.decision ?? "approved";
      const prior = await env.DB.prepare("SELECT project_id,step_id,reason,decision FROM orchestration_reviews WHERE actor=? AND request_key=?").bind(identity.id,key).first<{ project_id:string; step_id:string|null; reason:string; decision:string }>();
      if (prior) return prior.project_id === projectId && prior.step_id === stepId && prior.reason === body.reason.trim() && prior.decision === decision ? json({ ...(await detail(env,projectId))!, replayed:true }) : json({ error:"Idempotency key was used for another review" },409);
      const production = env.ENV?.toLowerCase() === "production" || env.ENVIRONMENT?.toLowerCase() === "production";
      if (production && (env.PROJECT_ORCHESTRATION_ENABLED !== "true" || !identity.sessionId)) return json({ error: "Project review is not enabled for this session" },503);
      if (stepId && decision === "approved" && !env.RESEARCH_SOURCE && await env.DB.prepare(
        `SELECT 1 FROM orchestration_steps s JOIN orchestration_max_layer m ON m.project_id=s.project_id
         WHERE s.id=? AND s.project_id=? AND s.step_key='discovery' AND s.status='review'`,
      ).bind(stepId,projectId).first()) return json({ error: "Configure the research source before approving the discovery handoff" },503);
      const reviewedAt = new Date().toISOString();
      // A missing scalar subquery yields NULL: the NOT NULL constraint aborts the whole
      // sequential creation batch, including child workflows, on lost authority/evidence.
      // Keep the lineage guard in the same atomic statement but outside the
      // nested receipt check to respect D1's expression depth limit.
      const checkParents = stepId && decision === "approved";
      const guard = checkParents ? `eligible AS MATERIALIZED (
        SELECT s.id FROM orchestration_steps s WHERE s.id=? AND ${readyDependencies}),` : "";
      const evidence = stepId
        ? `EXISTS (SELECT 1 FROM orchestration_steps dep WHERE dep.project_id=p.id AND dep.id=? AND ${storedEvidence}
            ${checkParents ? `AND ${registeredDependency} AND dep.id IN (SELECT id FROM eligible)` : ""})`
        : `EXISTS (SELECT 1 FROM orchestration_steps WHERE project_id=p.id) AND NOT EXISTS (
            SELECT 1 FROM orchestration_steps dep WHERE dep.project_id=p.id AND NOT ${approvedEvidence})`;
      const statements = [env.DB.prepare(`WITH ${guard} authorized AS MATERIALIZED (
        SELECT p.id FROM orchestration_projects p WHERE p.id=? AND p.actor=? AND ${liveGovernor} AND ${evidence})
        INSERT INTO orchestration_reviews(id,project_id,step_id,actor,request_key,reason,decision,reviewed_at)
        VALUES(?,(SELECT id FROM authorized),?,?,?,?,?,?)`)
        .bind(...(checkParents ? [stepId] : []),projectId,identity.id,identity.sessionId ?? null,identity.sessionId ?? null,identity.id,
          ...(stepId ? [stepId] : []),crypto.randomUUID(),stepId,identity.id,key,body.reason.trim(),decision,reviewedAt)];
      if (stepId && decision === "approved") {
        const sequential = await env.DB.prepare(`SELECT p.module,p.actor,p.correlation_id,s.step_key FROM max_layer_sequential_projects m
          JOIN orchestration_projects p ON p.id=m.project_id JOIN orchestration_steps s ON s.project_id=p.id
          WHERE p.id=? AND s.id=?`).bind(projectId,stepId).first<{module:string;actor:string;correlation_id:string;step_key:string}>();
        if (sequential) {
          const index = maxLayerSteps.findIndex(step => step.key === sequential.step_key);
          if (index < 0) return json({ error:"Unknown project stage" },409);
          const next = maxLayerSteps[index + 1];
          if (next) {
            const nextStepId = crypto.randomUUID(), workflowId = crypto.randomUUID(), assignmentId = crypto.randomUUID();
            const workflow = { workflowId, name:next.name, module:sequential.module, status:"draft", progress:0,
              assignedIcvs:[], steps:[], createdAt:reviewedAt, createdBy:sequential.actor, correlationId:sequential.correlation_id,
              projectStep:{projectId,stepId:nextStepId,capability:next.capability} };
            statements.push(env.DB.prepare(`INSERT INTO workflows(workflow_id,name,module_name,status,progress,correlation_id,created_by,created_at,updated_at,updated_by,revision,payload)
              VALUES(?,?,?,'draft',0,?,?,?,?,?,1,?)`).bind(workflowId,next.name,sequential.module,sequential.correlation_id,sequential.actor,reviewedAt,reviewedAt,sequential.actor,JSON.stringify(workflow)));
            statements.push(env.DB.prepare(`UPDATE workflows SET status='queued',updated_at=?,revision=revision+1,payload=json_set(payload,'$.status','queued') WHERE workflow_id=?`).bind(reviewedAt,workflowId));
            statements.push(env.DB.prepare(`INSERT INTO orchestration_steps(id,project_id,workflow_id,assignment_id,step_key,name,capability,icv_id,status,next_attempt_at,created_at,updated_at)
              VALUES(?,?,?,?,?,?,?,?,'pending',?,?,?)`).bind(nextStepId,projectId,workflowId,assignmentId,next.key,next.name,next.capability,capabilityTargets[next.capability],reviewedAt,reviewedAt,reviewedAt));
            for (const dependency of next.dependsOn) statements.push(env.DB.prepare(`INSERT INTO orchestration_dependencies(project_id,step_id,depends_on)
              VALUES(?,?,(SELECT id FROM orchestration_steps WHERE project_id=? AND step_key=? AND status='completed'))`).bind(projectId,nextStepId,projectId,dependency));
            statements.push(env.DB.prepare(`INSERT INTO orchestration_events(id,project_id,step_id,event_type,actor,correlation_id,details,created_at)
              VALUES(?,?,?,'step_created',?,?,json_object('stepKey',?,'workflowId',?),?)`)
              .bind(crypto.randomUUID(),projectId,nextStepId,identity.id,sequential.correlation_id,next.key,workflowId,reviewedAt));
          }
        }
      }
      try { await env.DB.batch(statements); }
      catch { const concurrent = await env.DB.prepare("SELECT project_id,step_id,reason,decision FROM orchestration_reviews WHERE actor=? AND request_key=?").bind(identity.id,key).first<{ project_id:string; step_id:string|null; reason:string; decision:string }>();
        if (concurrent && concurrent.project_id === projectId && concurrent.step_id === stepId && concurrent.reason === body.reason.trim() && concurrent.decision === decision) return json({ ...(await detail(env,projectId))!, replayed:true });
        return json({ error: "Review is not available or key conflicts" },409); }
      ctx.waitUntil(processProject(env,projectId).catch(() => console.error("Project recovery is pending")));
      return json({ ...(await detail(env,projectId))!, replayed:false });
    }
    return json({ error: "Method not allowed" },405);
  } catch { return json({ error: "Project service is unavailable" },503); }
}

import { factoryAuthorized, factoryFence } from "./factory-authority.js";
import type { Env } from "./types";
export function executionCapacity(raw: string | undefined): number {
  const n = Number(raw ?? 2);
  return Number.isInteger(n) && n > 0 && n <= 100 ? n : 2;
}
interface Operation {
  id: string;
  productId: string;
  runId: string;
  worker: string;
  leaseExpiresAt: number;
}
async function recordedOperation(env: Env, { id, productId, runId, worker }: Operation) {
  if (!await factoryAuthorized(env,productId)) throw new Error("Factory execution authority unavailable");
  const saved = await env.DB.prepare(
    "SELECT product_id AS productId,run_id AS runId,worker,status,evidence FROM worker_operations WHERE id=?",
  )
    .bind(id)
    .first<{
      productId: string;
      runId: string;
      worker: string;
      status: string;
      evidence: string | null;
    }>();
  if (
    saved &&
    (saved.productId !== productId ||
      saved.runId !== runId ||
      saved.worker !== worker)
  )
    throw new Error("Operation identity does not match its recorded owner");
  return saved;
}

/** Persist attempts before invoking a trusted adapter; only validated receipts mark success. */
export async function executeTracked<T>(
  env: Env,
  operation: Operation,
  binding: Fetcher,
  url: string,
  body: unknown,
  validate: (input: unknown) => T,
): Promise<T | null> {
  const { id, productId, runId, worker, leaseExpiresAt } = operation;
  const saved = await recordedOperation(env, operation);
  const fence = factoryFence(env, "worker_operations.product_id");
  const current = `id=? AND status='running' AND attempts=? AND lease_expires_at=?
    AND lease_expires_at>(julianday('now')-2440587.5)*86400000 AND ${fence}`;
  if (saved?.status === "verified" && saved.evidence)
    return validate(JSON.parse(saved.evidence));
  // An expired lease ends local authority; it cannot prove that the remote POST failed.
  // A rejection authorizes archival, not an external reversal. Reconciliation may
  // project an existing verified receipt but cannot issue a compensation grant.
  if (worker === "Compensation") throw new Error("Explicit Governor compensation authority and receipt required");
  if (saved) throw new Error("External operation unresolved; Governor and service owner reconciliation required");
  const claim = await env.DB.prepare(
    `INSERT INTO worker_operations(id,product_id,run_id,worker,attempts,status,lease_expires_at)
    SELECT ?,p.id,?,?,1,'running',? FROM products p WHERE p.id=? AND ${factoryFence(env,"p.id")}
    AND ?>(julianday('now')-2440587.5)*86400000
    ON CONFLICT(id) DO NOTHING
    RETURNING attempts`).bind(id,runId,worker,leaseExpiresAt,productId,leaseExpiresAt).first<{attempts:number}>();
  if (!claim) return null;
  try {
    const response = await binding.fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": id },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
    if (response.status === 202) {
      await env.DB.prepare(
        `UPDATE worker_operations SET status='pending',message='Adapter processing; reconcile with service owner before retry',updated_at=CURRENT_TIMESTAMP WHERE ${current}`,
      )
        .bind(id,claim.attempts,leaseExpiresAt)
        .run();
      return null;
    }
    if (!response.ok)
      throw new Error(`${worker} adapter returned HTTP ${response.status}`);
    if (Date.now() >= leaseExpiresAt)
      throw new Error("Execution lease expired before evidence was received");
    const evidence = validate(await response.json());
    const stored = await env.DB.prepare(
      `UPDATE worker_operations SET status='verified',evidence=?,message='',updated_at=CURRENT_TIMESTAMP WHERE ${current}`,
    )
      .bind(JSON.stringify(evidence), id,claim.attempts,leaseExpiresAt)
      .run();
    return stored.meta.changes ? evidence : null;
  } catch (e) {
    await env.DB.prepare(
      `UPDATE worker_operations SET status='blocked',message=?,updated_at=CURRENT_TIMESTAMP WHERE ${current}`,
    )
      .bind(e instanceof Error ? e.message : "Execution unavailable", id,claim.attempts,leaseExpiresAt)
      .run();
    throw e;
  }
}
export interface CompensationPlan {
  buildArtifact: string;
  buildDigest: string;
  packageDigest: string;
}
export function validateCompensation(
  input: unknown,
  operationId: string,
  plan: CompensationPlan,
) {
  const r = input as Record<string, unknown> | null;
  if (
    !r ||
    r.operationId !== operationId ||
    r.buildArtifact !== plan.buildArtifact ||
    r.buildDigest !== plan.buildDigest ||
    r.packageDigest !== plan.packageDigest ||
    r.reversed !== true ||
    typeof r.receipt !== "string" ||
    r.receipt.length > 2000 ||
    !r.receipt.startsWith("https://")
  )
    throw new Error("Compensation evidence does not match the approved target");
  const receipt = new URL(r.receipt);
  if (receipt.username || receipt.password)
    throw new Error("Invalid compensation receipt");
  return { operationId, ...plan, reversed: true, receipt: receipt.href };
}
export async function reconcileCompensation(env: Env) {
  await env.DB.prepare("UPDATE compensation_jobs SET status='blocked',message='Retry limit reached; Governor reconciliation required',lease_until=0 WHERE attempts>=5 AND status='running' AND lease_until<=?").bind(Date.now()).run();
  const jobs = await env.DB.prepare(
    `SELECT id,product_id AS productId,run_id AS runId,plan,attempts FROM compensation_jobs WHERE status!='completed' AND attempts<5 AND lease_until<? AND next_attempt<=? ORDER BY updated_at LIMIT 25`,
  )
    .bind(Date.now(), Date.now())
    .all<{
      id: string;
      productId: string;
      runId: string;
      plan: string;
      attempts: number;
    }>();
  for (const job of jobs.results) {
    const lease = Date.now() + 60000;
    const claim = await env.DB.prepare(
      "UPDATE compensation_jobs SET lease_until=?,status='running',attempts=attempts+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND attempts<5 AND lease_until<? AND status!='completed'",
    )
      .bind(lease, job.id, Date.now())
      .run();
    if (!claim.meta.changes) continue;
    try {
      const plan = JSON.parse(job.plan) as CompensationPlan;
      if (
        typeof plan.buildArtifact !== "string" ||
        typeof plan.buildDigest !== "string" ||
        typeof plan.packageDigest !== "string"
      )
        throw new Error("Verified compensation plan is missing");
      // This scheduled path has no reversal authority. It can repair a missing
      // projection only when the original approved target and receipt agree.
      const saved = await recordedOperation(env, {
        id: job.id, productId: job.productId, runId: job.runId, worker: "Compensation", leaseExpiresAt: lease,
      });
      if (saved?.status !== "verified" || !saved.evidence)
        throw new Error("Governor and service owner reconciliation required; no verified reversal receipt");
      const evidence = validateCompensation(JSON.parse(saved.evidence), job.id, plan);
      const [projection] = await env.DB.batch([
        env.DB.prepare(
          `UPDATE compensation_jobs SET status='completed',evidence=?,lease_until=0,message='',updated_at=CURRENT_TIMESTAMP WHERE id=? AND lease_until=? AND lease_until>(julianday('now')-2440587.5)*86400000 AND ${factoryFence(env,"compensation_jobs.product_id")}
            AND plan=? AND product_id=? AND run_id=? AND EXISTS (
              SELECT 1 FROM approvals a JOIN workflow_approvals w ON w.approval_id=a.id
              WHERE a.id=compensation_jobs.approval_id AND a.status='rejected'
                AND a.product_id=compensation_jobs.product_id AND w.run_id=compensation_jobs.run_id)`,
        ).bind(JSON.stringify(evidence), job.id, lease, job.plan, job.productId, job.runId),
        env.DB.prepare(
          "INSERT OR IGNORE INTO activity(id,product_id,title,department,kind) SELECT id,product_id,'Rejected package resources compensated with verified evidence','OPS','info' FROM compensation_jobs WHERE id=? AND product_id=? AND status='completed'",
        ).bind(job.id, job.productId),
      ]);
      if (!projection?.meta.changes) throw new Error("Compensation authority or target changed");
    } catch (e) {
      const delay = Math.min(900000, 30000 * 2 ** Math.min(job.attempts, 5));
      await env.DB.prepare(
        "UPDATE compensation_jobs SET status='blocked',message=?,lease_until=0,next_attempt=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND lease_until=?",
      )
        .bind(
          job.attempts + 1 >= 5 ? "Retry limit reached; Governor reconciliation required" : e instanceof Error ? e.message : "Compensation unavailable",
          Date.now() + delay,
          job.id,
          lease,
        )
        .run();
    }
  }
}

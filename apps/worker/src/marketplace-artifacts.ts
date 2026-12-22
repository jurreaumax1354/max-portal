import { commercialClearance, hasCommercialClearance } from "../../../icvs/mmos/marketplace-hold";
import { sha256 } from "./access";
import { customer, randomToken, readObject } from "./customer-auth";
import { activeEntitlement } from "./marketplace-downloads";
import type { Env } from "./types";

type Pin = {
  id: string;
  release_id: string;
  version: string | null;
  namespace: string;
  object_key: string;
  generation: string;
  digest: string;
  bytes: number;
  revoked: number;
};
const failure = (code: string, status = 409) => Response.json({ error: code, code }, { status });

async function pin(env: Env, buyer: string, release: string) {
  return env.DB.prepare(
    `SELECT o.id,o.release_id,m.version,m.namespace,m.object_key,m.generation,m.digest,m.bytes,
      EXISTS(SELECT 1 FROM marketplace_revocations WHERE version=m.version) AS revoked
    FROM marketplace_orders o LEFT JOIN marketplace_manifests m
      ON m.version=json_extract(o.accepted_terms,'$.artifactVersionId') AND m.release_id=o.release_id
      AND m.publisher=json_extract(o.accepted_terms,'$.creatorId')
      AND m.offer_id=json_extract(o.accepted_terms,'$.offerId') AND m.revision=json_extract(o.accepted_terms,'$.revision')
      AND m.digest=json_extract(o.accepted_terms,'$.byteDigest') AND m.bytes=json_extract(o.accepted_terms,'$.byteLength')
    WHERE o.customer_id=? AND o.release_id=? AND o.status='paid' AND ${commercialClearance}`,
  )
    .bind(buyer, release)
    .first<Pin>();
}

async function authorize(env: Env, buyer: string, release: string) {
  const artifact = await pin(env, buyer, release);
  if (!artifact) return failure("NOT_ENTITLED", 403);
  if (!artifact.version) return failure("ARTIFACT_UNPINNED");
  if (artifact.revoked) return failure("ARTIFACT_REVOKED", 410);
  if (!(await activeEntitlement(env, buyer, release))) return failure("NOT_ENTITLED", 403);
  return artifact;
}

// The pilot has no trusted hosted storage implementation. Never fall back to
// a redirect or to the release's current download_ref.
export async function pinnedDownload(request: Request, env: Env, resolve: boolean) {
  const user = await customer(request, env);
  if (!user) return failure("SIGN_IN_REQUIRED", 401);
  const url = new URL(request.url);
  if (!resolve) {
    const { releaseId } = await readObject(request);
    if (typeof releaseId !== "string" || !releaseId || releaseId.length > 120)
      return failure("INVALID_RELEASE", 400);
    const item = await authorize(env, user.id, releaseId);
    if (item instanceof Response) return item;
    const token = randomToken();
    const expires = Date.now() + 300_000;
    const issued = await env.DB.prepare(
      `INSERT INTO marketplace_retrievals(grant_hash,order_id,version,expires)
        SELECT ?,?,?,? WHERE ${commercialClearance}`,
    )
      .bind(await sha256(token), item.id, item.version, expires)
      .run();
    if (issued.meta.changes !== 1) return failure("NOT_ENTITLED", 403);
    const target = new URL("/api/downloads/resolve", url);
    target.searchParams.set("grant", token);
    return Response.json({ success: true, url: target.href, expiresAt: new Date(expires).toISOString() });
  }

  const hash = await sha256(url.searchParams.get("grant") ?? "");
  const grant = await env.DB.prepare(
    `SELECT o.release_id,g.order_id,g.version,g.expires FROM marketplace_retrievals g
    JOIN marketplace_orders o ON o.id=g.order_id WHERE grant_hash=? AND o.customer_id=?`,
  )
    .bind(hash, user.id)
    .first<{ release_id: string; order_id: string; version: string; expires: number }>();
  if (!grant) return failure("INVALID_GRANT", 403);
  if (grant.expires <= Date.now()) return failure("EXPIRED_GRANT", 410);
  const item = await authorize(env, user.id, grant.release_id);
  if (item instanceof Response) return item;
  if (item.id !== grant.order_id || item.version !== grant.version) return failure("PIN_MISMATCH");

  const attempt = crypto.randomUUID();
  const event = (stage: string, digest: string | null = null) =>
    env.DB.prepare(
      "INSERT INTO marketplace_retrieval_events(grant_hash,attempt,stage,observed_digest) VALUES(?,?,?,?)",
    ).bind(hash, attempt, stage, digest);
  const stop = async (reason: string, digest?: string) => {
    await event(reason, digest).run();
    return failure(reason, 503);
  };
  await event("REQUEST_ACCEPTED").run();
  const storage = (env as Env & { IMMUTABLE_ARTIFACTS?: Fetcher }).IMMUTABLE_ARTIFACTS;
  if (!storage) return stop("ARTIFACT_UNAVAILABLE");
  const locator = {
    namespace: item.namespace,
    key: item.object_key,
    generation: item.generation,
    version: item.version,
  };
  const bytes = new Uint8Array(item.bytes);
  let length = 0;
  if (!(await hasCommercialClearance(env.DB.withSession("first-primary"))))
    return stop("ACCESS_WITHDRAWN");
  try {
    const response = await storage.fetch("https://artifacts.internal/generation", {
      method: "POST",
      redirect: "manual", // Workerd supports manual; the status check below rejects redirects.
      body: JSON.stringify(locator),
      signal: AbortSignal.timeout(10_000),
      headers: { "Content-Type": "application/json" },
    });
    if (response.status !== 200 || !response.body) return stop("ARTIFACT_UNAVAILABLE");
    await event("STORAGE_HANDOFF").run();
    if (
      response.headers.get("X-Generation") !== item.generation ||
      response.headers.get("X-Version") !== item.version ||
      response.headers.has("Content-Encoding")
    )
      return stop("ARTIFACT_MISMATCH");
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.length > item.bytes) {
        await reader.cancel();
        return stop("ARTIFACT_CORRUPT");
      }
      bytes.set(value, length);
      length += value.length;
    }
  } catch {
    return stop("ARTIFACT_UNAVAILABLE");
  }
  if (length !== item.bytes) return stop("ARTIFACT_INCOMPLETE");
  await event("STORAGE_TRANSFER_COMPLETED").run();
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  if (digest !== item.digest) return stop("ARTIFACT_CORRUPT", digest);
  // Verification is for the storage-to-Worker hop, never a customer receipt.
  await event("STORAGE_BYTES_VERIFIED", digest).run();
  const current = await pin(env, user.id, item.release_id);
  if (
    !current ||
    current.revoked ||
    current.id !== item.id ||
    current.version !== item.version ||
    grant.expires <= Date.now() ||
    (await customer(request, env))?.id !== user.id ||
    !(await env.DB.prepare(
      `SELECT 1 FROM customer_library l JOIN marketplace_releases r ON r.id=l.release_id
        WHERE l.customer_id=? AND l.release_id=? AND r.withdrawn_at IS NULL`,
    )
      .bind(user.id, item.release_id)
      .first())
  )
    return stop("ACCESS_WITHDRAWN");
  const [prepared] = await env.DB.batch([
    env.DB.prepare(`INSERT INTO marketplace_retrieval_events(grant_hash,attempt,stage,observed_digest)
      SELECT ?,?,'RESPONSE_PREPARED',NULL WHERE ${commercialClearance}`).bind(hash, attempt),
    env.DB.prepare(`INSERT INTO marketplace_downloads(id,customer_id,release_id) SELECT ?,?,? WHERE ${commercialClearance}`).bind(
      attempt,
      user.id,
      item.release_id,
    ),
  ]);
  if (prepared.meta.changes !== 1 ||
    !(await hasCommercialClearance(env.DB.withSession("first-primary")))) return stop("ACCESS_WITHDRAWN");
  return new Response(bytes, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": "attachment",
      "Referrer-Policy": "no-referrer",
    },
  });
}

import { sha256, type StaffIdentity } from "./access.js";
import { boundedJson } from "./bemax/web/search.js";
import type { Env } from "./types.js";

export const inventoryPrefix = "private-discovery:v1:";
export class InventoryError extends Error {
  constructor(readonly status: number) {
    super("Private inventory unavailable");
  }
}
const id = (v: unknown): v is string => typeof v === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(v);
const digest = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
const list = (v: unknown): v is string[] => Array.isArray(v) && v.length <= 20 && v.every(id);
const date = (v: unknown): v is string =>
  typeof v === "string" && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
const text = (v: unknown): v is string =>
  typeof v === "string" && !!v.trim() && v.length <= 400 && !/[@\x00-\x1f]|:\/\//.test(v);
type Row = Record<string, unknown>;
const row = (v: unknown): v is Row => !!v && typeof v === "object" && !Array.isArray(v);

// Only owner-sanitized statements and opaque references cross the boundary. A
// matching hash authenticates neither the signer nor the legal interpretation.
async function evidence(value: unknown, kind: string, assetId: string, fileSha256: string) {
  if (value == null) return { status: "UNKNOWN" };
  if (!row(value) || !id(value.ref) || !id(value.source) || !text(value.statement) || !digest(value.sha256))
    return { status: "UNVERIFIED" };
  const record = {
    kind,
    assetId,
    fileSha256,
    ref: value.ref,
    source: value.source,
    statement: value.statement,
  };
  let terms = {};
  if (kind === "distribution") {
    if (
      !id(value.license) ||
      !list(value.channels) ||
      !value.channels.length ||
      !list(value.restrictions) ||
      (value.expiresAt !== null && !date(value.expiresAt))
    )
      return { status: "UNVERIFIED" };
    terms = {
      license: value.license,
      channels: value.channels,
      restrictions: value.restrictions,
      expiresAt: value.expiresAt,
    };
  }
  const primary = { ...record, ...terms };
  if ((await sha256(JSON.stringify(primary))) !== value.sha256) return { status: "UNVERIFIED" };
  const expired = kind === "distribution" && date(value.expiresAt) && Date.parse(value.expiresAt) <= Date.now();
  return {
    ...primary,
    sha256: value.sha256,
    integrity: "MATCH",
    status: expired ? "EXPIRED" : "UNVERIFIED",
  };
}
async function project(asset: unknown) {
  if (
    !row(asset) ||
    !id(asset.id) ||
    !text(asset.title) ||
    !text(asset.description) ||
    !id(asset.location) ||
    !id(asset.fileId) ||
    !id(asset.format) ||
    !id(asset.lifecycle) ||
    !digest(asset.fileSha256) ||
    !id(asset.creator) ||
    !list(asset.contributors)
  )
    throw new InventoryError(503);
  const {
    id: assetId,
    title,
    description,
    location,
    fileId,
    format,
    lifecycle,
    fileSha256,
    creator,
    contributors,
  } = asset;
  const provenance = await evidence(asset.provenance, "provenance", assetId, fileSha256);
  if (!("integrity" in provenance)) throw new InventoryError(503);
  return {
    id: assetId,
    title,
    description,
    location,
    fileId,
    format,
    lifecycle,
    fileSha256,
    creator,
    contributors,
    provenance,
    ownership: await evidence(asset.ownership, "ownership", assetId, fileSha256),
    distribution: await evidence(asset.distribution, "distribution", assetId, fileSha256),
  };
}

function selection(input: unknown) {
  if (!row(input)) throw new InventoryError(400);
  const { owner, lifecycle = null, offset = 0, limit = 10 } = input;
  if (
    !id(owner) ||
    (lifecycle !== null && !id(lifecycle)) ||
    typeof offset !== "number" ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > 999 ||
    typeof limit !== "number" ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 20
  )
    throw new InventoryError(400);
  return { owner, lifecycle, offset, limit };
}
export async function inventory(
  env: Env,
  identity: StaffIdentity,
  input: unknown,
  action: "export" | "assign" | "authorize" | "dispatch",
) {
  if (!identity.sessionId || identity.role !== "Governor") throw new InventoryError(403);
  const query = selection(input);
  const grants: unknown = JSON.parse(env.PRIVATE_INVENTORY_GRANTS ?? "[]");
  const grant =
    Array.isArray(grants) &&
    grants.find(
      (g) =>
        row(g) &&
        g.owner === query.owner &&
        g.actor === identity.id &&
        (action === "export" || g.executor === "research-icv") &&
        date(g.until) &&
        Date.parse(g.until) > Date.now() &&
        digest(g.snapshot),
    );
  const audit = async (event: string, details: Row) => {
    const saved = await env.DB.prepare(
      `INSERT INTO security_audit(id,event_type,actor,role,resource,details,created_at)
      SELECT ?,?,?,'Governor','private_inventory',?,? WHERE EXISTS (SELECT 1 FROM staff_sessions WHERE id=? AND user_id=? AND role='Governor' AND revoked_at IS NULL AND expires_at>(julianday('now')-2440587.5)*86400000)`,
    )
      .bind(
        crypto.randomUUID(),
        event,
        identity.id,
        JSON.stringify({ action, ...details }),
        new Date().toISOString(),
        identity.sessionId,
        identity.id,
      )
      .run();
    if (saved.meta.changes !== 1) throw new InventoryError(403);
  };
  if (!grant) {
    await audit("inventory_denied", { owner: query.owner });
    throw new InventoryError(403);
  }
  const raw = env.PRIVATE_INVENTORY;
  if (!raw || raw.length > 1000000 || (await sha256(raw)) !== grant.snapshot) throw new InventoryError(503);
  const source: unknown = JSON.parse(raw);
  if (!row(source) || source.owner !== query.owner || !Array.isArray(source.assets) || source.assets.length > 1000)
    throw new InventoryError(503);
  const seen = new Set<string>();
  const assets = source.assets.filter((a) => {
    if (!row(a) || !id(a.id) || seen.has(a.id)) throw new InventoryError(503);
    seen.add(a.id);
    return !query.lifecycle || a.lifecycle === query.lifecycle;
  });
  const end = query.offset + query.limit;
  const page = await Promise.all(assets.slice(query.offset, end).map(project));
  const pageSha256 = await sha256(JSON.stringify({ snapshot: grant.snapshot, query, page }));
  if (action !== "export" && (!page.length || !row(input) || input.pageSha256 !== pageSha256))
    throw new InventoryError(409);
  if (Date.parse(grant.until) <= Date.now()) throw new InventoryError(403);
  await audit("inventory_retrieved", {
    ...query,
    pageSha256,
    count: page.length,
  });
  return {
    producer: "portal-os1",
    exportedAt: new Date().toISOString(),
    scope: { ...query, pageSha256 },
    assets: page,
    nextOffset: end < assets.length ? end : null,
  };
}

export async function readyExecutor(env: Env) {
  const executor = env.PRIVATE_RESEARCH_EXECUTOR;
  if (!executor) throw new InventoryError(503);
  const response = await executor.fetch("https://private-research.internal/ready", {
    redirect: "error",
    signal: AbortSignal.timeout(3000),
  });
  const info = response.ok && (await boundedJson(response, 1024));
  if (
    !row(info) ||
    info.ready !== true ||
    info.icvId !== "research-icv" ||
    info.capability !== "asset-discovery-v1"
  )
    throw new InventoryError(503);
  return executor;
}
export async function inspectInventory(
  executor: Fetcher,
  page: Awaited<ReturnType<typeof inventory>>,
  approvalRef: string,
  assignmentId: string,
) {
  const response = await executor.fetch("https://private-research.internal/inspect", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(30000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      approvalRef,
      assignmentId,
      capability: "asset-discovery-v1",
      recommendationOnly: true,
      page,
    }),
  });
  const result = response.ok && (await boundedJson(response, 4096));
  if (
    !row(result) ||
    result.pageSha256 !== page.scope.pageSha256 ||
    !list(result.rankedIds) ||
    result.rankedIds.length > 5 ||
    new Set(result.rankedIds).size !== result.rankedIds.length
  )
    throw new InventoryError(503);
  const recommendations = result.rankedIds.map((assetId) => {
    const asset = page.assets.find((a) => a.id === assetId);
    if (!asset) throw new InventoryError(503);
    return {
      assetId,
      provenance: asset.provenance.ref,
      ownership: { status: asset.ownership.status, ref: "ref" in asset.ownership ? asset.ownership.ref : null },
      distribution: {
        status: asset.distribution.status,
        ref: "ref" in asset.distribution ? asset.distribution.ref : null,
      },
    };
  });
  return {
    approvalRef,
    pageSha256: page.scope.pageSha256,
    recommendations,
    publicationApproved: false,
    rightsReviewRequired: true,
  };
}

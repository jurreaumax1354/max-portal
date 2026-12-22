import { qualificationGates } from "../../../portal-os/revenue-activation.js";
import { bindingStages, boundaries, type Boundary, type SourceReceipt, type SourceRecord } from "../../../icvs/mmos/sources.js";
import type { Candidate, Pin } from "../../../icvs/mmos/acquisition.js";
import type { ReadProjection, FactoryReader } from "../../../icvs/mmos/verification.js";
import { sha256 } from "./access.js";
import type { Env } from "./types.js";

const evidenceItems = [...qualificationGates, "runtime:staging", "runtime:production"];
type Root = { id: string; role: "verify" | "approve"; boundary: Boundary; scope: string;
  publicKey: string; from: number; until: number; revoked: boolean; synthetic: boolean };
type Enrolment = { record: SourceRecord; verifier: string; approver: string; verified: string; approved: string };
function list<T>(value?: string): T[] {
  try {
    const items = JSON.parse(value ?? "[]");
    return Array.isArray(items) && items.length <= 256 ? items.filter(Boolean) : [];
  } catch { return []; }
}
const ref = (v: unknown) => typeof v === "string" && /^[A-Za-z0-9][A-Za-z0-9:._-]{0,159}$/.test(v);
const valid = (item: Pick<Root, "from" | "until">, now: number) =>
  Number.isSafeInteger(item.from) && Number.isSafeInteger(item.until) && item.from > 0 && item.from <= now && now < item.until;
const bytes = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function verify(pin: string, signature: string, message: string) {
  try {
    if (!/^[A-Za-z0-9+/]{43}=$/.test(pin) || btoa(atob(pin)) !== pin) return false;
    const key = await crypto.subtle.importKey("raw", bytes(pin), "Ed25519", false, ["verify"]);
    return await crypto.subtle.verify("Ed25519", key, bytes(signature), new TextEncoder().encode(message));
  } catch { return false; }
}

async function onboard(env: Env, target: Candidate, scope: string, boundary: Boundary, entries: Enrolment[]) {
  const stages = Object.fromEntries(bindingStages.map(stage => [stage, "pending"])) as SourceReceipt["stages"];
  const receipt: SourceReceipt = { stages, boundary, scope, identified: false, verified: false, authorized: false,
    mode: "unavailable", attempted: false, connected: false, acquisitions: [],
    status: "AWAITING_AUTHORIZED_SOURCE", next: "Identify and independently verify an authorised " + boundary + " source." };
  const stop = (status: SourceReceipt["status"], next: string) => {
    const blocked = bindingStages.find(stage => stages[stage] === "pending");
    if (blocked) stages[blocked] = "blocked";
    if (["REVOKED", "SUSPENDED", "EXPIRED"].includes(status)) stages.monitoring = "blocked";
    return { receipt: Object.assign(receipt, { status, next }), read: undefined };
  };
  if (!entries.length) return { receipt, read: undefined };
  if (entries.length !== 1) return stop("CONFLICT", "Reconcile conflicting source registrations.");
  stages.identitySubmitted = "passed";
  const { record: r, verifier, approver, verified, approved } = entries[0];
  if (![r.source, r.owner, r.custodian, r.registration, r.verification, r.approval, verifier, approver].every(ref) ||
      r.method !== "service-binding-ed25519-v1" || r.origin !== target.origin || r.environment !== target.environment ||
      r.offering !== target.offering || r.version !== target.version || r.artifact !== target.digest ||
      typeof r.synthetic !== "boolean" || !Array.isArray(r.permissions) || r.permissions.length > 65 || !r.permissions.every(ref) ||
      typeof r.publicKey !== "string" || !/^[A-Za-z0-9+/]{43}=$/.test(r.publicKey) || btoa(atob(r.publicKey)) !== r.publicKey)
    return stop("UNVERIFIED", "Correct identity, candidate, scope or provenance.");
  if (boundary === "MII_EVIDENCE" && !evidenceItems.some(g => r.permissions.includes(g)))
    return stop("AWAITING_PERMISSION", "Specify authorised evidence gates or runtime scope.");
  const { source, owner, custodian, registration, verification, approval, from, until, method, permissions } = r;
  Object.assign(receipt, { identified: true, source, owner, custodian, registration, verification, approval,
    verifier, approver, method, permissions, fingerprint: await sha256(r.publicKey) });
  if (r.revoked !== false) return stop("REVOKED", "Obtain a new source mandate.");
  if (r.suspended !== false) return stop("SUSPENDED", "Resolve the source suspension.");
  if (!valid(r, Date.now()) || r.until > 8640000000000000) return stop("EXPIRED", "Obtain a current validity period.");
  receipt.from = from;
  receipt.until = until;
  const roots = list<Root>(env.MII_SOURCE_ROOTS);
  function root(id: string, role: Root["role"]) {
    const matches = roots.filter(k => k.id === id && k.boundary === boundary && k.scope === scope && k.role === role);
    const key = matches[0];
    return matches.length === 1 && key.revoked === false && key.synthetic === r.synthetic &&
      valid(key, Date.now()) && key.from <= from && key.until >= until ? key.publicKey : undefined;
  }
  const a = root(verifier, "verify"), b = root(approver, "approve");
  const canonical = JSON.stringify(r, Object.keys(r).sort());
  if (!a || a === r.publicKey || [owner, custodian, source].includes(verifier) ||
      !await verify(a, verified, "mii-source:verify:" + canonical))
    return stop("UNVERIFIED", "Verify the endpoint identity with independent trust material.");
  receipt.verified = true;
  const checked = r.synthetic ? "rehearsal" : "passed";
  stages.identityVerified = checked;
  if (!b || approver === source || b === a || b === r.publicKey || verifier === approver ||
      !await verify(b, approved, "mii-source:approve:" + canonical))
    return stop("AWAITING_PERMISSION", "Obtain independent, scoped connection approval.");
  stages.mandateValidated = checked;
  const required = boundary === "MII_ISSUER_DIRECTORY" ? "issuers" : boundary === "MII_FACTORY_RECORDS" ? "factory" : undefined;
  if (!permissions.includes("discover") || (required && !permissions.includes(required)) ||
      new Set(permissions).size !== permissions.length)
    return stop("AWAITING_PERMISSION", "Approve discovery and the required read scope for " + boundary + ".");
  stages.connectionAuthorized = checked;
  receipt.authorized = true;
  if (r.synthetic) receipt.mode = "synthetic";
  const binding = env[boundary];
  if (!binding) return stop("AWAITING_AUTHORIZED_SOURCE", "Install the approved private service binding.");
  stages.bindingSupplied = checked;
  async function fetchSigned(path: string) {
    if (!valid(r, Date.now())) throw Error("Expired");
    const nonce = crypto.randomUUID();
    const response = await binding!.fetch("https://mii.internal/" + path, { redirect: "manual",
      signal: AbortSignal.timeout(5000), headers: { "X-MII-Challenge": nonce, "X-MII-Scope": scope,
        "X-MII-Registration": registration } });
    if (response.status !== 200 || !response.body) throw Error("Unavailable");
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
    let size = 0, text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 131072) { await reader.cancel(); throw Error("Oversized"); }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    const digest = await sha256(text);
    const signature = response.headers.get("X-MII-Signature") ?? "";
    if (!valid(r, Date.now()) || !await verify(r.publicKey, signature,
      JSON.stringify(["mii-source:v1", boundary, source, registration, scope, path, nonce, digest])))
      throw Error("Invalid response");
    return { digest, data: JSON.parse(text) };
  }
  receipt.attempted = true;
  try {
    const { data } = await fetchSigned("ready");
    if (data.source !== source || data.boundary !== boundary || data.synthetic !== r.synthetic || data.active !== true)
      throw Error("Identity mismatch");
    stages.endpointVerified = checked;
    if (data.origin !== target.origin || data.environment !== target.environment ||
        data.offering !== target.offering || data.version !== target.version || data.artifact !== target.digest ||
        !Array.isArray(data.permissions) || data.permissions.length !== permissions.length ||
        !permissions.every(p => data.permissions.includes(p)))
      return stop("AWAITING_PERMISSION", "Reconcile signed endpoint origin, artifact and permissions with the approved registration.");
    stages.scopeTested = checked;
  } catch { return stop("CONNECTION_FAILED", "Check endpoint identity and availability; resume the same run."); }
  stages.activated = stages.monitoring = checked;
  receipt.connected = !r.synthetic;
  if (receipt.connected) receipt.mode = "live";
  receipt.status = r.synthetic ? "SYNTHETIC_REHEARSAL" : "CONNECTED";
  receipt.next = r.synthetic ? "Install a separately authorised live source." : "Await the required scoped records.";
  const read = async (item: string, path: string, expected?: string) => {
    if (!permissions.includes(item)) {
      receipt.acquisitions.push({ item, result: "AWAITING_PERMISSION" });
      return null;
    }
    try {
      const { data, digest } = await fetchSigned(path);
      if (expected && expected !== digest) throw Error("Digest mismatch");
      const revision = !r.synthetic && ref(data?.revision) && ref(data?.provenance)
        ? await sha256(JSON.stringify([data.revision, data.provenance])) : undefined;
      receipt.acquisitions.push({ item, digest, revision, result: r.synthetic ? "SYNTHETIC" : "RECEIVED" });
      return r.synthetic ? null : data;
    } catch {
      receipt.acquisitions.push({ item, result: "REJECTED" });
      return null;
    }
  };
  return { receipt, read };
}

export async function openSources(env: Env, run: string, target: Candidate, scope: string) {
  const registrations = list<Enrolment>(env.MII_SOURCE_REGISTRATIONS);
  const entries = (boundary: Boundary) => registrations.filter(e =>
    e.record?.scope === scope && e.record.boundary === boundary);
  const [directory, factory] = await Promise.all([boundaries[0], boundaries[2]].map(b =>
    onboard(env, target, scope, b, entries(b))));
  // A custodian can hold several gates, but a gate cannot have competing sources.
  const records = entries("MII_EVIDENCE");
  const disjoint = records.length <= evidenceItems.length && records.every(e =>
    Array.isArray(e.record.permissions) && evidenceItems.some(g => e.record.permissions.includes(g))) &&
    evidenceItems.every(g => records.filter(e => e.record.permissions.includes(g)).length <= 1);
  const groups = records.length > 1 && disjoint ? records.map(e => [e]) : [records];
  const evidence = await Promise.all(groups.map(group => onboard(env, target, scope, "MII_EVIDENCE", group)));
  const data = await directory.read?.("issuers", "issuers/" + run);
  const pins: Pin[] = Array.isArray(data) && data.length <= 512 ?
    data.filter(pin => pin && directory.receipt.permissions?.includes(pin.request)) : [];
  const read: ReadProjection = async (id, gate, digest) => {
    if (id !== scope || !/^[a-f0-9]{64}$/.test(digest)) return null;
    // A single adapter records denied reads locally before any fetch. With multiple
    // custodians never route an unassigned gate to an arbitrary source.
    const adapter = evidence.length === 1 ? evidence[0] :
      evidence.find(e => e.receipt.permissions?.includes(gate));
    return await adapter?.read?.(gate, "evidence/" + scope + "/" + gate + "/" + digest, digest) ?? null;
  };
  const compare: FactoryReader = async id => id === scope ? await factory.read?.("factory", "factory/" + scope) ?? null : null;
  const runtime = async (environment: "staging" | "production", digest: string) => {
    if (!/^[a-f0-9]{64}$/.test(digest)) return null;
    const item = "runtime:" + environment;
    const adapter = evidence.find(e => e.receipt.connected && e.receipt.permissions?.includes(item));
    return await adapter?.read?.(item, "runtime/" + scope + "/" + environment + "/" + digest, digest) ?? null;
  };
  return { runtime, sources: [directory.receipt, ...evidence.map(e => e.receipt), factory.receipt], pins, read, compare };
}

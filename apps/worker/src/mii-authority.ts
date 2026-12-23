import { readiness, contract } from "../../../icvs/mmos/runtime.js";
import { revenuePath, inputPlan } from "../../../icvs/mmos/inputs.js";
import { describeAcquisition } from "../../../icvs/mmos/sources.js";
import type { openSources } from "./mii-sources.js";
import { resolution, verifyGates, type ReadProjection, type FactoryReader } from "../../../icvs/mmos/verification.js";
import { candidates, eligible, gateProgress, projectRequests, type Decision, type Entry, type Pin, type Registry,
  type Signed } from "../../../icvs/mmos/acquisition.js";
import { reviewers } from "../../../icvs/mmos/supply.js";
import type { SnapshotRunView } from "../../../icvs/mii-snapshots.js";
import { sha256 } from "./access.js";

const reference = (v: unknown) => typeof v === "string" && /^[a-zA-Z0-9][a-zA-Z0-9:_@.-]{0,159}$/.test(v);
const digest = (v: unknown) => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
const time = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && v > 0;
export function signed(value: unknown): value is Signed {
  if (!value || typeof value !== "object") return false;
  const { decision: d, signature } = value as Signed;
  return Object.keys(value).length === 2 && typeof signature === "string" && /^[A-Za-z0-9+/]{86}==$/.test(signature) &&
    !!d && Object.keys(d).length === 15 && digest(d.scope) && digest(d.digest) &&
    [d.request, d.issuer, d.subject, d.source, d.provenance, d.reason, d.destination].every(reference) &&
    (d.previous === "none" || digest(d.previous)) && typeof d.synthetic === "boolean" &&
    Array.isArray(d.parents) && d.parents.length <= 8 && d.parents.every(v => v === "none" || digest(v)) &&
    time(d.from) && time(d.until) && d.from < d.until && ["accept", "reject", "revoke"].includes(d.action);
}

function message(d: Decision) {
  return "max-mii-authority:v1:" + JSON.stringify(d, Object.keys(d).sort());
}

const bytes = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function authentic(pin: Pin, entry: Entry) {
  try {
    const key = await crypto.subtle.importKey("raw", bytes(pin.publicKey), "Ed25519", false, ["verify"]);
    return await crypto.subtle.verify("Ed25519", key, bytes(entry.signature), new TextEncoder().encode(message(entry.decision)));
  } catch { return false; }
}

// No keys from headers, snapshots or the submitted envelope. Without a
// private operator configuration the registry can prepare requests only.
export async function registry(view: SnapshotRunView, owner: string, journal: Entry[], config?: string,
  submission?: unknown, now = Date.now(), initialDirectory: Pin[] = [], read?: ReadProjection, factory?: FactoryReader,
  connect?: (target: Parameters<typeof openSources>[2], scope: string) => ReturnType<typeof openSources>) {
  let pins: Pin[] = [];
  try {
    const data = JSON.parse(config ?? "[]");
    if (Array.isArray(data) && data.every(p => p && typeof p === "object")) pins = data.filter(p => p.synthetic === true);
  } catch { /* Missing or malformed trust configuration grants nothing. */ }
  const acquisition: Registry = [];
  let append: Entry | undefined;
  let matched = submission === undefined;
  for (const target of candidates(view)) {
    const scope = await sha256(JSON.stringify(["wp004", owner, view.id, view.source.digest, view.target.digest, target]));
    const connection = await connect?.(target, scope);
    const directory = connection?.pins ?? initialDirectory;
    const enrolled = directory.filter(pin => pin && pin.synthetic === false && pin.scope === scope &&
      pin.environment === target.environment && pin.origin === target.origin && pin.offering === target.offering &&
      pin.version === target.version && pin.artifact === target.digest && reference(pin.registration) &&
      time(pin.from) && time(pin.until) && typeof pin.revoked === "boolean");
    const all = [...pins.filter(p => p.scope === scope), ...enrolled];
    const history = journal.filter(item => item.decision.scope === scope);
    const usable = (k: Pin) => reference(k.issuer) && reference(k.role) && reference(k.request) &&
      typeof k.publicKey === "string" && /^[A-Za-z0-9+/]{43}=$/.test(k.publicKey) &&
      time(k.from) && time(k.until) && k.from <= now && now < k.until && k.revoked === false &&
      ![...pins, ...directory].some(other => other?.publicKey === k.publicKey &&
        (other.issuer !== k.issuer || other.synthetic !== k.synthetic)) &&
      all.filter(other => other.request === k.request && other.issuer === k.issuer).length === 1;
    const check = async (row: { id: string; issuerRole: string; requirement: string; purpose: string; needs: string[] },
      item: Entry, parents: Decision[]) => {
      const d = item.decision;
      const keys = all.filter(k => k.scope === scope && k.request === row.id && k.issuer === d.issuer);
      const key = keys[0];
      if (!key || !usable(key)) return false;
      if (!d.synthetic && ["origin", "factory", "founder"].includes(row.issuerRole) &&
          (d.digest !== target.digest || d.subject !== target.offering || d.source !== target.source)) return false;
      return keys.length === 1 && key && eligible(row, item, key, parents, target, owner, now) && await authentic(key, item);
    };
    const rows = await projectRequests(target, history, now, check);
    const issuers: Registry[number]["issuers"] = [];
    for (const key of all) {
      const row = rows.find(r => r.id === key.request && r.issuerRole === key.role);
      if (!row || !reference(key.issuer) || typeof key.publicKey !== "string") continue;
      const { issuer, role, request, from, until, revoked, synthetic } = key;
      const status = revoked ? "revoked" : now >= until ? "expired" : usable(key) ? "active" : "untrusted";
      issuers.push({ issuer, role, request, from, until, revoked, synthetic, status,
        registration: key.registration ?? "fixture", fingerprint: await sha256(key.publicKey) });
      const qualification = key.qualification;
      const review = role === "delegator" || role === "reviewer";
      const qualified = !review || (row.gate && qualification?.role === reviewers[row.gate] &&
        qualification.independent === true && reference(qualification.ref) && reference(qualification.reviewer) &&
        time(qualification.expiresAt) && qualification.expiresAt > now &&
        (role !== "reviewer" || qualification.reviewer === issuer));
      if (!synthetic && qualified && status === "active" && (role !== "founder" || issuer === "MAX-Founder"))
        (row.issuers ??= []).push(issuer);
    }
    for (const row of rows) {
      [row.resolution, row.next] = resolution(row);
      if (row.status === "unverified") {
        const prior = history.find(e => e.id === row.previous);
        const issuer = issuers.find(i => i.request === row.id && i.issuer === prior?.decision.issuer);
        if (issuer?.status === "expired" || issuer?.status === "revoked") {
          row.resolution = issuer.status;
          row.next = "Replace the inactive mandate and obtain a current signed decision.";
        }
      }
    }
    const authorizations = rows.flatMap(row => {
      if (row.status !== "accepted") return [];
      const entry = history.find(e => e.id === row.previous)!;
      return [{ request: row.id, issuer: entry.decision.issuer, decision: entry.id, until: entry.decision.until }];
    });
    const packet: Registry[number] = { ...target, scope, history, rows, issuers, authorizations, gates: gateProgress(rows),
      sources: connection?.sources };
    const supply = view.graph.find(n => n.requirement.id === target.node)?.result?.intake?.supply;
    const terms = supply && { territory: supply.territory, usage: supply.usage, delivery: supply.delivery,
      channel: supply.channel, from: supply.from, until: supply.until };
    await verifyGates(packet, terms, connection?.read ?? read, now, connection?.compare ?? factory);
    if (["wp008-v1", "wp009-v1", "wp010-v1", "wp011-v1", "wp011-r2", "wp012-v1", "wp013-v1","wp014-v1","wp015-v1","wp016-v1"].includes(view.target.version)) {
      packet.readiness = [];
      for (const environment of ["staging", "production"] as const) {
        const pending = readiness(packet, Date.now(), environment);
        const observation = pending.expected && connection ? await connection.runtime(environment, pending.expected) : null;
        packet.readiness.push(observation ? readiness(packet, Date.now(), environment, observation) : pending);
      }
    }
    for (const source of packet.sources ?? []) for (const item of source.acquisitions) {
      if (item.result !== "RECEIVED") continue;
      if (item.item.startsWith("runtime:")) {
        item.result = packet.readiness?.find(r => "runtime:" + r.environment === item.item)?.validated ?
          "OBSERVATION_VALIDATED" : "UNVERIFIED";
        item.basis = authorizations.filter(a => contract.approvals.some(id => id === a.request)).map(a => a.decision);
        continue;
      }
      if (item.item === "issuers") item.result = enrolled.length ? "SCOPED" : "NO_SCOPED_ISSUERS";
      else if (item.item === "factory") item.result = packet.factoryMatched ? "MATCHED" : "UNVERIFIED";
      else item.result = packet.gates.find(g => g.gate === item.item)?.evidence ? "VALIDATED_EXCERPT" : "UNVERIFIED";
      item.basis = authorizations.filter(a => item.item === "factory" || a.request.startsWith(item.item + ":") ||
        ["origin", "factory"].includes(a.request)).map(a => a.decision);
    }
    describeAcquisition(packet);
    packet.inputs = inputPlan(packet);
    if (packet.academy && ["wp010-v1", "wp011-v1", "wp011-r2", "wp012-v1", "wp013-v1","wp014-v1","wp015-v1","wp016-v1"].includes(view.target.version)) {
      const passed = view.graph.filter(node => node.result?.state === "passed");
      packet.firstRevenue = revenuePath(packet.inputs, passed.map(node => node.requirement.id));
    }
    acquisition.push(packet);
    if (!signed(submission) || submission.decision.scope !== scope) continue;
    const d = submission.decision;
    const row = rows.find(r => r.id === d.request);
    if (!row) continue;
    const id = await sha256(message(d));
    if (history.some(e => e.id === id && e.signature === submission.signature)) {
      matched = true;
      continue;
    }
    const previous = history.find(item => item.id === row.previous);
    if (row.previous !== d.previous || JSON.stringify(row.parents) !== JSON.stringify(d.parents) ||
      (previous && previous.decision.synthetic !== d.synthetic) ||
      (d.action === "revoke" && (!previous || previous.decision.action !== "accept" ||
        d.issuer !== previous.decision.issuer || d.subject !== previous.decision.subject)) ||
      (d.action === "accept" && row.blockers.length)) continue;
    const item = { ...submission, id, recorded: now };
    const parents = row.parents.flatMap(hash => history.filter(e => e.id === hash).map(e => e.decision));
    if (d.action === "accept" && parents.some(p => history.find(h => h.decision === p)!.recorded > d.from)) continue;
    if (!await check(row, item, parents)) continue;
    matched = true;
    append = item;
  }
  return { acquisition, append, matched };
}

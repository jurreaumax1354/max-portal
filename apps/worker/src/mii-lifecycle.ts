import type { Submission } from "../../../icvs/mmos/inputs.js";
import { registry, signed } from "./mii-authority.js";
import { openSources } from "./mii-sources.js";
import type { SourceHistory } from "../../../icvs/mmos/sources.js";
import type { Entry } from "../../../icvs/mmos/acquisition.js";
import { executeMiiGraph } from "../../../icvs/mii-execution.js";
import { reconcileSnapshots, type NodeResult, type SnapshotIdentity, type SnapshotNode, type SnapshotRunView,
  type SourceSnapshot, type TargetSnapshot } from "../../../icvs/mii-snapshots.js";
import type { MiiRun, Space, SpaceResult } from "../../../icvs/mii.js";
import { sha256, type StaffIdentity } from "./access.js";
import { allowsUnboundFixture, liveWriter } from "./session-write.js";
import type { Env } from "./types.js";

// This is the existing snapshot journal, including its historical storage keys.
const root = "mii.snapshots.v1";
const steps = (id: string) => root + ".step:" + id;
const summary = root + ".named-summary";
export const legacyNamedReceipt = "mii.execution.v1";
export const miiJson = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
export const miiLocal = (request: Request, env: Env) => allowsUnboundFixture(env) &&
  ["localhost", "127.0.0.1", "[::1]"].includes(new URL(request.url).hostname);
export const miiKey = (key: unknown): key is string => typeof key === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key);
export const miiId = (id: unknown): id is string => typeof id === "string" && /^(?:mii:)?[a-f0-9]{64}$/.test(id);

export type NamedPlan = {
  target: string;
  roots: string[];
  spaces: Space[];
  registrations: { id: string; verification: SpaceResult["verification"] }[];
  runtime?: { unavailable: string[]; truncated: string[] };
};
export type MiiInvocation = {
  id: string; observedAt: string; source: SourceSnapshot; target: TargetSnapshot;
  sourceIdentity: SnapshotIdentity; targetIdentity: SnapshotIdentity;
  named?: NamedPlan;
};
export type MiiCheckpoint = NodeResult & { verification?: SpaceResult["verification"] };
type BeginResult = { state: "opened"; run: MiiInvocation } | { state: "conflict" } | { state: "session-ended" };

async function identity(snapshot: SourceSnapshot | TargetSnapshot): Promise<SnapshotIdentity> {
  const { id, version, scope, provenance } = snapshot;
  return { id, version, scope, provenance, digest: await sha256(JSON.stringify(snapshot)) };
}

export class MiiLifecycle {
  constructor(private readonly env: Env, private readonly actor: StaffIdentity) {}
  private get fence() {
    const session = this.actor.sessionId ?? null;
    return [session, session, this.actor.id] as const;
  }

  async ids(key: string) {
    const pair = [this.actor.id, key.toLowerCase()];
    // Previously issued public IDs are retained. One key may bind only one input.
    return { snapshot: await sha256(JSON.stringify([root, ...pair])), named: "mii:" + await sha256(JSON.stringify(pair)) };
  }

  async read(id: string): Promise<MiiInvocation | null> {
    return this.record<MiiInvocation>(id, root);
  }

  private async record<T>(id: string, action: string): Promise<T | null> {
    const row = await this.env.DB.prepare("SELECT resource FROM access_audit WHERE id=? AND actor=? AND action=?")
      .bind(id, this.actor.id, action).first<{ resource: string }>();
    return row ? JSON.parse(row.resource) as T : null;
  }

  async begin(id: string, alternateId: string, source: SourceSnapshot, target: TargetSnapshot, named?: NamedPlan): Promise<BeginResult> {
    const sourceIdentity = await identity(source), targetIdentity = await identity(target);
    const input: MiiInvocation = { id, observedAt: new Date().toISOString(), source, target, sourceIdentity, targetIdentity,
      ...(named && { named }) };
    await this.env.DB.prepare(`INSERT INTO access_audit(id,actor,action,resource,status)
      SELECT ?,?,?,?,201 WHERE ${liveWriter}
        AND NOT EXISTS (SELECT 1 FROM access_audit WHERE id=? AND actor=? AND action IN (?,?))
      ON CONFLICT(id) DO NOTHING`)
      .bind(id, this.actor.id, root, JSON.stringify(input), ...this.fence, alternateId, this.actor.id, root, legacyNamedReceipt).run();
    const run = await this.read(id);
    if (!run) {
      const other = await this.read(alternateId) ?? await this.record(alternateId, legacyNamedReceipt);
      return other ? { state: "conflict" } : { state: "session-ended" };
    }
    if (run.sourceIdentity.digest !== sourceIdentity.digest || run.targetIdentity.digest !== targetIdentity.digest)
      return { state: "conflict" };
    return { state: "opened", run };
  }

  async authority(view: SnapshotRunView, input?: unknown): Promise<SnapshotRunView | null> {
    if (!view.graph.some(n => n.result?.intake || n.requirement.id === "acquisition"))
      return input === undefined ? view : null;
    const action = root + ".authority:" + view.id;
    const rows = await this.env.DB.prepare("SELECT resource FROM access_audit WHERE actor=? AND action=? ORDER BY rowid")
      .bind(this.actor.id, action).all<{ resource: string }>();
    const history = rows.results.map(r => JSON.parse(r.resource) as Entry);
    let config = this.env.MII_AUTHORITY_KEYS;
    if (this.env.MII_LOCAL_TRUST && allowsUnboundFixture(this.env)) {
      const response = await this.env.MII_LOCAL_TRUST.fetch("https://local.invalid/pins", { redirect: "manual" });
      config = response.ok ? await response.text() : undefined;
    }
    const { matched, append, acquisition } = await registry(view, this.actor.id, history, config, input,
      Date.now(), [], undefined, undefined, (target, scope) => openSources(this.env, view.id, target, scope));
    for (const packet of acquisition) {
      if (!packet.sources) continue;
      const key = root + ".sources:" + view.id + ":" + packet.scope;
      const previous = await this.env.DB.prepare("SELECT id,resource FROM access_audit WHERE actor=? AND action=? ORDER BY rowid DESC LIMIT 20")
        .bind(this.actor.id, key).all<{ id: string; resource: string }>();
      packet.sourceHistory = previous.results.map(row => JSON.parse(row.resource) as SourceHistory);
      // One observation per change, even on repeated or interrupted reads.
      const content = JSON.stringify(packet.sources);
      if (JSON.stringify(packet.sourceHistory[0]?.sources) === content) continue;
      const event = { at: Date.now(), sources: packet.sources };
      const prior = previous.results[0]?.id ?? "";
      const id = await sha256(JSON.stringify([this.actor.id, key, prior, content]));
      const saved = await this.env.DB.prepare(`INSERT INTO access_audit(id,actor,action,resource,status)
        SELECT ?,?,?,?,200 WHERE ${liveWriter} AND
          COALESCE((SELECT id FROM access_audit WHERE actor=? AND action=? ORDER BY rowid DESC LIMIT 1),'')=?
        ON CONFLICT(id) DO NOTHING`)
        .bind(id, this.actor.id, key, JSON.stringify(event), ...this.fence, this.actor.id, key, prior).run();
      if (!saved.meta.changes) {
        // A concurrent identical observation is safe. Otherwise retry from current policy.
        const latest = await this.env.DB.prepare("SELECT id,resource FROM access_audit WHERE actor=? AND action=? ORDER BY rowid DESC LIMIT 1")
          .bind(this.actor.id, key).first<{ id: string; resource: string }>();
        if (latest?.id !== id) return null;
        event.at = JSON.parse(latest.resource).at;
      }
      packet.sourceHistory = [event, ...packet.sourceHistory].slice(0, 20);
    }
    const intake = root + ".intake:" + view.id;
    // Persist only receipt metadata for an untrusted envelope. Never journal the
    // claimed issuer, raw signature, reason or provenance before validation.
    const envelope = signed(input) ? input : undefined;
    const packet = acquisition.find(p => p.scope === envelope?.decision.scope);
    const request = packet?.rows.find(r => r.id === envelope?.decision.request);
    if (input !== undefined && (!packet || !request || !envelope)) return null;
    const digest = envelope ? await sha256(JSON.stringify([
      JSON.stringify(envelope.decision, Object.keys(envelope.decision).sort()), envelope.signature])) : "";
    const statement = async (state: Submission["state"], reason: string, decisionId?: string) => {
      if (!packet || !request || !envelope) throw new Error("Missing scoped envelope");
      const id = await sha256(JSON.stringify([intake, this.actor.id, digest, state]));
      const receipt: Submission = { digest, request: request.id, state, at: Date.now(), reason };
      return this.env.DB.prepare(`INSERT INTO access_audit(id,actor,action,resource,status)
        SELECT ?,?,?,?,? WHERE ${liveWriter} AND
        (? IS NULL OR EXISTS (SELECT 1 FROM access_audit WHERE id=? AND actor=? AND action=?))
        ON CONFLICT(id) DO NOTHING`)
        .bind(id, this.actor.id, intake + ":" + packet.scope, JSON.stringify(receipt),
          state === "rejected" || state === "quarantined" ? 400 : 200, ...this.fence,
          decisionId ?? null, decisionId ?? null, this.actor.id, action);
    };
    const record = async (state: Submission["state"], reason: string) => (await statement(state, reason)).run();
    if (envelope && request && packet) {
      await record("received", "Scoped envelope fingerprint only.");
      const known = packet.issuers.some(i => i.request === request.id && i.issuer === envelope.decision.issuer);
      if (!known && !matched) {
        await record("quarantined", "No matching issuer mandate. Establish trust and resubmit the signed reference.");
        return null;
      }
      await record("under-review", "Check current signature, scope, mandate and dependency revisions.");
      if (!matched) {
        await record("rejected", "Invalid mandate, signature, decision scope or stale prerequisites. Inspect current inputs.");
        return null;
      }
    }
    if (!matched) return null;
    if (append) {
      // Compare the exact journal generation to prevent simultaneous stale responses.
      const insert = this.env.DB.prepare(`INSERT INTO access_audit(id,actor,action,resource,status)
        SELECT ?,?,?,?,201 WHERE ${liveWriter}
        AND (SELECT COUNT(*) FROM access_audit WHERE actor=? AND action=?)=?
        ON CONFLICT(id) DO NOTHING`)
        .bind(append.id, this.actor.id, action, JSON.stringify(append), ...this.fence,
          this.actor.id, action, history.length);
      // Failure to persist a verdict must never leave an effective decision behind.
      const verdict = await statement(append.decision.synthetic ? "synthetic" : "verified",
        "Authenticated decision at intake only. Consult current authorizations and gate results.", append.id);
      const [saved] = await this.env.DB.batch([insert, verdict]);
      if (!saved.meta.changes) return null;
    } else if (envelope && packet) {
      const prior = packet.history.find(e => e.signature === envelope.signature);
      if (prior) await record(prior.decision.synthetic ? "synthetic" : "verified",
        "Previously authenticated decision. Consult current authorizations and gate results.");
    }
    for (const item of acquisition) {
      const receipts = await this.env.DB.prepare("SELECT resource FROM access_audit WHERE actor=? AND action=? ORDER BY rowid DESC LIMIT 256")
        .bind(this.actor.id, intake + ":" + item.scope).all<{ resource: string }>();
      item.submissions = receipts.results.map(r => JSON.parse(r.resource) as Submission);
    }
    return acquisition.length ? { ...view, acquisition } : view;
  }

  async checkpoints(run: MiiInvocation) {
    // A successful checkpoint is terminal. Keep a later interrupted retry
    // from hiding verified results even if two requests overlap.
    const rows = await this.env.DB.prepare(`SELECT resource FROM access_audit WHERE rowid IN (
      SELECT coalesce(MAX(CASE WHEN status=200 THEN rowid END), MAX(rowid)) FROM access_audit
      WHERE actor=? AND action=? GROUP BY json_extract(resource,'$.requirementId'))`)
      .bind(this.actor.id, steps(run.id)).all<{ resource: string }>();
    return new Map(rows.results.map(row => {
      const result = JSON.parse(row.resource) as MiiCheckpoint;
      return [result.requirementId, result] as const;
    }));
  }

  async execute(run: MiiInvocation,
    adapter: (node: SnapshotNode, prerequisites: readonly MiiCheckpoint[]) => Promise<MiiCheckpoint>) {
    const graph = new Map(reconcileSnapshots(run.source, run.target).map(node => [node.requirement.id, node]));
    const recorded = await this.checkpoints(run);
    // Named observations have always been immutable for a command key. Snapshots
    // may resume unfinished tasks under the same key and current authority.
    const accepted = new Map([...recorded].filter(([, value]) => run.named || value.state === "passed"));
    return executeMiiGraph<SnapshotNode, MiiCheckpoint>(graph, node => node.requirement.dependsOn, async (node, parents) => {
      let result: MiiCheckpoint;
      try { result = await adapter(node, parents); }
      catch {
        result = { requirementId: node.requirement.id, state: "failed", gap: "UNVERIFIED", disposition: "waiting",
          observedAt: new Date().toISOString(), evidence: "The registered check failed. Verify the bound schema or runtime before retrying." };
      }
      // Concurrent retries can observe the same completed operation. Persist
      // one terminal proof while retaining each unfinished attempt.
      const immutable = run.named || result.state === "passed";
      const checkpointId = immutable ? await sha256(JSON.stringify([steps(run.id), node.requirement.id])) : crypto.randomUUID();
      const saved = await this.env.DB.prepare(`INSERT INTO access_audit(id,actor,action,resource,status)
        SELECT ?,?,?,?,? WHERE ${liveWriter} ON CONFLICT(id) DO NOTHING`).bind(checkpointId, this.actor.id, steps(run.id),
          JSON.stringify(result), result.state === "passed" ? 200 : 409, ...this.fence).run();
      if (!saved.meta.changes) {
        const prior = immutable && await this.record<MiiCheckpoint>(checkpointId, steps(run.id));
        if (prior) return prior;
        throw new Error("MII stopped before it could record a checkpoint");
      }
      return result;
    }, accepted);
  }

  async namedReceipt(id: string) {
    return await this.record<MiiRun>(id + ":named-summary", summary) ?? this.record<MiiRun>(id, legacyNamedReceipt);
  }

  async completeNamed(run: MiiRun) {
    const result = await this.env.DB.prepare(`INSERT INTO access_audit(id,actor,action,resource,status)
      SELECT ?,?,?,?,200 WHERE ${liveWriter} ON CONFLICT(id) DO NOTHING`)
      .bind(run.id + ":named-summary", this.actor.id, summary, JSON.stringify(run), ...this.fence).run();
    return { run: await this.namedReceipt(run.id), replayed: !result.meta.changes };
  }

  async recentNamed() {
    const rows = await this.env.DB.prepare(`SELECT resource FROM access_audit
      WHERE actor=? AND action IN (?,?) ORDER BY rowid DESC LIMIT 12`)
      .bind(this.actor.id, summary, legacyNamedReceipt).all<{ resource: string }>();
    return rows.results.map(row => JSON.parse(row.resource) as MiiRun);
  }

  async history() {
    const rows = await this.env.DB.prepare(`SELECT id,created_at AS observedAt,
      CASE WHEN action=? THEN 'historical-named'
           WHEN json_type(resource,'$.named') IS NOT NULL THEN 'named' ELSE 'snapshots' END AS mode
      FROM access_audit WHERE actor=? AND action IN (?,?) ORDER BY rowid DESC LIMIT 12`)
      .bind(legacyNamedReceipt, this.actor.id, root, legacyNamedReceipt)
      .all<{ id: string; observedAt: string; mode: "historical-named" | "named" | "snapshots" }>();
    return rows.results;
  }

  async existingNamedProof() {
    // A proof from any other World Lab operation is not automatically a named
    // MII proof. Accept old receipts or the exact canonical MAX-VIRTUAL step.
    return this.env.DB.prepare(`SELECT w.id FROM proof_worlds w
      JOIN access_audit a ON a.id=w.request_key AND a.actor=w.owner_id
      WHERE w.owner_id=? AND (
        (a.action=? AND json_extract(a.resource,'$.results[#-1].verification.worldId')=w.id)
        OR (a.action=? AND json_extract(a.resource,'$.named.target')='MAX-VIRTUAL' AND EXISTS (
          SELECT 1 FROM access_audit s WHERE s.actor=w.owner_id AND s.action=(? || a.id) AND s.status=200
            AND json_extract(s.resource,'$.requirementId')='MAX-VIRTUAL' AND json_extract(s.resource,'$.ref')=w.id))
      ) ORDER BY w.updated_at DESC,w.id LIMIT 1`)
      .bind(this.actor.id, legacyNamedReceipt, root, steps("")).first<{ id: string }>();
  }
}

export function snapshotRunView(run: MiiInvocation, results: ReadonlyMap<string, NodeResult>): SnapshotRunView {
  const facts = new Map(run.source.facts.map(fact => [fact.id, fact]));
  const graph = reconcileSnapshots(run.source, run.target).map(node => ({
    ...node, sourceEvidence: node.claims.map(id => facts.get(id)!), result: results.get(node.requirement.id),
  }));
  return { id: run.id, source: run.sourceIdentity, target: run.targetIdentity, graph, observedAt: run.observedAt,
    status: graph.some(node => !node.result) ? "pending"
      : graph.every(node => node.result?.state === "passed") ? (run.named ? "partial" : "complete")
      : graph.some(node => node.result?.state === "passed" || node.result?.disposition === "executed") ? "partial" : "blocked" };
}

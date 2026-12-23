import { inputPlan, revenuePath } from "../../icvs/mmos/inputs";
import type { SourceReceipt } from "../../icvs/mmos/sources";
import { conforms, verifyGates } from "../../icvs/mmos/verification";
import { expect, it } from "vitest";
import { registry } from "../../apps/worker/src/mii-authority";
import type { SnapshotRunView } from "../../icvs/mii-snapshots";
import type { Decision, Entry, Pin } from "../../icvs/mmos/acquisition";
import { reviewers } from "../../icvs/mmos/supply";

const view = { id: "fixture-run", source: { digest: "start" }, target: { digest: "end", scope: { environment: "local" } },
  graph: [{ requirement: { id: "acquisition", operation: { kind: "marketplace-environment" } }, result: { state: "passed" } }],
} as unknown as SnapshotRunView;
const encode = (data: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(data)));

async function harness() {
  const history: Entry[] = [];
  const pins: Pin[] = [];
  const keys = new Map<string, CryptoKeyPair>();
  const inspect = async (at = 100) => (await registry(view, "operator", history, JSON.stringify(pins), undefined, at)).acquisition[0]!;
  async function respond(request: string, changes: Partial<Decision> = {}, independent = true) {
    const { scope, rows } = await inspect();
    const row = rows.find(item => item.id === request)!;
    const issuer = row.issuerRole;
    const key = keys.get(issuer) ?? await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]) as CryptoKeyPair;
    keys.set(issuer, key);
    const pin = { scope, request, issuer, role: issuer, publicKey: encode(await crypto.subtle.exportKey("raw", key.publicKey)),
      from: 1, until: 200, synthetic: true, revoked: false, qualification: row.gate ? {
        reviewer: "reviewer", independent, role: reviewers[row.gate], ref: "qualified", expiresAt: 190,
      } : undefined };
    if (!pins.some(p => p.request === request)) pins.push(pin);
    const decision: Decision = { scope, request, issuer, subject: request.endsWith(":custody") ? "custodian" : "reviewer",
      previous: row.previous, parents: row.parents, action: "accept", from: 100, until: 180, synthetic: true,
      reason: "synthetic", source: "original", digest: "d".repeat(64), destination: "restricted", provenance: "proof:" + request, ...changes };
    const message = "max-mii-authority:v1:" + JSON.stringify(decision, Object.keys(decision).sort());
    const signature = encode(await crypto.subtle.sign("Ed25519", key.privateKey, new TextEncoder().encode(message)));
    const result = await registry(view, "operator", history, JSON.stringify(pins), { decision, signature }, 100);
    if (result.append) history.push(result.append);
    return result.matched;
  }
  return { history, pins, inspect, respond };
}

it("accepts only scoped synthetic evidence and invalidates review on withdrawal, expiry or changed records", async () => {
  const { inspect, respond, pins } = await harness();
  const status = async (name: string, at = 100) => (await inspect(at)).rows.find(row => row.id === name)?.status;
  expect(await respond("rights:custody")).toBe(true);
  expect(await respond("rights:delegate", {}, false)).toBe(false);
  const q = pins.find(p => p.request === "rights:delegate")!.qualification!;
  q.independent = true;
  q.reviewer = "custodian";
  expect(await respond("rights:delegate", { subject: "custodian" })).toBe(false);
  q.reviewer = "reviewer";
  expect(await respond("rights:delegate")).toBe(true);
  expect(await respond("rights:access", { source: "foreign" })).toBe(false);
  expect(await respond("rights:access")).toBe(true);
  expect(await respond("rights:evidence", { destination: "other" })).toBe(false);
  expect(await respond("rights:evidence")).toBe(true);
  expect(await respond("rights:review", { digest: "a".repeat(64) })).toBe(false);
  expect(await respond("rights:review")).toBe(true);
  expect(await status("rights:review")).toBe("synthetic");
  expect(await status("rights:review", 180)).toBe("expired");
  expect(await respond("rights:access", { action: "revoke" })).toBe(true);
  expect(await status("rights:access")).toBe("revoked");
  expect(await status("rights:review")).toBe("blocked");
  expect(await respond("rights:access")).toBe(true);
  expect(await status("rights:evidence")).toBe("blocked");
});

it("pins the origin and Factory chain, separates rejected and pending, and holds Founder operations", async () => {
  const { inspect, respond, history, pins } = await harness();
  expect(await respond("factory")).toBe(false);
  expect(await respond("origin", { scope: "f".repeat(64) })).toBe(false);
  expect(await respond("origin", { action: "reject" })).toBe(true);
  expect((await inspect()).rows[0]?.status).toBe("rejected");
  expect(await respond("origin")).toBe(true);
  expect(await respond("factory")).toBe(true);
  expect(await respond("release", { action: "reject" })).toBe(false);
  expect(await respond("publication")).toBe(false);
  for (const request of ["infrastructure", "isolation", "agreements", "support", "inventory", "booking", "settlement", "fulfillment"])
    expect(await respond(request)).toBe(true);
  expect(await respond("production")).toBe(false);
  expect((await registry(view, "other", history, JSON.stringify(pins))).acquisition[0]?.history).toEqual([]);
  expect((await inspect()).gates.every(g => g.verification === "unverified")).toBe(true);
});

it("walks every gate with independent fixture signatures and never changes the genuine qualification or Founder hold", async () => {
  const { inspect, respond } = await harness();
  for (const { gate } of (await inspect()).gates) {
    for (const step of ["custody", "delegate", "access", "evidence", "review"])
      expect(await respond(gate + ":" + step), gate + ":" + step).toBe(true);
  }
  const result = await inspect();
  expect(result.history).toHaveLength(45);
  expect(result.gates.every(gate => gate.review === "synthetic" && gate.verification === "unverified")).toBe(true);
  expect(await respond("origin")).toBe(true);
  expect(await respond("factory")).toBe(true);
  expect(await respond("release")).toBe(false);
}, 15000);

it("does not promote local keys, even if both key and signature claim genuine scope", async () => {
  const { pins, respond, inspect, history } = await harness();
  expect(await respond("origin")).toBe(true);
  const pin = { ...pins[0]!, synthetic: false };
  const result = await registry(view, "operator", [], JSON.stringify([pin]), history[0], 100);
  expect(result.matched).toBe(false);
  expect(result.acquisition[0]?.issuers).toEqual([]);
  const target = await inspect();
  const wrong = { ...pin, registration: "fixture", environment: target.environment, origin: "max-media",
    offering: target.offering, version: target.version, artifact: target.digest };
  const unknown = await registry(view, "operator", [], undefined, history[0], 100, [wrong]);
  expect(unknown.acquisition[0]?.issuers).toEqual([]);
  expect(target.authorizations).toEqual([]);
  expect(target.rows.find(row => row.id === "origin")?.resolution).toBe("rehearsal only");
});

it("isolates four origin contracts even for duplicate output names and bytes", async () => {
  const names = ["max-games", "max-media", "max-sports", "max-academy"];
  const scopeView = { ...view, graph: names.map(project => ({
    requirement: { id: project, operation: { kind: "commercial-intake" } },
    result: { intake: { origin: { project, environment: "local" }, offering: "fixture", producer: "fixture",
      supply: { digest: "c".repeat(64), version: "1", output: "same" } } },
  })) } as unknown as SnapshotRunView;
  const packets = (await registry(scopeView, "operator", [])).acquisition;
  expect(new Set(packets.map(p => p.scope)).size).toBe(4);
  for (const packet of packets) {
    const key = await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]) as CryptoKeyPair;
    const decision: Decision = { scope: packet.scope, request: "origin", issuer: packet.origin, subject: "fixture",
      previous: "none", parents: [], action: "accept", from: 100, until: 180, synthetic: true,
      reason: "synthetic", source: "same", digest: packet.digest, destination: "restricted", provenance: "fixture" };
    const message = "max-mii-authority:v1:" + JSON.stringify(decision, Object.keys(decision).sort());
    const signature = encode(await crypto.subtle.sign("Ed25519", key.privateKey, new TextEncoder().encode(message)));
    const pin = { scope: packet.scope, issuer: packet.origin, role: "origin", request: "origin",
      publicKey: encode(await crypto.subtle.exportKey("raw", key.publicKey)), synthetic: true, revoked: false, from: 1, until: 200 };
    const config = JSON.stringify([pin]);
    const accepted = await registry(scopeView, "operator", [], config, { decision, signature }, 110);
    expect(accepted.matched).toBe(true);
    const current = await registry(scopeView, "operator", [accepted.append!], config, undefined, 120);
    expect(current.acquisition.filter(p => p.history.length).map(p => p.origin)).toEqual([packet.origin]);
    const other = packets.find(p => p.scope !== packet.scope)!;
    expect((await registry(scopeView, "operator", [], config,
      { decision: { ...decision, scope: other.scope }, signature }, 110)).matched).toBe(false);
    expect((await registry(scopeView, "operator", [], JSON.stringify([{ ...pin, synthetic: false }]),
      { decision, signature }, 110)).matched).toBe(false);
  }
});

it("matches the exact excerpt, usage, gate, expiry and version; synthetic access cannot retrieve evidence", async () => {
  const { inspect, respond } = await harness();
  await respond("origin");
  await respond("factory");
  for (const step of ["custody", "delegate", "access", "evidence", "review"])
    await respond("rights:" + step);
  const target = await inspect();
  const terms = { territory: "sandbox", usage: "study", delivery: "memory", channel: "private", from: 1, until: 120 };
  const p = { scope: target.scope, gate: "rights" as const, source: "original", custodian: "custodian", destination: "restricted",
    environment: target.environment, project: target.origin, offering: target.offering, version: target.version, digest: target.digest,
    observedAt: 50, expiresAt: 110, terms, synthetic: true, facts: { licence: "fixture", ownerId: "example" } };
  expect(conforms(p, target, "rights", terms, 100)).toBe(true);
  for (const field of ["scope", "project", "offering", "version", "digest", "environment"])
    expect(conforms({ ...p, [field]: "different" }, target, "rights", terms, 100)).toBe(false);
  expect(conforms({ ...p, facts: {} }, target, "rights", terms, 100)).toBe(false);
  expect(conforms(p, target, "quote", terms, 100)).toBe(false);
  expect(conforms(p, target, "rights", { ...terms, territory: "other" }, 100)).toBe(false);
  expect(conforms(p, target, "rights", terms, 110)).toBe(false);
  let reads = 0;
  target.gates[0].verification = "verified";
  target.gates[0].evidence = "stale";
  await verifyGates({ ...target, academy: false }, terms, async () => { reads++; return p; }, 100);
  expect(reads).toBe(0);
  expect(target.gates[0].evidence).toBeUndefined();
  expect(target.gates.every(g => g.verification === "unverified")).toBe(true);
});

it("rejects missing delegations, conflicting revisions and invalid mandates while unrelated work advances", async () => {
  const { inspect, respond, pins } = await harness();
  expect(await respond("rights:custody")).toBe(true);
  expect(await respond("rights:access")).toBe(false);
  expect(await respond("rights:review")).toBe(false);
  expect(await respond("rights:custody", { previous: "none", reason: "conflict" })).toBe(false);
  expect(await respond("inventory")).toBe(true);
  const key = pins.find(p => p.request === "inventory")!;
  key.until = 90;
  expect(await respond("inventory", { reason: "expired" })).toBe(false);
  key.until = 200;
  key.role = "custodian";
  expect(await respond("inventory", { reason: "insufficient" })).toBe(false);
  const packet = await inspect();
  expect(packet.inputs?.inputs.find(i => i.id === "booking")?.missing).toContain("inventory");
  expect(packet.inputs?.inputs.find(i => i.id === "agreements")?.independent).toBe(true);
  expect(packet.inputs?.inputs.find(i => i.id === "release")?.category).toBe("Founder decision");
  expect(packet.authorizations).toEqual([]);
});

it("requires a separate Factory connection even with a directory mandate, and drops readiness on expiry", async () => {
  const packet = await (await harness()).inspect();
  packet.rows.find(r => r.id === "origin")!.status = "accepted";
  Object.assign(packet.rows.find(r => r.id === "factory")!, { issuers: ["fixture"], status: "pending" });
  const directory = { scope: packet.scope, mode: "live", status: "CONNECTED", connected: true, authorized: true, verified: true,
    boundary: "MII_ISSUER_DIRECTORY", permissions: ["discover", "issuers", "factory"] } as SourceReceipt;
  packet.sources = [directory];
  const ready = () => inputPlan(packet).inputs.find(i => i.id === "factory")!.readyForDecision;
  expect(ready()).toBe(false);
  packet.sources.push({ ...directory, boundary: "MII_FACTORY_RECORDS" });
  expect(ready()).toBe(true);
  packet.sources[1].status = "EXPIRED";
  expect(ready()).toBe(false);
  expect(packet.authorizations).toEqual([]);
});

it("keeps a signed synthetic excerpt out of Academy original references", async () => {
  const { inspect, respond } = await harness();
  for (const step of ["custody", "delegate", "access", "evidence"]) expect(await respond("rights:" + step)).toBe(true);
  const plan = inputPlan(await inspect());
  const rights = plan.gates.find(g => g.gate === "rights")!;
  expect(rights.intake.state).toBe("SYNTHETIC");
  expect(rights.intake.reference).toBeUndefined();
  expect(plan.gates.filter(g => g.intake.state === "MISSING")).toHaveLength(8);
});

it("keeps incomplete or synthetic review chains out of the first revenue verdict", async () => {
  const packet = await (await harness()).inspect();
  const plan = inputPlan(packet);
  const gate = plan.gates[0]!;
  // Simulate stale verdicts after the underlying source was withdrawn.
  gate.verification = "verified";
  for (const input of plan.inputs) input.state = "VERIFIED";
  expect(revenuePath(plan).independentlyVerified).toBe(0);
  gate.intake.state = "EXCERPT_VALIDATED";
  gate.intake.reference = { original: "fixture", issuer: "fixture", digest: "a".repeat(64), provenance: "test", expires: 200 };
  plan.inputs = plan.inputs.filter(input => input.id !== "factory");
  expect(revenuePath(plan).independentlyVerified).toBe(0);
  gate.review = "synthetic";
  expect(revenuePath(plan).gates[0]?.status).toBe("SYNTHETIC");
  expect(revenuePath(plan).revenue).toBe("NOT_VERIFIED");
});

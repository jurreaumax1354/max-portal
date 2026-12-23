import { applyD1Migrations, env as bindings } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { MiiLifecycle } from "../../apps/worker/src/mii-lifecycle";
import { dependencyOrder, type SnapshotRunView } from "../../icvs/mii-snapshots";
import { expect, it } from "vitest";
import { openSources } from "../../apps/worker/src/mii-sources";
import type { Env } from "../../apps/worker/src/types";
import { sha256 } from "../../apps/worker/src/access";
import { boundaries, type Boundary, type SourceRecord } from "../../icvs/mmos/sources";
import { currentRevision, matchesRegistration, type FactoryRecord } from "../../icvs/mmos/verification";
import type { Registry } from "../../icvs/mmos/acquisition";

const scope = "a".repeat(64);
const target = { node: "fixture", origin: "MAX-GAMES", environment: "sandbox", offering: "test",
  version: "1", digest: "b".repeat(64), source: "output", producer: "fixture", academy: false };
const encode = (data: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(data)));
async function key() {
  const pair = await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]) as CryptoKeyPair;
  return { publicKey: encode(await crypto.subtle.exportKey("raw", pair.publicKey)),
    sign: async (data: string) => encode(await crypto.subtle.sign("Ed25519", pair.privateKey, new TextEncoder().encode(data))) };
}

async function fixture(boundary: Boundary, change: Partial<SourceRecord> = {}, scopeId = scope, challenge = {}) {
  const [service, verifier, approver] = await Promise.all([key(), key(), key()]);
  const common = { boundary, scope: scopeId, from: 1, until: Date.now() + 60000, synthetic: true, revoked: false };
  const { origin, environment, offering, version } = target;
  const record: SourceRecord = { ...common, origin, environment, offering, version, source: "fixture", owner: "operator", custodian: "custodian",
    artifact: target.digest, method: "service-binding-ed25519-v1", publicKey: service.publicKey,
    registration: "demo", verification: "identity", approval: "permission", suspended: false,
    permissions: ["discover", "issuers", "factory", "rights"], ...change };
  const body = JSON.stringify(record, Object.keys(record).sort());
  const registration = { record, verifier: "verifier", approver: "approver",
    verified: await verifier.sign("mii-source:verify:" + body), approved: await approver.sign("mii-source:approve:" + body) };
  const roots = [{ ...common, id: "verifier", role: "verify", publicKey: verifier.publicKey },
    { ...common, id: "approver", role: "approve", publicKey: approver.publicKey }];
  const calls: string[] = [];
  let replay = "";
  const env = { MII_SOURCE_REGISTRATIONS: JSON.stringify([registration]), MII_SOURCE_ROOTS: JSON.stringify(roots),
    [boundary]: { async fetch(url: string, init: RequestInit) {
      const path = new URL(url).pathname.slice(1);
      calls.push(path);
      const nonce = new Headers(init.headers).get("X-MII-Challenge");
      const data = path === "ready" ? JSON.stringify({ boundary, source: record.source, active: true, synthetic: true, origin, environment, offering, version, artifact: record.artifact, permissions: record.permissions, ...challenge }) : '"private-canary"';
      const sig = await service.sign(JSON.stringify(["mii-source:v1", boundary, record.source, record.registration,
        scopeId, path, nonce, await sha256(data)]));
      const signature = replay || sig;
      if (path !== "ready") replay = sig;
      return new Response(data, { headers: { "X-MII-Signature": signature } });
    } } } as unknown as Env;
  return { env, registration, roots, calls };
}

it.each(boundaries)("challenges %s, rejects replay and never promotes a rehearsal", async boundary => {
  const { env, calls } = await fixture(boundary);
  const session = await openSources(env, "run", target, scope);
  const source = session.sources.find(s => s.boundary === boundary)!;
  expect(source).toMatchObject({ verified: true, authorized: true, connected: false, status: "SYNTHETIC_REHEARSAL" });
  expect(session.pins).toEqual([]);
  expect(await session.compare(scope)).toBeNull();
  expect(await session.read(scope, "rights", await sha256('"private-canary"'))).toBeNull();
  expect(source.acquisitions[0].result).toBe("SYNTHETIC");
  expect(JSON.stringify(session)).not.toContain("private-canary");
  expect(calls).toHaveLength(2);
  expect((await openSources(env, "run", target, scope)).sources.find(s => s.boundary === boundary)?.status)
    .toBe("CONNECTION_FAILED");
});

it("requires both approvals, unique enrolment and exact origin, artifact and scope before connection", async () => {
  const { env, registration, calls, roots } = await fixture("MII_EVIDENCE");
  for (const origin of ["MAX-MEDIA", "MAX-SPORTS", "MAX-ACADEMY"])
    await openSources(env, "run", { ...target, origin }, scope);
  await openSources(env, "run", { ...target, digest: "c".repeat(64) }, scope);
  await openSources(env, "run", target, "elsewhere");
  for (const entries of [[registration, registration], [{ ...registration, approved: "" }],
    [{ ...registration, verified: "" }], [{ ...registration, record: { ...registration.record, owner: "changed" } }]]) {
    env.MII_SOURCE_REGISTRATIONS = JSON.stringify(entries);
    await openSources(env, "run", target, scope);
  }
  env.MII_SOURCE_REGISTRATIONS = JSON.stringify([registration]);
  roots[1].revoked = true;
  env.MII_SOURCE_ROOTS = JSON.stringify(roots);
  await openSources(env, "run", target, scope);
  expect(calls).toEqual([]);
});

it("rejects withdrawn mandates, scope creep and a mismatched excerpt digest", async () => {
  for (const [change, status] of [[{ until: 2 }, "EXPIRED"], [{ revoked: true }, "REVOKED"],
    [{ suspended: true }, "SUSPENDED"]] as const) {
    const { env, calls } = await fixture("MII_EVIDENCE", change);
    expect((await openSources(env, "run", target, scope)).sources[1].status).toBe(status);
    expect(calls).toEqual([]);
  }
  const { env, calls } = await fixture("MII_EVIDENCE");
  const session = await openSources(env, "run", target, scope);
  await session.read(scope, "owner", target.digest);
  await session.read("other", "rights", target.digest);
  expect(calls).toEqual(["ready"]);
  await session.read(scope, "rights", target.digest);
  expect(session.sources[1].acquisitions.map(a => a.result)).toEqual(["AWAITING_PERMISSION", "REJECTED"]);
});

it("separates independent registration comparison from release and invalidates stale records", () => {
  const packet = { ...target, scope } as Registry[number];
  const record = { ...target, scope, project: target.origin, registered: true, releaseAuthority: "MAX-Founder",
    effectiveAt: 1, observedAt: 2, expiresAt: 10, published: false, releaseAuthorized: false,
    synthetic: false, provenance: "fixture", revision: "v1", withdrawn: false, revoked: false, superseded: false } as unknown as FactoryRecord;
  expect(matchesRegistration(record, packet, 5)).toBe(true);
  expect(matchesRegistration(record, packet, 10)).toBe(false);
  for (const field of ["withdrawn", "revoked", "superseded"]) expect(currentRevision({ ...record, [field]: true })).toBe(false);
  for (const patch of [{ synthetic: true }, { version: "other" }, { registered: false }, { releaseAuthority: "operator" }])
    expect(matchesRegistration({ ...record, ...patch }, packet, 5)).toBe(false);
});

it("rejects overlapping gate assignments before discovery and retries a failed connection safely", async () => {
  const { env, calls, registration } = await fixture("MII_EVIDENCE");
  env.MII_SOURCE_REGISTRATIONS = JSON.stringify([registration, registration]);
  expect((await openSources(env, "run", target, scope)).sources[1].status).toBe("CONFLICT");
  expect(calls).toEqual([]);
  env.MII_SOURCE_REGISTRATIONS = JSON.stringify([registration]);
  const service = env.MII_EVIDENCE;
  env.MII_EVIDENCE = { fetch: async () => { throw Error("private-canary"); } } as unknown as Fetcher;
  const failed = await openSources(env, "run", target, scope);
  expect(failed.sources[1].status).toBe("CONNECTION_FAILED");
  expect(JSON.stringify(failed)).not.toContain("private-canary");
  env.MII_EVIDENCE = service;
  expect((await openSources(env, "run", target, scope)).sources[1].status).toBe("SYNTHETIC_REHEARSAL");
});

it("retains changed source observations across sessions in the same owner journal only", async () => {
  const local = bindings as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
  await applyD1Migrations(local.DB, local.TEST_MIGRATIONS);
  const view = { id: "fixture-run", source: { digest: "start" }, target: { digest: "end" },
    graph: [{ requirement: { id: target.node, operation: { kind: "commercial-intake" } },
      result: { intake: { origin: { project: target.origin, environment: target.environment },
        producer: target.producer, offering: target.offering,
        supply: { version: target.version, digest: target.digest, output: target.source } } } }],
  } as unknown as SnapshotRunView;
  const inspect = async (config: Partial<Env> = {}, id = "governor") => {
    const lifecycle = new MiiLifecycle({ ...local, ...config }, { id, role: "Governor" });
    return (await lifecycle.authority(view))!.acquisition![0];
  };
  const initial = await inspect();
  const { env, registration } = await fixture("MII_EVIDENCE", {}, initial.scope);
  expect((await inspect(env)).sourceHistory).toHaveLength(2);
  expect((await inspect(env)).sourceHistory).toHaveLength(2);
  registration.record.revoked = true;
  env.MII_SOURCE_REGISTRATIONS = JSON.stringify([registration]);
  const revoked = await inspect(env);
  expect(revoked.sourceHistory?.map(h => h.sources[1].status)).toEqual([
    "REVOKED", "SYNTHETIC_REHEARSAL", "AWAITING_AUTHORIZED_SOURCE"]);
  expect(revoked.authorizations).toEqual([]);
  expect(revoked.gates.every(g => g.verification === "unverified")).toBe(true);
  expect((await inspect(env, "another")).sourceHistory).toHaveLength(1);
});

it("stops activation after a signed identity response with an incompatible scope", async () => {
  for (const change of [{ origin: "MAX-SPORTS" }, { version: "stale" }, { permissions: ["discover"] }]) {
    const { env, calls } = await fixture("MII_EVIDENCE", {}, scope, change);
    const result = (await openSources(env, "run", target, scope)).sources[1];
    expect(result.stages).toMatchObject({ endpointVerified: "rehearsal", scopeTested: "blocked", activated: "pending" });
    expect(result.connected).toBe(false);
    expect(calls).toEqual(["ready"]);
  }
});

it("detects circular, duplicate and unknown prerequisites before evaluating inputs", () => {
  const a = { id: "access", dependsOn: ["custody"] };
  const b = { id: "custody", dependsOn: ["access"] };
  expect(() => dependencyOrder([a, b])).toThrow(/cyclic/);
  expect(() => dependencyOrder([a])).toThrow(/unknown/);
  expect(() => dependencyOrder([a, a])).toThrow(/Duplicate/);
  expect(dependencyOrder([a, { ...b, dependsOn: [] }]).map(i => i.id)).toEqual(["custody", "access"]);
});

it("bounds runtime discovery and retries on the next invocation without using rehearsal permissions", async () => {
  const { env, calls } = await fixture("MII_EVIDENCE", { permissions: ["discover", "runtime:staging"] });
  const original = env.MII_EVIDENCE;
  let bounded = false;
  env.MII_EVIDENCE = { fetch: async (_: string, init: RequestInit) => {
    bounded = !!init.signal && init.redirect === "manual";
    throw new DOMException("private-canary", "TimeoutError");
  } } as unknown as Fetcher;
  const failed = await openSources(env, "run", target, scope);
  expect(bounded).toBe(true);
  expect(failed.sources[1].status).toBe("CONNECTION_FAILED");
  expect(JSON.stringify(failed)).not.toContain("private-canary");
  env.MII_EVIDENCE = original;
  const retry = await openSources(env, "run", target, scope);
  expect(retry.sources[1].status).toBe("SYNTHETIC_REHEARSAL");
  expect(await retry.runtime("production", target.digest)).toBeNull();
  expect(await retry.runtime("staging", target.digest)).toBeNull();
  expect(calls).toEqual(["ready"]);
});

import { expect, it } from "vitest";
import { agreementState, contract, credentialState, incidentStatus, matchesRuntime, measured, readiness, recoverable,
  services, shortfalls, telemetry, type RuntimeEvidence } from "../../icvs/mmos/runtime";

const now = 400000;
const credential = { reference: "managed-ref", isolated: true, managed: true, accessible: true,
  environment: "production" as const, rotateBy: now + 10, expiresAt: now + 20 };

it("rejects missing, foreign, expired and unmanaged references independently", () => {
  const check = (change: Partial<typeof credential>) => credentialState({ ...credential, ...change }, "production", now);
  expect(check({})).toBe("REFERENCE_CHECKED");
  expect(check({ reference: "" })).toBe("MISSING_REFERENCE");
  expect(check({ managed: false })).toBe("UNAUTHORIZED_SOURCE");
  expect(check({ accessible: false })).toBe("PROVIDER_INACCESSIBLE");
  expect(check({ expiresAt: now })).toBe("EXPIRED");
  expect(check({ rotateBy: now })).toBe("ROTATION_REQUIRED");
  expect(credentialState(credential, "staging", now)).toBe("ENVIRONMENT_MISMATCH");
});

it("detects exhausted database connections, saturated queues and unavailable limits", () => {
  expect(shortfalls("journal", services.journal)).toEqual([]);
  expect(shortfalls("journal", { ...services.journal, dbConcurrency: 0, queueDepth: 0, memoryMiB: NaN }))
    .toEqual(["memoryMiB", "dbConcurrency", "queueDepth"]);
  expect(shortfalls("payments")).toContain("requestsPerSecond");
});

const recovery = { backup: "backup", restore: "restore", integrity: true, restart: true, retention: true,
  restrictedDeletion: true, rpoSeconds: 300, rtoSeconds: 1800 };
it("fails closed on corruption, deletion, retention and recovery objectives", () => {
  expect(recoverable(recovery)).toBe(true);
  for (const change of [{ integrity: false }, { restart: false }, { rpoSeconds: 301 }, { rtoSeconds: 1801 },
    { retention: false }, { restrictedDeletion: false }]) expect(recoverable({ ...recovery, ...change })).toBe(false);
});

const signals = Object.fromEntries(telemetry.map(k => [k, k === "availability" ? 100 : 0])) as Record<typeof telemetry[number], number>;
const health = { signals, synthetic: false, observedAt: now, audit: "audit", monitor: "monitor" };
it("requires fresh telemetry and containment, independent review and a healthy post-restore sample", () => {
  for (const change of [{ synthetic: true }, { observedAt: 1 }, { monitor: "" }])
    expect(incidentStatus({ ...health, ...change }, now)).toBe("UNVERIFIED");
  expect(incidentStatus({ ...health, signals: { ...signals, securityEvents: 1 } }, now)).toMatch(/^P1/);
  expect(incidentStatus({ ...health, signals: { ...signals, queue: 1 } }, now)).toMatch(/^P2/);
  const open = { opened: 1, restored: 2, contained: true, isolationRetested: true, audit: "case", owner: "a", reviewer: "a" };
  expect(incidentStatus(health, now, open)).toMatch(/^OPEN/);
  expect(incidentStatus(health, now, { ...open, reviewer: "b" })).toBe("HEALTH_CHECKED");
});

it("invalidates expired agreements even when limits are adequate", () => {
  const terms = { id: "test", capability: "factory" as const, environment: "staging" as const, region: "test",
    allowedRegion: true, terms: "terms", processing: true, security: true, support: "support", incidentOwner: "ops",
    availabilityPercent: 100, renewBy: now + 1, expiresAt: now + 2, revoked: false, limits: services.factory, evidence: "ref" };
  expect(agreementState(terms, "factory", "staging", now)).toBe("TERMS_CHECKED");
  expect(agreementState(terms, "factory", "production", now)).toBe("INCOMPLETE");
  expect(agreementState(terms, "factory", "staging", now+1)).toBe("RENEWAL_REQUIRED");
  expect(agreementState(terms, "factory", "staging", now+2)).toBe("EXPIRED");
});

it("denies local declarations, mismatched identity, missing authority and synthetic evidence without echoing secrets", () => {
  const target = { scope: "scope", offering: "output", version: "1", digest: "b".repeat(64), origin: "MAX-GAMES" };
  const packet = { ...target, authorizations: [], history: [] } as unknown as Parameters<typeof readiness>[0];
  const observation = { ...target, schema: contract.schema, application: contract.application, environment: "production",
    artifact: target.digest, configDigest: target.digest, deploymentVersion: "v1", owner: "ops", runtime: "worker",
    observedAt: now, expiresAt: now+1, synthetic: false, revoked: false, secrets: { raw: "private-canary" } } as unknown as RuntimeEvidence;
  expect(matchesRuntime(observation, packet, "production", now)).toBe(true);
  expect(matchesRuntime(observation, packet, "staging", now)).toBe(false);
  for (const change of [{ origin: "MAX-MEDIA" }, { synthetic: true }, { revoked: true }, { configDigest: "" }])
    expect(matchesRuntime({ ...observation, ...change }, packet, "production", now)).toBe(false);
  const result = readiness(packet, now, "production", observation);
  expect(result).toMatchObject({ capacity: "CAPACITY_NOT_VERIFIED", validated: false, productionReady: false, hostedVerified: false });
  expect(JSON.stringify(result)).not.toContain("private-canary");
});


it("does not substitute a grant, stale observation or synthetic benchmark for service capacity", () => {
  const sample = { service: "factory" as const, synthetic: false, runtime: "isolated-unit", artifact: "test", audit: "sample",
    observedAt: now, sustainedSeconds: 60, requestsPerSecond: 2, concurrency: 8, burstFactor: 2, rejected: 0, failoverTested: true };
  const check = (change: Partial<typeof sample>) => measured({ ...sample, ...change }, "factory", "isolated-unit", "test", now);
  expect(check({})).toBe(true);
  for (const change of [{ synthetic: true }, { artifact: "other" }, { runtime: "other" }, { rejected: 1 },
    { failoverTested: false }, { sustainedSeconds: 1 }, { requestsPerSecond: 1 }, { observedAt: now + 1 }])
    expect(check(change)).toBe(false);
  expect(measured(sample, "factory", "isolated-unit", "test", now + 86400001)).toBe(false);
});

it("requires the same current projection digest on every mandate and the authenticated source receipt", () => {
  // Isolated projection unit test, no enrolment, signature or actual grant.
  const candidate = { scope: "test", offering: "test", origin: "MAX-GAMES", digest: "b".repeat(64), version: "v1" };
  const digest = "a".repeat(64);
  const destination = "runtime:staging";
  const authorizations = ["infrastructure", "isolation", "agreements", "support"].map(request =>
    ({ request, issuer: "test:" + request, decision: request, until: now + 1 }));
  const history = authorizations.map(a => ({ id: a.request, decision: { ...a, action: "accept", synthetic: false,
    source: "test-source", from: 1, digest, destination, subject: candidate.offering } }));
  const acquisitions = [{ item: destination, result: "RECEIVED", digest }];
  const source = { boundary: "MII_EVIDENCE", source: "test-source", permissions: [destination], acquisitions,
    mode: "live", connected: true, until: now + 10, custodian: "test-custodian" };
  const packet = { ...candidate, history, authorizations, sources: [source] } as unknown as Parameters<typeof readiness>[0];
  const projection = { ...candidate, application: contract.application, schema: contract.schema, environment: "staging",
    artifact: candidate.digest, configDigest: digest, deploymentVersion: "v1", owner: "ops", runtime: "unit",
    observedAt: now, expiresAt: now+10, synthetic: false, revoked: false,
    secrets: { [contract.credentials[0]]: { ...credential, environment: "staging", reference: "private-canary" } }
  } as unknown as RuntimeEvidence;
  const check = () => readiness(packet, now, "staging", projection);
  expect(check()).toMatchObject({ allowed: true, validated: true, hostedVerified: false, productionReady: false });
  expect(JSON.stringify(check())).not.toContain("private-canary");
  expect(readiness(packet, now, "production", projection).allowed).toBe(false);
  expect(readiness(packet, now+1, "staging", projection).allowed).toBe(false);
  acquisitions[0].digest = candidate.digest;
  expect(check().validated).toBe(false);
  acquisitions[0].digest = digest;
  history[1].decision.digest = candidate.digest;
  expect(check().allowed).toBe(false);
  history[1].decision.digest = digest;
  source.custodian = authorizations[1].issuer;
  expect(check().allowed).toBe(false);
});

import type { Registry } from "./acquisition.js";

// Planning floors for a small synthetic pilot, never a purchased allocation or SLA.
const pilot = { cpuMsPerSecond: 200, memoryMiB: 128, storageMiB: 1024, dbConcurrency: 4,
  requestsPerSecond: 10, concurrency: 8, queueDepth: 20, jobsPerMinute: 2, networkMbps: 2, scaleFactor: 2, replicas: 2 };
export const services = {
  storefront: { ...pilot, requestsPerSecond: 20, networkMbps: 8, dbConcurrency: 0 },
  marketplace: pilot, identity: { ...pilot, requestsPerSecond: 5 },
  payments: { ...pilot, requestsPerSecond: 2 }, delivery: { ...pilot, storageMiB: 8192, networkMbps: 20 },
  factory: { ...pilot, requestsPerSecond: 2 }, evidence: { ...pilot, storageMiB: 2048 },
  journal: { ...pilot, dbConcurrency: 8 }, operations: { ...pilot, jobsPerMinute: 10 },
};
export type Service = keyof typeof services;
export const serviceIds = Object.keys(services) as Service[];
export const environments = ["development", "isolated-test", "staging", "production"] as const;
export type Environment = typeof environments[number];
export const credentials = ["CUSTOMER_IDENTITY:OIDC_CLIENT_SECRET", "PAYMENTS:STRIPE_SECRET_KEY",
  "marketplace:DOWNLOADS_SECRET", "marketplace:SPORTS_TELEMETRY_TOKEN", "portal:STAFF_JWT_SECRET",
  "portal:MII_SOURCE_ROOTS", "portal:MII_SOURCE_REGISTRATIONS"] as const;
export const boundaries = ["authenticatedRuntimeConnection", "workloadApproved", "backupEncrypted", "operationalOwner", "staffCustomerSeparation", "factoryIdentity", "originIsolation", "serviceAuthentication",
  "separateDatabases", "separateStorage", "secretIsolation", "sessionAudience", "denyForeignOrigins",
  "privateApi", "tls", "timeouts", "boundedRetries", "rateLimits", "failureIsolation", "revocationPropagation"] as const;
export const storage = ["customers", "offers", "factory", "evidence", "decisions", "journal", "checkpoints", "audit"] as const;
export const telemetry = ["availability", "errors", "latency", "saturation", "database", "queue", "authFailures",
  "securityEvents", "authorityFailures", "evidenceFailures", "executionFailures", "recovery"] as const;
export const contract = {
  schema: "mii.runtime.v1", application: "MAX-MARKETPLACE", environments, credentials, boundaries, storage,
  services, telemetry, dependencies: ["Portal-OS1", "MAX-FACTORY", "approved originating space", "customer identity",
    "dedicated D1", "PAYMENTS", "DOWNLOADS", "MII_ISSUER_DIRECTORY", "MII_EVIDENCE", "MII_FACTORY_RECORDS"],
  variables: ["ENVIRONMENT", "MARKETPLACE_ORIGIN", "ALLOWED_ORIGINS", "OIDC_ISSUER", "OIDC_CLIENT_ID"],
  approvals: ["infrastructure", "isolation", "agreements", "support", "production"],
  objectives: { rpoSeconds: 300, rtoSeconds: 1800, availabilityPercent: 99.9, p95Ms: 500, saturationPercent: 80 },
  workload: "Proposed pilot: steady requests/second per service, 2x burst, two failure domains. Not a provider commitment.",
  incidence: "Record severity, observation digest and owner in audit. Contain, restore from verified backup, recheck isolation and health; require incident review before closure.",
} as const;

type Resources = typeof pilot;
const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;
const current = (n: number, now: number) => Number.isSafeInteger(n) && n > now;
const ref = (s: unknown) => typeof s === "string" && /^[a-zA-Z0-9][\w:.-]{0,119}$/.test(s);
export function shortfalls(id: Service, limits?: Resources) {
  return (Object.keys(services[id]) as (keyof Resources)[]).filter(key =>
    !limits || !finite(limits[key]) || limits[key] < services[id][key]);
}

type SecretMetadata = { environment: Environment; managed: boolean; accessible: boolean; isolated: boolean;
  expiresAt: number; rotateBy: number; reference: string };
export function credentialState(meta: SecretMetadata | undefined, environment: Environment, now: number) {
  if (!meta || !ref(meta.reference)) return "MISSING_REFERENCE";
  if (meta.managed !== true) return "UNAUTHORIZED_SOURCE";
  if (meta.environment !== environment || meta.isolated !== true) return "ENVIRONMENT_MISMATCH";
  if (meta.accessible !== true) return "PROVIDER_INACCESSIBLE";
  if (!current(meta.expiresAt, now)) return "EXPIRED";
  if (!current(meta.rotateBy, now)) return "ROTATION_REQUIRED";
  return "REFERENCE_CHECKED";
}

type Agreement = { id: string; capability: Service; environment: Environment; region: string; allowedRegion: boolean;
  terms: string; pricingRef?: string; processing: boolean; security: boolean; support: string; incidentOwner: string;
  availabilityPercent: number; renewBy: number; expiresAt: number; revoked: boolean; limits: Resources; evidence: string };
export function agreementState(a: Agreement | undefined, id: Service, env: Environment, now: number) {
  if (!a) return "NOT_RECEIVED";
  if (a.revoked !== false) return "REVOKED_OR_UNKNOWN";
  if (!current(a.expiresAt, now)) return "EXPIRED";
  if (!current(a.renewBy, now) || a.renewBy > a.expiresAt) return "RENEWAL_REQUIRED";
  return a.capability === id && a.environment === env && a.processing === true && a.security === true &&
    [a.id, a.terms, a.region, a.support, a.incidentOwner, a.evidence].every(ref) && a.allowedRegion === true &&
    finite(a.availabilityPercent) && a.availabilityPercent <= 100 && a.availabilityPercent >= contract.objectives.availabilityPercent
    ? "TERMS_CHECKED" : "INCOMPLETE";
}

type Measurement = { service: Service; synthetic: boolean; runtime: string; artifact: string; audit: string;
  observedAt: number; sustainedSeconds: number; requestsPerSecond: number; concurrency: number;
  failoverTested: boolean; burstFactor: number; rejected: number };
export function measured(sample: Measurement | undefined, id: Service, runtime: string, artifact: string, now: number) {
  const floor = services[id];
  return !!sample && sample.service === id && sample.artifact === artifact && sample.runtime === runtime &&
    sample.synthetic === false && ref(sample.audit) && sample.failoverTested === true && sample.rejected === 0 &&
    Number.isSafeInteger(sample.observedAt) && sample.observedAt <= now && now - sample.observedAt <= 86400000 &&
    finite(sample.sustainedSeconds) && sample.sustainedSeconds >= 60 &&
    finite(sample.requestsPerSecond) && sample.requestsPerSecond >= floor.requestsPerSecond &&
    finite(sample.concurrency) && sample.concurrency >= floor.concurrency &&
    finite(sample.burstFactor) && sample.burstFactor >= floor.scaleFactor;
}

type Health = { observedAt: number; synthetic: boolean; audit: string; monitor: string;
  signals: Record<typeof telemetry[number], number> };
export function incident(h: Health | undefined, now: number) {
  const s = h?.signals;
  if (!h || !s || h.synthetic !== false || !ref(h.monitor) || !ref(h.audit) ||
      !Number.isSafeInteger(h.observedAt) || h.observedAt > now || now - h.observedAt > 300000 ||
      !telemetry.every(k => finite(s[k]))) return "UNVERIFIED";
  if (s.securityEvents || s.database || s.recovery || s.availability < contract.objectives.availabilityPercent ||
      s.availability > 100) return "P1: security and operations owner — contain and verify restoration";
  if (s.errors || s.queue || s.authFailures || s.evidenceFailures || s.executionFailures || s.authorityFailures ||
      s.latency > contract.objectives.p95Ms || s.saturation >= contract.objectives.saturationPercent)
    return "P2: service owner — investigate, recover and recheck";
  return "HEALTH_CHECKED";
}

type IncidentRecord = { opened: number; restored: number; owner: string; reviewer: string; audit: string;
  contained: boolean; isolationRetested: boolean };
export function incidentStatus(h: Health | undefined, now: number, record?: IncidentRecord) {
  const status = incident(h, now);
  if (!record || status !== "HEALTH_CHECKED") return status;
  return record.contained === true && record.isolationRetested === true &&
    [record.owner, record.reviewer, record.audit].every(ref) && record.owner !== record.reviewer &&
    finite(record.opened) && finite(record.restored) && record.opened < record.restored && record.restored < h!.observedAt
    ? "HEALTH_CHECKED" : "OPEN: require independent recovery verification";
}

type Recovery = { backup: string; restore: string; integrity: boolean; restart: boolean; retention: boolean;
  restrictedDeletion: boolean; rpoSeconds: number; rtoSeconds: number };
export function recoverable(r?: Recovery) {
  return !!r && ref(r.backup) && ref(r.restore) && r.integrity === true && r.restart === true &&
    r.retention === true && r.restrictedDeletion === true && finite(r.rpoSeconds) && finite(r.rtoSeconds) &&
    r.rpoSeconds <= contract.objectives.rpoSeconds && r.rtoSeconds <= contract.objectives.rtoSeconds;
}

// A minimised private observation, never operator input, a URL or a secret value.
export type RuntimeEvidence = {
  schema: string; scope: string; origin: string; offering: string; version: string; digest: string;
  environment: Environment; application: string; runtime: string; artifact: string; deploymentVersion: string;
  configDigest: string; owner: string; observedAt: number; expiresAt: number; synthetic: boolean; revoked: boolean;
  measurements: Record<Service, Measurement>;
  incidents?: Partial<Record<Service, IncidentRecord>>;
  settings: Record<string, boolean>; checks: Record<string, boolean>; recovery: Record<string, Recovery>;
  secrets: Record<string, SecretMetadata>; providers: Record<Service, Agreement>; health: Record<Service, Health>;
};
type Packet = Registry[number];
export function matchesRuntime(e: RuntimeEvidence, p: Packet, environment: Environment, now: number) {
  return (environment === "production" || environment === "staging") && e.environment === environment &&
    e.schema === contract.schema && e.application === contract.application && e.scope === p.scope &&
    e.origin === p.origin && e.offering === p.offering && e.version === p.version && e.digest === p.digest &&
    [e.owner, e.runtime, e.deploymentVersion].every(ref) &&
    [e.artifact, e.configDigest].every(v => typeof v === "string" && /^[a-f0-9]{64}$/.test(v)) &&
    e.synthetic === false && e.revoked === false && current(e.expiresAt, now) &&
    Number.isSafeInteger(e.observedAt) && e.observedAt <= now && now - e.observedAt <= 300000;
}

export function readiness(p: Packet, now: number, environment: "production" | "staging", observation?: RuntimeEvidence) {
  const authority = (id: string) => p.authorizations.find(a => a.request === id && a.until > now);
  const source = p.sources?.find(s => s.boundary === "MII_EVIDENCE" && s.permissions?.includes("runtime:" + environment));
  const connected = source?.connected === true && source.mode === "live" && !!source.until && source.until > now;
  const independent = new Set(["infrastructure", "isolation", "agreements"].map(id => authority(id)?.issuer)).size === 3 &&
    !["infrastructure", "isolation", "agreements"].some(id => authority(id)?.issuer === source?.custodian);
  const decisions = contract.approvals.slice(0, 4).map(id => p.history.find(h => h.id === authority(id)?.decision)?.decision);
  const expected = decisions[0]?.digest;
  const allowed = connected && independent && !!expected && /^[a-f0-9]{64}$/.test(expected) && decisions.every(d => d && d.synthetic === false && d.action === "accept" &&
    d.source === source?.source && d.destination === "runtime:" + environment && d.subject === p.offering &&
    d.digest === expected && d.from <= now && d.until > now);
  const bound = source?.acquisitions.some(a => a.item === "runtime:" + environment &&
    a.result === "RECEIVED" && a.digest === expected);
  const e = allowed && bound && observation && matchesRuntime(observation, p, environment, now) ? observation : undefined;
  const providers = serviceIds.map(id => {
    const provider = e?.providers?.[id];
    const status = agreementState(provider, id, environment, now);
    const gaps = shortfalls(id, provider?.limits);
    // Preserve provider identity by a pointer into the signed projection. Never echo arbitrary upstream fields.
    const termsChecked = status === "TERMS_CHECKED";
    return { id, status, gaps, ...(termsChecked && {
      registryRef: expected + "#/providers/" + id, renewBy: provider!.renewBy, expiresAt: provider!.expiresAt,
      measured: measured(e?.measurements?.[id], id, e!.runtime, e!.artifact, now),
    }), pricing: ref(provider?.pricingRef) ? "REFERENCE_ONLY" : "UNKNOWN",
      verified: status === "TERMS_CHECKED" && !gaps.length,
      incident: incidentStatus(e?.health?.[id], now, e?.incidents?.[id]) };
  });
  const configuration = credentials.map(name => ({ name, status: credentialState(e?.secrets?.[name], environment, now) }));
  const missing = contract.variables.filter(k => e?.settings?.[k] !== true);
  const isolation = boundaries.filter(k => e?.checks?.[k] !== true);
  const recovery = storage.filter(k => !recoverable(e?.recovery?.[k]));
  const capacity = providers.every(s => s.verified && s.measured) && e?.checks?.authenticatedRuntimeConnection === true ? "PROVIDER_LIMITS_CHECKED" : "CAPACITY_NOT_VERIFIED";
  const hostedVerified = !!e && !isolation.length && !missing.length && !recovery.length &&
    configuration.every(c => c.status === "REFERENCE_CHECKED") && providers.every(s => s.incident === "HEALTH_CHECKED");
  const productionReady = environment === "production" && hostedVerified && capacity === "PROVIDER_LIMITS_CHECKED";
  return { environment, connected, allowed, expected: allowed ? expected : undefined, received: !!observation, validated: !!e,
    hostedConnection: e?.checks?.authenticatedRuntimeConnection === true, capacity, providers, configuration, missing, isolation, recovery, hostedVerified, productionReady,
    productionDecision: !!authority("production"), releaseDecision: !!authority("release"),
    next: !connected ? "Authorise a private runtime:" + environment + " source and verify its scope." :
      !allowed ? "Require independent infrastructure, isolation, agreement and accountable support decisions." :
      !e ? "Obtain a fresh digest-bound observation for the exact candidate and runtime." :
      (!hostedVerified || capacity === "CAPACITY_NOT_VERIFIED") ? "Resolve outstanding resource, security, monitoring or recovery checks." :
      "Readiness only. Deployment and commercial release require separate authority." };
}
export type Readiness = ReturnType<typeof readiness>;

export type DomainEdge = { environment: string; source: string; target: string; kind: string;
  state: string; impact: string; next: string; evidence: string };
export type RuntimeProof = {
  domains?: {
    manifest: typeof marketplaceDomains;
    hosted: Record<"staging" | "production", DomainEdge[]>;
    local: string[];
  };
  contract: typeof contract; environment: "isolated-test"; application: "MAX-MARKETPLACE"; runtime: "Miniflare";
  artifact: string; version: string; configuration: string; checks: Record<string, boolean>;
  benchmark: { kind: "synthetic"; requests: number; elapsedMs: number; p95Ms: number;
    concurrency: number; requestsPerSecond: number | null; errors: number };
  storage: string; capacity: "CAPACITY_NOT_VERIFIED";
};

const ownership = {
  customer: "MAX-MARKETPLACE", staff: "Portal-OS1", registration: "MAX Factory",
  database: "MARKETPLACE_DB", customerSession: "max_session", service: "marketplace.control.v1",
  authority: "Independent issuer, customer-only D1, separate access_audit and storage. No staff session or Portal DB.",
  secrets: ["CONTROL_KEY (oversight only)", "DOWNLOADS_SECRET", "OIDC_CLIENT_SECRET (identity only)", "STRIPE_SECRET_KEY (payments only)"],
  delivery: "Customer session + paid entitlement + current clearance + active release; refund or hold denies access.",
  release: "Separate origin, Factory and Founder authority; no release from runtime readiness.",
};
export const marketplaceDomains = {
  ownership,
  development: { worker: "market", storage: "disposable", api: "loopback /api", services: "synthetic samples only" },
  "isolated-test": { worker: "market", storage: "market-only", api: "private /api", services: "synthetic identity; private oversight" },
  staging: { worker: "marketplace-worker-staging2", storage: "dedicated staging required", api: "same-origin /api", services: "unverified" },
  production: { worker: "marketplace", storage: "dedicated production required", api: "same-origin /api", services: "blocked" },
} as const;

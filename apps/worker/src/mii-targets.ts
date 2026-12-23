import type { Env } from "./types.js";
import type { Space, SpaceResult, TargetKind } from "../../../icvs/mii.js";
import { resolveSpace } from "../../../icvs/mii.js";

type RegistryRow = { id: string; name: string; status: string; module: string | null };
type Registry = {
  kind: TargetKind; source: string; select: string; idColumn: string; ownerColumn?: string;
  intent: string; next: string;
};

// Closed queries: command strings never select a table or column. Project
// reads use the same actor rule as /api/projects; MII workflow reads are
// limited to the requesting actor's records.
const registries = {
  PROJECT: { kind: "project", source: "apps/worker/d1/migrations/0034_project_orchestration.sql",
    select: "SELECT id,name,status,module FROM orchestration_projects", idColumn: "id", ownerColumn: "actor",
    intent: "Complete the registered project through the existing orchestration and review workflow.",
    next: "Use the project lifecycle and its existing start, retry and review controls." },
  WORKFLOW: { kind: "workflow", source: "apps/worker/d1/migrations/0021_workflow_history.sql",
    select: "SELECT workflow_id AS id,name,status,module_name AS module FROM workflows", idColumn: "workflow_id", ownerColumn: "created_by",
    intent: "Complete the registered workflow under its own transition and evidence rules.",
    next: "Use the applicable workflow transition and verification controls." },
  ICV: { kind: "icv", source: "apps/worker/d1/migrations/0024_icv_registry_foundation.sql",
    select: "SELECT id,name,status,NULL AS module FROM icv_registry", idColumn: "id",
    intent: "Verify the registered ICV and its explicitly assigned execution capability.",
    next: "Resolve an active capability assignment and the governing project or workflow before executing the ICV." },
  CAPABILITY: { kind: "capability", source: "apps/worker/d1/migrations/0029_capability_registry.sql",
    select: `SELECT c.capability_name AS id,c.capability_name AS name,
      COALESCE(i.status,'unassigned') AS status,NULL AS module
      FROM capability_registry c LEFT JOIN icv_registry i ON i.id=c.default_icv_id`, idColumn: "c.capability_name",
    intent: "Verify the declared capability and its assigned ICV.",
    next: "Use the capability resolver and governed assignment before sending work to an executor." },
  DIVISION: { kind: "wing", source: "apps/worker/d1/migrations/0003_command_center.sql",
    select: "SELECT id,name,'registered' AS status,id AS module FROM divisions", idColumn: "id",
    intent: "Reconcile the registered division with its ecosystem module and approved operations.",
    next: "Confirm the division's operating specification and delegated authority." },
  PRODUCT: { kind: "product", source: "apps/worker/d1/migrations/0003_command_center.sql",
    select: "SELECT id,name,stage AS status,division_id AS module FROM products", idColumn: "id",
    intent: "Advance the existing product through the governed Factory lifecycle.",
    next: "Use Factory evidence and approval controls for the next transition. Registration does not authorise publication." },
} satisfies Record<string, Registry>;
type Prefix = keyof typeof registries;
const prefixes = Object.keys(registries) as Prefix[];
const safeId = /^[A-Za-z0-9_-]{1,120}$/;

export interface RuntimeTarget { space: Space; verification: SpaceResult["verification"] }

async function lookup(env: Env, prefix: Prefix, id: string, actor: string) {
  const registry: Registry = registries[prefix];
  const query = env.DB.prepare(`${registry.select} WHERE ${registry.idColumn}=?${registry.ownerColumn ? ` AND ${registry.ownerColumn}=?` : ""}`);
  return query.bind(id, ...(registry.ownerColumn ? [actor] : [])).first<RegistryRow>();
}

export async function listRuntimeTargets(env: Env, actor: string) {
  const results = await Promise.allSettled(prefixes.map(async prefix => {
    const registry: Registry = registries[prefix];
    const query = env.DB.prepare(`${registry.select}${registry.ownerColumn ? ` WHERE ${registry.ownerColumn}=?` : ""} ORDER BY ${registry.idColumn} LIMIT 13`);
    const { results } = await (registry.ownerColumn ? query.bind(actor) : query).all<RegistryRow>();
    return { prefix, truncated: results.length > 12,
      rows: results.slice(0, 12).filter(row => safeId.test(row.id)) };
  }));
  const pages = results.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
  return {
    targets: pages.flatMap(({ prefix, rows }) => rows.map(row => ({ id: `${prefix}:${row.id}`, kind: registries[prefix].kind, label: row.name }))),
    registrations: pages.flatMap(({ prefix, rows }) => rows.map(row => describeRegistration(prefix, row))),
    truncated: pages.filter(page => page.truncated).map(page => page.prefix),
    unavailable: prefixes.filter((_, index) => results[index]!.status === "rejected"),
  };
}

/** A live registry record is evidence of registration, not a command grant. */
export async function runtimeTarget(env: Env, command: string, actor: string): Promise<RuntimeTarget | null> {
  const separator = command.indexOf(":");
  const prefix = command.slice(0, separator).toUpperCase() as Prefix;
  const id = command.slice(separator + 1);
  if (separator < 1 || !prefixes.includes(prefix) || !safeId.test(id)) return null;
  const record = await lookup(env, prefix, id, actor);
  return record && describeRegistration(prefix, record);
}

function describeRegistration(prefix: Prefix, record: RegistryRow): RuntimeTarget {
  const registry = registries[prefix];
  const module = record.module && resolveSpace(record.module);
  const dependencies = record.module ? [module ? module.id : record.module.toUpperCase()] : [];
  const completed = (prefix === "PROJECT" || prefix === "WORKFLOW") && record.status === "completed";
  return {
    space: {
      id: `${prefix}:${record.id}`, label: record.name, kind: registry.kind, aliases: [], dependencies,
      baseline: { summary: `Bound registry records ${record.status}. No hosted status or independent approval inferred.`, sources: [registry.source] },
      future: { summary: registry.intent, source: registry.source,
        acceptance: ["Check the current registry lifecycle and applicable approval evidence."] },
      delta: completed ? [{ requirement: "Review the recorded result evidence independently before claiming operational readiness.", dependency: "evidence" }]
        : [{ requirement: registry.next, dependency: "approval" }],
    },
    verification: { outcome: "passed", evidence: `Read the registered ${registry.kind} lifecycle in the current Portal database: ${record.status}.` },
  };
}

export async function readDeclaredIcv(env: Env, id: string, actor: string): Promise<SpaceResult["verification"]> {
  const current = await lookup(env, "ICV", id.toLowerCase(), actor);
  return current ? {
    outcome: "passed", evidence: `ICV registration is ${current.status}. Execution still requires a governed capability assignment.`,
  } : {
    outcome: "blocked", boundary: "registration", evidence: "ICV is declared in source but has no matching administrative registration in the bound database.",
  };
}

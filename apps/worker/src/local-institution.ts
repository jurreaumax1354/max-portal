/**
 * Single-process, local-only composition. No route, credential issuer or remote executor.
 * The trusted host owns one instance per binding and supplies current decisions, never
 * caller claims. All data values are opaque references, never customer payloads.
 */
import {
  eligible,
  localId,
  nextPhase,
  sameScope,
  type Control,
  type Phase,
  type Qualification,
  type Scope,
} from "../../../icvs/institution-policy.js";
import { State } from "../../../max-core/state/index.js";
import { MemoryStorage } from "../../../max-core/storage/index.js";
import {
  MAX_ECOSYSTEM_CONTRACT,
  negotiateEcosystemVersion,
  type EcosystemVersionSupport,
} from "../../../max-core/contracts/ecosystem.js";
import { hasWorkflowPermission } from "../../../services/workflow-history/permissions.js";
import type { StaffIdentity } from "./access.js";
import {
  CapabilityResolutionError,
  resolveCapability,
  type CapabilityRegistry,
} from "./icvs/capability-resolver.js";

type Plan = Scope & { maxJobs: number };
type Command =
  | { action: Control | "status" }
  | { action: "assign"; job: string; capability: string; input: string }
  | { action: "read"; job: string }
  | { action: "complete"; job: string; output: string };
type Action = Command["action"];
type Grant = Scope & {
  principal: { kind: "staff"; identity: StaffIdentity } | { kind: "service"; id: string };
  // The institution authorizes this exact operation on this state revision.
  command: Command;
  revision: number;
  mandate: string;
  expiresAt: number;
  revoked: boolean;
};
type Failure = "denied" | "invalid" | "conflict" | "capacity" | "unavailable" | "ineligible" | "incompatible";
type Audit = Scope & {
  at: number;
  actor: string | null;
  mandate: string | null;
  action: Action | "invalid";
  revision: number;
  job: string | null;
  outcome: Failure | "allowed";
};

export interface LocalHost {
  // Trusted, synchronous lookups. The handle is opaque to this adapter.
  current(handle: object): Grant | null;
  registry: CapabilityRegistry;
  // Must return null if the scoped registration or supervisor is no longer active.
  qualification(worker: string): Qualification | null;
  // Schema-validated, currently offered versions for the pinned local service.
  offers(scope: Readonly<Scope>): EcosystemVersionSupport;
  record(event: Audit): true;
}

type Job = {
  job: string;
  input: string;
  capability: string;
  worker: string;
  supervisor: string;
  qualification: string;
  output: string | null;
};
type Snapshot = { phase: Phase; revision: number; jobs: Job[] };
type Result =
  | { ok: false; error: Failure }
  | {
      ok: true;
      phase: Phase;
      revision: number;
      count: number;
      record?: Readonly<Job>;
    };

function actorOf(grant: Grant) {
  return grant.principal.kind === "staff" ? grant.principal.identity.id : grant.principal.id;
}

function matches(a: Command, b: Command) {
  if (a.action !== b.action) return false;
  switch (a.action) {
    case "assign":
      return b.action === "assign" && a.job === b.job && a.capability === b.capability && a.input === b.input;
    case "read":
      return b.action === "read" && a.job === b.job;
    case "complete":
      return b.action === "complete" && a.job === b.job && a.output === b.output;
    default:
      return true;
  }
}

function allowed(scope: Scope, grant: Grant, cmd: Command, revision: number, now: number) {
  if (
    !sameScope(scope, grant) ||
    grant.revision !== revision ||
    !matches(grant.command, cmd) ||
    !localId(grant.mandate) ||
    !localId(actorOf(grant)) ||
    grant.revoked !== false ||
    !Number.isSafeInteger(grant.expiresAt) ||
    grant.expiresAt <= now
  )
    return false;
  const actor = grant.principal;
  if (cmd.action === "complete") return actor.kind === "service" && actor.id === scope.service;
  return actor.kind === "staff" && hasWorkflowPermission(actor.identity, "workflow.manage");
}

function valid(cmd: Command) {
  switch (cmd.action) {
    case "assign":
      return localId(cmd.job) && localId(cmd.capability) && localId(cmd.input);
    case "complete":
      return localId(cmd.job) && localId(cmd.output);
    case "read":
      return localId(cmd.job);
    case "qualify":
    case "suspend":
    case "restore":
    case "retire":
    case "status":
      return true;
    default:
      return false;
  }
}

export function localInstitution(plan: Plan, host: LocalHost) {
  const { institution, instance, environment, service, maxJobs } = plan;
  if (
    ![institution, instance, environment, service].every(localId) ||
    !Number.isSafeInteger(maxJobs) ||
    maxJobs < 1 ||
    maxJobs > 256
  )
    throw new TypeError("Invalid local institution plan");
  const scope = { institution, instance, environment, service };
  const state = new State<Snapshot>({ phase: "quarantined", revision: 0, jobs: [] });
  // Private, process-lifetime custody only. Never import grants or restart work on restore.
  const storage = new MemoryStorage();

  let recording = false;
  return async function apply(handle: object, expected: number, request: Command): Promise<Result> {
    if (recording) return { ok: false, error: "unavailable" };
    const cmd = { ...request };
    const action = valid(cmd) ? cmd.action : "invalid";
    const initial = state.get();
    let actor: string | null = null;
    let mandate: string | null = null;
    function record(outcome: Audit["outcome"], revision: number) {
      recording = true;
      try {
        if (
          host.record({
            ...scope,
            actor,
            mandate,
            action,
            outcome,
            revision,
            job: mandate && "job" in cmd ? cmd.job : null,
            at: Date.now(),
          }) !== true
        )
          throw new Error("Audit not acknowledged");
      } finally {
        recording = false;
      }
    }
    function reject(error: Failure): Result {
      record(error, state.get().revision);
      return { ok: false, error };
    }
    try {
      const grant = host.current(handle);
      if (grant && localId(actorOf(grant))) actor = actorOf(grant);
      if (action === "invalid") return reject("invalid");
      if (!grant || !allowed(scope, grant, cmd, initial.revision, Date.now())) return reject("denied");
      mandate = grant.mandate;
      if (expected !== initial.revision && cmd.action !== "status") return reject("conflict");

      let phase = initial.phase;
      let jobs = initial.jobs.map((job) => ({ ...job }));
      let result: Readonly<Job> | undefined;
      if (cmd.action === "read" || cmd.action === "assign" || cmd.action === "complete") {
        if (phase !== "qualified") return reject("conflict");
        const existing = jobs.find((j) => j.job === cmd.job);
        if (cmd.action === "read") {
          if (!existing) return reject("denied");
          result = existing;
        } else {
          if (cmd.action === "assign" && existing) return reject("conflict");
          if (cmd.action === "assign" && jobs.length >= maxJobs) return reject("capacity");
          if (cmd.action === "complete" && (!existing || existing.output !== null)) return reject("conflict");
          const capability = cmd.action === "assign" ? cmd.capability : existing!.capability;
          const { icvId } = await resolveCapability(host.registry, capability);
          if (state.get() !== initial) return reject("conflict");
          const proof = host.qualification(icvId);
          if (!proof || !eligible(scope, proof, icvId, capability, Date.now())) return reject("ineligible");
          if (cmd.action === "assign") {
            jobs.push({
              job: cmd.job,
              input: cmd.input,
              capability,
              worker: icvId,
              supervisor: proof.supervisor,
              qualification: proof.revision,
              output: null,
            });
          } else {
            if (
              existing!.worker !== icvId ||
              existing!.qualification !== proof.revision ||
              existing!.supervisor !== proof.supervisor
            )
              return reject("ineligible");
            existing!.output = cmd.output;
          }
        }
      } else if (cmd.action !== "status") {
        const next = nextPhase(phase, cmd.action);
        if (!next) return reject("conflict");
        if (cmd.action === "suspend") {
          // Cancel unfinished assignments. Only completed references survive.
          await storage.set(
            "checkpoint",
            jobs.filter((j) => j.output !== null),
          );
          jobs = [];
        }
        if (cmd.action === "restore") {
          const saved = await storage.get("checkpoint");
          if (!Array.isArray(saved)) return reject("unavailable");
          jobs = saved as Job[];
        }
        phase = next;
      }
      if (phase === "qualified" && cmd.action !== "status") {
        const version = negotiateEcosystemVersion(
          {
            contractId: MAX_ECOSYSTEM_CONTRACT.id,
            versions: [{ version: MAX_ECOSYSTEM_CONTRACT.version }],
          },
          host.offers({ ...scope }),
        );
        if (
          version.status !== "compatible" ||
          (version.selected.deprecation?.sunset ?? Infinity) <= Date.now()
        )
          return reject("incompatible");
      }
      const current = host.current(handle);
      if (
        !current ||
        !allowed(scope, current, cmd, initial.revision, Date.now()) ||
        actorOf(current) !== actor ||
        current.mandate !== mandate
      )
        return reject("denied");
      if (state.get() !== initial) return reject("conflict");
      const write = cmd.action !== "read" && cmd.action !== "status";
      const revision = initial.revision + Number(write);
      record("allowed", revision);
      if (write) state.set({ phase, revision, jobs });
      return { ok: true, revision, phase, count: jobs.length, ...(result && { record: result }) };
    } catch (error) {
      try {
        return reject(error instanceof CapabilityResolutionError ? "ineligible" : "unavailable");
      } catch {
        return { ok: false, error: "unavailable" };
      }
    }
  };
}

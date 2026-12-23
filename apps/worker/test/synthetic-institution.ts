import { localInstitution, type LocalHost } from "../src/local-institution.js";
import { MAX_ECOSYSTEM_CONTRACT as core } from "../../../max-core/contracts/ecosystem.js";

type Grant = NonNullable<ReturnType<LocalHost["current"]>>;
type Command = Grant["command"];
const scope = {
  institution: "music-fixture",
  instance: "shell-1",
  environment: "offline",
  service: "local-job",
};
const staff: Grant["principal"] = { kind: "staff", identity: { id: "operator-1", role: "Governor" } };
const service: Grant["principal"] = { kind: "service", id: scope.service };
const assign = { action: "assign", job: "work-1", input: "asset-1", capability: "research" } as const;
const complete = { action: "complete", job: assign.job, output: "result-1" } as const;
const read = { action: "read", job: assign.job } as const;
const qualify = { action: "qualify" } as const;

// Synthetic trust boundary only. Handles are object references, not credentials.
function fixture() {
  const decisions = new WeakMap<object, Grant>();
  const events: Parameters<LocalHost["record"]>[0][] = [];
  const proof = {
    ...scope,
    worker: "research-icv",
    capability: "research",
    supervisor: "supervisor",
    revision: "q1",
    revoked: false,
    expiresAt: Date.now() + 60000,
  };
  const host: LocalHost = {
    current: (handle) => decisions.get(handle) ?? null,
    registry: { get: async (id) => ({ id, role: "research", status: "active" }) },
    qualification: () => proof,
    offers: () => ({ contractId: core.id, versions: [{ version: core.version }] }),
    record(event) {
      events.push(event);
      return true;
    },
  };
  const apply = localInstitution({ ...scope, maxJobs: 1 }, host);
  function approve(revision: number, command: Command, changes: Partial<Grant> = {}) {
    const handle = {};
    decisions.set(handle, {
      ...scope,
      revision,
      command,
      principal: staff,
      mandate: "m1",
      revoked: false,
      expiresAt: Date.now() + 60000,
      ...changes,
    });
    return handle;
  }
  const run = (revision: number, cmd: Command, changes?: Partial<Grant>) =>
    apply(approve(revision, cmd, changes), revision, cmd);
  return { host, proof, apply, approve, run, events, decisions };
}

export { fixture, scope, service, assign, complete, read, qualify, type Grant };

/** Local institutional lifecycle policy. This is not the product factory lifecycle. */
export type Phase = "quarantined" | "qualified" | "suspended" | "retired";
export type Control = "qualify" | "suspend" | "restore" | "retire";

const transitions: Record<Phase, Partial<Record<Control, Phase>>> = {
  quarantined: { qualify: "qualified", suspend: "suspended" },
  qualified: { suspend: "suspended" },
  suspended: { restore: "quarantined", retire: "retired" },
  retired: {},
};

export function nextPhase(phase: Phase, action: Control): Phase | undefined {
  return Object.hasOwn(transitions[phase], action) ? transitions[phase][action] : undefined;
}

export type Scope = { institution: string; instance: string; environment: string; service: string };

export function localId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/.test(value);
}

export function sameScope(a: Scope, b: Scope): boolean {
  return (
    a.institution === b.institution &&
    a.instance === b.instance &&
    a.environment === b.environment &&
    a.service === b.service
  );
}

/** Current, institution-attested evidence, independent of registry activation. */
export type Qualification = Scope & {
  worker: string;
  supervisor: string;
  capability: string;
  revision: string;
  expiresAt: number;
  revoked: boolean;
};

export function eligible(
  scope: Scope,
  evidence: Qualification,
  worker: string,
  capability: string,
  now: number,
): boolean {
  return (
    sameScope(scope, evidence) &&
    evidence.worker === worker &&
    evidence.capability === capability &&
    localId(evidence.supervisor) &&
    evidence.supervisor !== worker &&
    localId(evidence.revision) &&
    evidence.revoked === false &&
    Number.isSafeInteger(evidence.expiresAt) &&
    evidence.expiresAt > now
  );
}

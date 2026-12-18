import { departments, roles } from "./roster";

export type RoutineAction = (typeof roles)[number];
export type ReservedAction =
  | "launch" | "commit-terms" | "publish" | "spend" | "activate-provider"
  | "move-funds" | "contact-externally" | "issue-grant";

export type CommercialPrincipal = {
  // A trusted adapter supplies this data after authenticating the identity.
  id: string;
  unit: string;
  qualification: { ref: string; expiresAt: number } | null;
};
export type CommercialGrant = {
  id: string;
  principalId: string;
  scope: string;
  action: RoutineAction;
  validFrom: number;
  expiresAt: number;
  revoked: boolean;
};
export type CommercialRequest = {
  action: RoutineAction | ReservedAction;
  scope: string;
};

const reserved: ReadonlySet<string> = new Set([
  "launch", "commit-terms", "publish", "spend", "activate-provider", "move-funds",
  "contact-externally", "issue-grant",
]);
const validRef = (id: unknown) =>
  typeof id === "string" && /^[A-Za-z0-9][A-Za-z0-9:._-]{0,159}$/.test(id);
const validTime = (time: number) => Number.isSafeInteger(time) && time > 0;

// Pure check only. Does not issue grants, perform actions, or authenticate identities.
// Production would require a trusted registry and revalidation at execution time.
export function checkCommercialDelegation(
  principal: CommercialPrincipal | null,
  grant: CommercialGrant | null,
  request: CommercialRequest,
  now: number,
) {
  if (reserved.has(request.action)) return "founder-required";
  if (!principal || !validRef(principal.id) || !validRef(request.scope) || !validTime(now))
    return "denied";
  const roleIndex = departments.findIndex(dept => dept.slice(0, 3) === principal.unit);
  if (roleIndex === -1 || roles[roleIndex] !== request.action)
    return "denied";
  const q = principal.qualification;
  if (!q || !validRef(q.ref) || !validTime(q.expiresAt) || now >= q.expiresAt)
    return "qualification-required";
  if (!grant || grant.revoked !== false || !validRef(grant.id) ||
      grant.principalId !== principal.id || grant.scope !== request.scope ||
      grant.action !== request.action || !validTime(grant.validFrom) ||
      !validTime(grant.expiresAt) || now < grant.validFrom || now >= grant.expiresAt)
    return "grant-required";
  return "within-routine-scope";
}

// Local qualification only. Authorization and evidence replay stay in the Worker.
export const checkpointVersion = "max.beemax.checkpoint.v1";
export type Lookup = { command: string } | { page: string };

const fields = [
  "account", "project", "node", "conversation", "page", "checkpoint", "source", "output", "active",
] as const;
type Checkpoint = Record<typeof fields[number], string> & {
  href: string;
  state: "verified";
  version?: typeof checkpointVersion;
};
export type Destination = Checkpoint | { href: "/" };

export function readDestination(body: Lookup, value: unknown): Destination {
  if (!value || typeof value !== "object") throw new Error("Missing destination");
  const result = value as Record<string, unknown>;
  const command = "command" in body ? body.command.trim().toUpperCase() : undefined;
  if (command === "OPEN PORTAL" && result.href === "/" && Object.keys(result).length === 1) {
    return { href: "/" };
  }
  // WP005–009 had the same fields without the version discriminator.
  if (("page" in body ? body.page !== result.page : command !== "OPEN LAST") ||
      ("version" in result && result.version !== checkpointVersion) ||
      result.state !== "verified" ||
      !fields.every(key => typeof result[key] === "string" && result[key].trim()) ||
      typeof result.page !== "string" || !/^[a-z0-9-]{1,128}$/i.test(result.page) ||
      result.href !== "/portal/bemax?checkpoint=" + encodeURIComponent(result.page)) {
    throw new Error("Invalid checkpoint");
  }
  return value as Checkpoint;
}

import { closeSync, openSync, readSync } from "node:fs";
import { activationInventory, economicScenario } from "../portal-os/revenue-activation";
import { revenueRehearsal } from "../icvs/mmos/revenue-rehearsal";

try {
  const args = process.argv.slice(2);
  const exceptions = args[0] === "--exceptions";
  if (exceptions) args.shift();
  const activation = args[0] === "--activation";
  if (activation) args.shift();
  const [path, timestamp, demandId, capabilityId, channelId, consentFlag, settlement, ...extra] = args;
  if (activation && (exceptions || args.length !== 2)) throw new Error("Usage: bash scripts/rehearse-revenue.sh --activation PACKET.json EPOCH_MS");
  if (settlement !== undefined && settlement !== "matched" && settlement !== "in-transit" && settlement !== "mismatch")
    throw new Error("Expected matched, in-transit or mismatch");
  if (!path || !timestamp || !/^\d+$/.test(timestamp) || extra.length ||
      (demandId !== undefined && (!demandId || !capabilityId || !channelId ||
        (consentFlag !== "--consent" && consentFlag !== "--suppress")))) {
    throw new Error("Usage: bash scripts/rehearse-revenue.sh [--exceptions] MATRIX.json EPOCH_MS [DEMAND CAPABILITY CHANNEL --consent|--suppress [matched|in-transit|mismatch]]");
  }
  const maxBytes = 512 * 1024;
  const bytes = Buffer.alloc(maxBytes + 1);
  const fd = openSync(path, "r");
  let size = 0;
  try {
    while (size < bytes.length) {
      const read = readSync(fd, bytes, size, bytes.length - size, null);
      if (!read) break;
      size += read;
    }
  } finally {
    closeSync(fd);
  }
  if (size > maxBytes) throw new Error("Matrix exceeds 512 KiB");
  const input: unknown = JSON.parse(bytes.toString("utf8", 0, size));
  if (activation) {
    const scenario = (input as { scenario?: unknown } | null)?.scenario;
    process.stdout.write(JSON.stringify({ ...activationInventory(input, Number(timestamp)),
      economicScenario: scenario == null ? null : economicScenario(scenario) }, null, 2) + "\n");
  } else {
    const selection: Parameters<typeof revenueRehearsal>[2] = demandId === undefined ? undefined :
      { demandId, capabilityId, channelId, settlement, consent: consentFlag === "--consent" };
    process.stdout.write(JSON.stringify(revenueRehearsal(input, Number(timestamp), selection, exceptions), null, 2) + "\n");
  }
} catch (err) {
  process.stderr.write((err instanceof SyntaxError ? "Invalid matrix JSON"
    : err instanceof Error ? err.message : "Rehearsal failed") + "\n");
  process.exitCode = 1;
}

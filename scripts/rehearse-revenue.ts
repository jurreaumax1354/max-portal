import { closeSync, openSync, readSync } from "node:fs";
import { activationInventory, economicScenario } from "../portal-os/revenue-activation";
import { revenueRehearsal } from "../icvs/mmos/revenue-rehearsal";

const reviewSummary = process.argv[2] === "--review-summary";

try {
  const args = process.argv.slice(2);
  const activation = reviewSummary || args[0] === "--activation";
  if (activation) args.shift();
  const [path, timestamp, demandId, capabilityId, channelId, consentFlag, settlement, ...extra] = args;
  if (reviewSummary && (args.length !== 2 || !args[0] || !/^\d+$/.test(args[1] ?? "")))
    throw new Error("Invalid review summary arguments");
  if (activation && args.length !== 2) throw new Error("Usage: bash scripts/rehearse-revenue.sh --activation PACKET.json EPOCH_MS");
  if (settlement !== undefined && settlement !== "matched" && settlement !== "in-transit" && settlement !== "mismatch")
    throw new Error("Expected matched, in-transit or mismatch");
  if (!path || !timestamp || !/^\d+$/.test(timestamp) || extra.length ||
      (demandId !== undefined && (!demandId || !capabilityId || !channelId ||
        (consentFlag !== "--consent" && consentFlag !== "--suppress")))) {
    throw new Error("Usage: bash scripts/rehearse-revenue.sh MATRIX.json EPOCH_MS [DEMAND CAPABILITY CHANNEL --consent|--suppress [matched|in-transit|mismatch]]");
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
  if (reviewSummary) {
    // Do not include identifiers, reference strings, pricing, or scenario data.
    const report = activationInventory(input, Number(timestamp));
    const screenPassed = report.mode === "evidence-intake" ? report.offerings.filter(row =>
      row.route === "marketplace" && row.evidenceReady &&
      row.qualification.matchesRelease && row.qualification.matchesListing &&
      row.qualification.requirements.every(gate => gate.disposition === "VERIFIED")
    ).length : 0;
    process.stdout.write([
      "MAX-REVENUE-WP003 | Local Marketplace evidence screen",
      `Rows assessed: ${report.offerings.length}`,
      `Rows meeting automated packet checks: ${screenPassed}`,
      `Rows held: ${report.offerings.length - screenPassed}`,
      "Source records and transaction evidence require independent verification.",
      "Founder approval required; no release authorization is granted.",
    ].join("\n") + "\n");
  } else if (activation) {
    const scenario = (input as { scenario?: unknown } | null)?.scenario;
    process.stdout.write(JSON.stringify({ ...activationInventory(input, Number(timestamp)),
      economicScenario: scenario == null ? null : economicScenario(scenario) }, null, 2) + "\n");
  } else {
    const selection: Parameters<typeof revenueRehearsal>[2] = demandId === undefined ? undefined :
      { demandId, capabilityId, channelId, settlement, consent: consentFlag === "--consent" };
    process.stdout.write(JSON.stringify(revenueRehearsal(input, Number(timestamp), selection), null, 2) + "\n");
  }
} catch (err) {
  if (reviewSummary) {
    process.stderr.write("Local review summary unavailable. Check the packet and usage: bash scripts/rehearse-revenue.sh --review-summary PACKET.json EPOCH_MS\n");
    process.exitCode = 1;
  } else {
    process.stderr.write((err instanceof SyntaxError ? "Invalid matrix JSON"
      : err instanceof Error ? err.message : "Rehearsal failed") + "\n");
    process.exitCode = 1;
  }
}

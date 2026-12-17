import type { Env } from "./types";
import { sha256 } from "./access";
import {
  evidenceGovernor,
  journalView,
  pairedCheckpoint,
} from "./financial-evidence";
import { storeAssurance } from "./financial-assurance-records";

type Backup = { id: string; digest: string; capturedAt: number };
type RecoveryManifest = {
  version: 1;
  issuedAt: number;
  journal: Backup;
  adapter: Backup;
  checkpoint: { seq: number; digest: string };
  pairedFingerprint: string;
};
const identity = (manifest: RecoveryManifest) =>
  sha256(JSON.stringify(manifest));
const validDigest = (value: string) => /^[a-f0-9]{64}$/.test(value);
function check(manifest: RecoveryManifest) {
  const { journal, adapter, issuedAt } = manifest;
  if (
    manifest.version !== 1 ||
    !Number.isSafeInteger(issuedAt) ||
    issuedAt < 1 ||
    !journal.id ||
    !adapter.id ||
    journal.id === adapter.id ||
    journal.digest === adapter.digest ||
    ![journal, adapter].every(
      (copy) =>
        validDigest(copy.digest) &&
        Number.isSafeInteger(copy.capturedAt) &&
        copy.capturedAt > 0 &&
        copy.capturedAt <= issuedAt,
    )
  )
    throw Error("Invalid backup manifest");
}
const describe = async (db: D1Database, adapter: D1Database) => ({
  checkpoint: (await journalView(db)).checkpoint,
  pairedFingerprint: await pairedCheckpoint(db, adapter),
});
// Operator freezes both sources, takes and hashes both backups, and keeps
// this manifest ID outside the backups before attempting a restore.
export async function sealRecovery(
  db: D1Database,
  adapter: D1Database,
  journal: Backup,
  payment: Backup,
  issuedAt: number,
) {
  const manifest: RecoveryManifest = {
    version: 1,
    issuedAt,
    journal: { ...journal },
    adapter: { ...payment },
    ...(await describe(db, adapter)),
  };
  check(manifest);
  return { manifest, id: await identity(manifest) };
}
// Offline caller computes digests from the actual backup bytes before opening
// read-only connections. Audit target is separate from the restored images.
export async function restoreAssurance(
  env: Env,
  request: Request,
  db: D1Database,
  adapter: D1Database,
  manifest: RecoveryManifest,
  anchor: string,
  actual: { journal: string; adapter: string },
) {
  const user = await evidenceGovernor(env, request);
  if (!user) throw Error("Staff session required");
  const attempt = crypto.randomUUID();
  const base = {
    kind: "recovery",
    checkpointId: anchor,
    at: Date.now(),
    attempt,
  };
  await storeAssurance(env.DB, attempt + ":started", user.id, {
    ...base,
    outcome: "started",
  });
  let reason = "Manifest or backup identity mismatch";
  let verified = false;
  try {
    check(manifest);
    if (
      !validDigest(anchor) ||
      (await identity(manifest)) !== anchor ||
      actual.journal !== manifest.journal.digest ||
      actual.adapter !== manifest.adapter.digest
    )
      throw Error(reason);
    reason = "Restored journal and adapter do not match checkpoint";
    const result = await describe(db, adapter);
    verified =
      JSON.stringify(result.checkpoint) ===
        JSON.stringify(manifest.checkpoint) &&
      result.pairedFingerprint === manifest.pairedFingerprint;
  } catch {
    verified = false;
  }
  const result = {
    ...base,
    outcome: verified ? "verified" : "rejected",
    reason: verified ? null : reason,
    revision: verified ? manifest.checkpoint.seq : null,
  };
  await storeAssurance(
    env.DB,
    attempt + ":result",
    user.id,
    result,
    verified ? 200 : 409,
  );
  return result;
}

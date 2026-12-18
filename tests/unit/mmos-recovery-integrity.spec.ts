import { expect, it } from "vitest";
import { sha256 } from "../../apps/worker/src/access";
import { verifyRecovery, financialEvidence, evidencePath } from "../../apps/worker/src/financial-evidence";
import type { Env } from "../../apps/worker/src/types";
import type { Fact } from "../../icvs/mmos/evidence";

const capture: Fact = {
  id: "capture", orderId: "first", source: "receipt", correlation: "lab",
  currency: "CAD", basis: "synthetic", verification: "local", kind: "capture", minor: 100,
};

async function restore(facts: Fact[]) {
  let digest = "0".repeat(64);
  const rows = [];
  for (const event of facts) {
    const previous = digest;
    const payload = JSON.stringify({ event, actor: "reviewer", authority: "Governor", recordedAt: 100 });
    const seq = rows.length + 1;
    digest = await sha256(JSON.stringify([seq, previous, payload]));
    rows.push({ seq, previous, digest, payload });
  }
  const db = { prepare: () => ({ all: () => ({ results: rows }) }) } as unknown as D1Database;
  return { db, anchor: { seq: rows.length, digest } };
}

it("reconstructs a unique restored ledger and requires the independent anchor", async () => {
  const { db, anchor } = await restore([capture, { ...capture, orderId: "other", id: "other-cap", source: "other-receipt" }]);
  await expect(verifyRecovery(db, anchor)).resolves.toEqual(anchor);
  await expect(verifyRecovery(db, { ...anchor, seq: 1 })).rejects.toThrow();
});

it.each([
  { ...capture, orderId: "other", source: "other-receipt" },
  { ...capture, orderId: "other", id: "other-cap" },
])("rejects a chain-valid restored duplicate even across order boundaries", async (duplicate) => {
  const { db, anchor } = await restore([capture, duplicate]);
  await expect(verifyRecovery(db, anchor)).rejects.toThrow("Invalid financial evidence");
});

it("disables the register outside the development evidence lab before touching storage", async () => {
  const result = await financialEvidence(new Request("https://portal.test" + evidencePath), {
    ENV: "production", ENVIRONMENT: "local-evidence",
  } as Env);
  expect(result.status).toBe(404);
  expect(result.headers.get("Cache-Control")).toBe("private, no-store");
});

it("audits denials for customer, non-Governor, revoked session and Governor mutation", async () => {
  const { signStaffJwt } = await import("../../apps/worker/src/staff-jwt");
  const sessions = new Map<string, { user_id: string; role: string; expires_at: number; revoked_at: number | null }>();
  const audit: unknown[][] = [];
  const env = {
    ENV: "development", ENVIRONMENT: "local-evidence", STAFF_JWT_SECRET: crypto.randomUUID(),
    GOVERNOR_API_TOKEN: "fixture-governor",
    STAFF_CREDENTIALS: JSON.stringify([{ id: "reader", role: "Read Only", tokenSha256: await sha256("fixture-reader") }]),
    DB: {
      prepare(sql: string) {
        if (sql.includes("FROM staff_sessions"))
          return { bind: (id: string) => ({ first: () => sessions.get(id) }) };
        expect(sql).toMatch(/^INSERT INTO access_audit/);
        return { bind: (...values: unknown[]) => ({ run: () => audit.push(values) }) };
      },
    },
  } as unknown as Env;
  async function issue(userId: string, role: "Governor" | "Read Only", revoked: boolean) {
    const sessionId = crypto.randomUUID();
    sessions.set(sessionId, { user_id: userId, role, expires_at: Date.now() + 60_000, revoked_at: revoked ? Date.now() : null });
    return signStaffJwt(env, { userId, role, sessionId, tokenId: crypto.randomUUID() });
  }
  for (const [method, token, status, actor] of [
    ["GET", "fixture-customer", 403, "anonymous"],
    ["GET", await issue("reader", "Read Only", false), 403, "anonymous"],
    ["GET", await issue("governor", "Governor", true), 403, "anonymous"],
    ["POST", await issue("governor", "Governor", false), 405, "governor"],
  ] as const) {
    const response = await financialEvidence(new Request("https://portal.test" + evidencePath, {
      method, headers: { Authorization: "Bearer " + token },
    }), env);
    expect(response.status).toBe(status);
    expect(audit.at(-1)?.slice(1)).toEqual([actor, method, evidencePath, status]);
  }
  expect(audit).toHaveLength(4);
});

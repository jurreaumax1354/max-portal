import { describe, expect, it } from "vitest";
import { signStaffJwt, verifyStaffJwt } from "../src/staff-jwt";
import type { Env } from "../src/types";

describe("staging Governor session boundary without migrations", () => {
  it.each([
    ["active", 60_000, null, null],
    ["expired", -1, null, "AUTH_003"],
    ["revoked", 60_000, 0, "AUTH_004"],
  ] as const)("checks a %s stored session even when the JWT is current", async (_, expiry, revoked, error) => {
    const now = Date.now();
    const claims = {
      userId: "synthetic-governor",
      role: "Governor" as const,
      sessionId: crypto.randomUUID(),
      tokenId: crypto.randomUUID(),
    };
    const env = {
      ENV: "production",
      ENVIRONMENT: "staging",
      STAFF_JWT_SECRET: "isolated-synthetic-test-signing-secret",
      DB: {
        prepare: () => ({
          bind: (id: string) => ({
            first: async () => id === claims.sessionId ? {
              user_id: claims.userId,
              role: claims.role,
              expires_at: now + expiry,
              revoked_at: revoked === null ? null : now,
            } : null,
          }),
        }),
      },
    } as unknown as Env;
    const token = await signStaffJwt(env, claims, now);
    expect(await verifyStaffJwt(token, env)).toEqual(error ? { error } : { claims });
  });
});

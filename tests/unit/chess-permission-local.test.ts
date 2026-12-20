import { describe, expect, it, vi } from "vitest";
import { protectPortal, sha256 } from "../../apps/worker/src/access";
import { chessReviews } from "../../apps/worker/src/chess-reviews";
import type { Env } from "../../apps/worker/src/types";

const customerToken = "a".repeat(64);
const staffToken = "synthetic-wp004-staff";
const review = "https://marketplace.test/api/chess/review";

function environment(prepare = vi.fn()) {
  return { ENVIRONMENT: "local-evidence", GOVERNOR_API_TOKEN: staffToken, DB: { prepare } } as unknown as Env;
}

describe("MAX-CHESS authorization boundaries without a database", () => {
  it("denies customer review reads and writes to anonymous users and a valid staff credential", async () => {
    const prepare = vi.fn();
    const env = environment(prepare);
    const staff = { Authorization: `Bearer ${staffToken}` };
    const staffRequest = new Request("https://portal.test/api/session", { headers: staff });
    expect(await protectPortal(staffRequest, env)).toMatchObject({ role: "Governor" });
    for (const headers of [undefined, staff]) {
      const read = new Request(review, { headers });
      const write = new Request(`${review}/save`, { method: "POST", headers, body: "{}" });
      expect((await chessReviews(read, env))?.status).toBe(401);
      expect((await chessReviews(write, env))?.status).toBe(401);
    }
    expect(prepare).not.toHaveBeenCalled();
  });

  it("does not reach review data when the session reader returns an expired-session miss", async () => {
    const tokenHash = await sha256(customerToken);
    const expiry = Date.now() - 1_000;
    const bind = vi.fn((hash: string, issuedAfter: number) => ({
      first: async () => hash === tokenHash && expiry > issuedAfter ? { id: "synthetic", name: "Local" } : null,
    }));
    const prepare = vi.fn((sql: string) => {
      expect(sql).toContain("FROM customer_sessions");
      expect(sql).toContain("s.expires_at>?");
      return { bind };
    });
    const request = new Request(`${review}/delete`, {
      method: "POST",
      headers: { Cookie: `max_session=${customerToken}` },
      body: "{}",
    });
    expect((await chessReviews(request, environment(prepare)))?.status).toBe(401);
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(bind).toHaveBeenCalledWith(tokenHash, expect.any(Number));
    expect(bind.mock.calls[0][1]).toBeGreaterThan(expiry);
  });

  it("denies Portal access even when the customer fixture is valid for Marketplace", async () => {
    const bind = vi.fn(() => ({
      first: async () => ({ id: "customer-fixture", name: "Local" }),
    }));
    const prepare = vi.fn((sql: string) =>
      sql.includes("FROM customer_sessions") ? { bind } : { bind: () => ({ first: async () => null }) },
    );
    const env = environment(prepare);
    const headers = { Cookie: `max_session=${customerToken}` };
    expect((await chessReviews(new Request(review, { headers }), env))?.status).toBe(200);
    expect(prepare).toHaveBeenCalledTimes(2);
    const staff = await protectPortal(new Request("https://portal.test/api/session", { headers }), env);
    expect(staff).toBeInstanceOf(Response);
    expect((staff as Response).status).toBe(401);
    expect(prepare).toHaveBeenCalledTimes(2);
  });
});

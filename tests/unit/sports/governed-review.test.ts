import { createHash, randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import { sportsReview } from "../../../apps/worker/src/routes/sports-review";
import { staffIdentity } from "../../../apps/worker/src/access";
import { signStaffJwt } from "../../../apps/worker/src/staff-jwt";
import type { Env } from "../../../apps/worker/src/types";

// Isolate the grant, identity and film delivery code from D1 and the renderer.
vi.mock("../../../apps/worker/src/sports-investigation.js", () => ({
  investigation: async () => ({
    synthetic: true,
    league: "NFL",
    digest: "fixture",
    privateNote: "internal",
  }),
}));
vi.mock("../../../services/sports-data/twin.js", () => ({
  simulateSequence: () => ({ frames: [1, 2] }),
}));

const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const origin = "https://portal.test";
function pin(rows: unknown[][]) {
  return rows.reduce((head, row) => hash(JSON.stringify([head, row])), "");
}

// One synthetic request; request/review/grant/revoke are fixture transitions,
// not Worker endpoints. D1 replies below model only the queries under test.
async function fixture() {
  const sid = randomUUID();
  const session = {
    user_id: "governor",
    role: "Governor",
    revoked_at: null as number | null,
    expires_at: Date.now() + 60000,
  };
  const grant = {
    id: "g",
    tenant: "t",
    snapshot: "s",
    monitor: 1,
    expires: session.expires_at,
  };
  const events: unknown[][] = [];
  let phase = "requested",
    offline = false;
  const record = (...parts: unknown[]) => events.push([Date.now(), ...parts]);
  record(
    session.user_id,
    "g",
    "request",
    grant.tenant,
    grant.snapshot,
    grant.expires,
    origin,
  );
  const db = {
    prepare(sql: string) {
      return {
        bind(...params: unknown[]) {
          if (sql.includes("FROM staff_sessions"))
            return {
              first: async () => (params[0] === sid ? session : null),
            };
          if (sql.includes("FROM sports_review_grants g")) {
            expect(sql).toContain(
              "subject=? AND origin=? AND revoked=0 AND expires>?",
            );
            return {
              all: async () => ({
                results:
                  phase === "granted" &&
                  params[0] === session.user_id &&
                  params[1] === origin &&
                  grant.expires > Number(params[2])
                    ? [grant]
                    : [],
              }),
            };
          }
          if (sql.includes("FROM sports_investigations WHERE grant_id=?"))
            return {
              all: async () => ({
                results: params[0] === "g" ? [{ name: "private" }] : [],
              }),
            };
          if (sql.startsWith("SELECT id FROM sports_review_grants")) {
            expect(sql).toContain("monitor=1 AND revoked=0 AND expires>?");
            return {
              first: async () =>
                params[0] === "g" &&
                phase === "granted" &&
                grant.expires > Number(params[1])
                  ? { id: "g" }
                  : null,
            };
          }
          if (sql.startsWith("INSERT INTO sports_review_audit"))
            return {
              run: async () => {
                if (offline) throw Error("audit offline");
                record(...params);
              },
            };
          throw Error(sql);
        },
      };
    },
  };
  const env = {
    DB: db,
    STAFF_JWT_SECRET: randomUUID(),
    GOVERNOR_API_TOKEN: randomUUID(),
  } as unknown as Env;
  const issue = (at = Date.now()) =>
    signStaffJwt(
      env,
      {
        userId: "governor",
        role: "Governor",
        sessionId: sid,
        tokenId: randomUUID(),
      },
      at,
    );
  const jwt = await issue();
  const read = async (
    action = "review",
    headers: Record<string, string> = {},
    lib?: Parameters<typeof sportsReview>[3],
  ) => {
    const req = new Request(
      origin +
        "/api/sports/research/" +
        action +
        "?tenant=t&grant=g&snapshot=s&branch=baseline&digest=fixture",
      { headers: { Authorization: "Bearer " + jwt, ...headers } },
    );
    return sportsReview(req, env.DB, await staffIdentity(req, env), lib);
  };
  function transition(by: string, next: "reviewed" | "granted" | "revoked") {
    if (
      by !== "fixture-approver" ||
      phase !==
        { reviewed: "requested", granted: "reviewed", revoked: "granted" }[next]
    )
      throw Error("denied");
    phase = next;
    record(by, grant.id, next);
  }
  return {
    read,
    issue,
    events,
    session,
    grant,
    transition,
    approve() {
      transition("fixture-approver", "reviewed");
      transition("fixture-approver", "granted");
    },
    revoke() {
      transition("fixture-approver", "revoked");
    },
    auditOffline(value: boolean) {
      offline = value;
    },
  };
}
test("scoped review, mandatory audit, recovery and revocation with the same staff session", async () => {
  const f = await fixture();
  expect(() => f.transition("governor", "reviewed")).toThrow();
  expect(() => f.transition("fixture-approver", "granted")).toThrow();
  expect((await f.read()).status).toBe(403);
  f.approve();
  expect(
    (await f.read("review", { Origin: "https://market.test" })).status,
  ).toBe(403);
  f.auditOffline(true);
  await expect(f.read()).rejects.toThrow("audit offline");
  f.auditOffline(false);
  const response = await f.read();
  expect(await response.json()).toMatchObject({ saved: [{ name: "private" }] });
  expect(response.headers.get("cache-control")).toContain("no-store");
  f.revoke();
  const denied = await f.read();
  expect(denied.status).toBe(403);
  expect(await denied.text()).not.toMatch(/private|internal/);
  expect(f.events.slice(-3).map((row) => row.slice(1))).toEqual([
    ["governor", "g", "review", 200],
    ["fixture-approver", "g", "revoked"],
    ["governor", "g", "review", 403],
  ]);
  const anchor = pin(f.events);
  expect(pin(f.events.slice(1))).not.toBe(anchor);
  const edited = structuredClone(f.events);
  edited[0][1] = "other";
  expect(pin(edited)).not.toBe(anchor);
});
test("grant expiry, expired JWT, expired/revoked session and customer-only cookie deny", async () => {
  const f = await fixture();
  f.approve();
  expect(
    (
      await f.read("review", {
        Authorization: "",
        Cookie: "max_session=" + "a".repeat(64),
      })
    ).status,
  ).toBe(401);
  expect(
    (
      await f.read("review", {
        Authorization: "Bearer " + (await f.issue(Date.now() - 3600000)),
      })
    ).status,
  ).toBe(401);
  f.grant.expires = 0;
  expect((await f.read()).status).toBe(403);
  f.session.expires_at = 0;
  expect((await f.read()).status).toBe(401);
  f.session.expires_at = Date.now() + 60000;
  f.session.revoked_at = Date.now();
  expect((await f.read()).status).toBe(401);
});
test.each(["range", "corrupt", "revoked", "expired", "wrong sequence"])(
  "synthetic film response: %s",
  async (mode) => {
    const f = await fixture();
    f.approve();
    const lib = {
      fetch: async (url: string, init: RequestInit) => {
        expect(url).toBe("https://twin.internal/NFL-baseline.webm");
        const headers = new Headers(init.headers);
        expect(headers.get("X-Tenant")).toBe("t");
        expect(headers.get("X-Snapshot")).toBe("fixture");
        expect(headers.get("X-Sequence")).toBe(
          hash(JSON.stringify({ frames: [1, 2] })),
        );
        if (mode === "revoked") f.revoke();
        if (mode === "expired") f.grant.expires = 0;
        if (mode === "wrong sequence") headers.set("X-Sequence", "other");
        headers.set("Content-Type", "video/webm");
        headers.set("Content-Length", "4");
        headers.set("X-Content-SHA256", hash("abcd"));
        return new Response(mode === "corrupt" ? "abce" : "abcd", { headers });
      },
    } as unknown as Parameters<typeof sportsReview>[3];
    const result = await f.read("film", { Range: "bytes=1-2" }, lib);
    expect(result.status).toBe(
      mode === "range"
        ? 206
        : mode === "revoked" || mode === "expired"
          ? 403
          : 409,
    );
    expect(f.events.at(-1)?.slice(1)).toEqual([
      "governor",
      "g",
      "film",
      result.status,
    ]);
    if (mode === "range") expect(await result.text()).toBe("bc");
    else expect(result.headers.get("content-type")).not.toContain("video");
  },
);

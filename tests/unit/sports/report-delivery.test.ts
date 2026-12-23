import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import { sha256 } from "../../../apps/worker/src/access";
import { marketplaceApi } from "../../../apps/worker/src/marketplace";
import type { Env } from "../../../apps/worker/src/types";
import { rehearsalSource } from "../../../services/sports-data/studio/rehearsal";
import { openGame } from "../../../services/sports-data/studio/workspace";

const product = "Pregame Intelligence Brief";
test("preview retains all seven editorial formats without a checkout", () => {
  const src = readFileSync(
    "apps/marketplace/src/components/SportsReports.tsx",
    "utf8",
  );
  for (const name of [
    product,
    "Team Intelligence Report",
    "Matchup Analysis",
    "Historical Game Intelligence",
    "Tactical and Geometry Analysis",
    "SICM Assessment",
    "Custom Intelligence Report",
  ])
    expect(src).toContain('"' + name + '"');
  expect(src).toContain("not available for purchase");
  expect(src).not.toMatch(/fetch\(|\/checkout|\/api\/|\/portal\//);
});

// Fixture-only editorial projection. No customer identifiers enter the Desk.
async function brief(maxAgeHours: number) {
  const source = await rehearsalSource();
  const { cut, gate } = await openGame(source, 42, "behind");
  if (
    cut.ageHours === null ||
    !Number.isFinite(maxAgeHours) ||
    cut.ageHours > maxAgeHours
  )
    throw Error("ABSTAIN");
  return JSON.stringify({
    product,
    version: 1,
    synthetic: true,
    cutoff: source.cutoff,
    match: [source.game.home.name, source.game.away.name],
    observations: cut.included.length,
    forecast: gate.action,
  });
}

async function shop() {
  const account = "a".repeat(64),
    peer = "b".repeat(64);
  const sessions = new Map([
    [await sha256(account), "buyer"],
    [await sha256(peer), "peer"],
  ]);
  const releaseId = "pre-v1";
  const order = {
    status: "pending",
    price_minor: 0,
    id: "intent",
    customer_id: "buyer",
    release_id: releaseId,
  };
  const audit: string[] = ["product", "intent"];
  const receipts = new Map<string, string>();
  let edition = "",
    approved = "",
    entitled = false,
    held = false,
    withdrawn = false;
  const env = {
    DB: {
      withSession(mode: string) {
        expect(mode).toBe("first-primary");
        return { prepare(sql: string) {
          expect(sql).toContain("commerce.exception.review:PERMANENT_HOLD");
          return { first: async () => ({ clear: held ? 0 : 1 }) };
        } };
      },
      prepare(sql: string) {
        return {
          bind(...params: unknown[]) {
            const owns =
              params[0] === order.customer_id && params[1] === releaseId;
            if (sql.includes("FROM customer_sessions")) {
              expect(sql).toContain("s.expires_at>?");
              const id = sessions.get(String(params[0]));
              return {
                first: async () => (id ? { id, name: "Fixture" } : null),
              };
            }
            if (
              sql.includes(
                "FROM marketplace_releases WHERE id=? AND withdrawn_at IS NULL",
              )
            )
              return {
                first: async () =>
                  !withdrawn && params[0] === releaseId
                    ? { id: releaseId, download_ref: approved }
                    : null,
              };
            if (
              sql.includes(
                "FROM marketplace_orders WHERE customer_id=? AND release_id=?",
              )
            )
              return { first: async () => (owns ? order : null) };
            if (sql.includes("FROM customer_library")) {
              expect(sql).toContain(
                "l.customer_id=? AND l.release_id=? AND o.status='paid'",
              );
              return {
                first: async () =>
                  owns && entitled && order.status === "paid"
                    ? { release_id: releaseId }
                    : null,
              };
            }
            if (sql.includes("INSERT INTO marketplace_downloads"))
              return {
                all: async () => {
                  expect(sql).toContain("RETURNING id");
                  expect(sql).toContain("commerce.exception.review:PERMANENT_HOLD");
                  if (!held) audit.push("download:" + params.slice(1).join(":"));
                  return { results: held ? [] : [{ id: params[0] }] };
                },
              };
            throw Error(sql);
          },
        };
      },
    },
    // Delivery sink deduplicates fulfillment, not legitimate repeat reads.
    DOWNLOADS: {
      fetch: async (_: string, init: RequestInit) => {
        const grant = JSON.parse(String(init.body));
        expect(grant).toEqual({
          customerId: "buyer",
          releaseId,
          reference: await sha256(edition),
          expiresIn: 300,
        });
        const key = [grant.customerId, grant.releaseId, grant.reference].join(
          ":",
        );
        if (!receipts.has(key)) {
          receipts.set(key, edition);
          audit.push("deliver");
        }
        return Response.json({ url: "https://example.invalid/fixture" });
      },
    },
  } as unknown as Env;
  return {
    audit,
    account,
    peer,
    receipts,
    authorize() {
      if (order.status !== "pending") throw Error("state");
      order.status = "paid";
      audit.push("authorize");
    },
    async generate() {
      if (order.status !== "paid") throw Error("not authorized");
      edition = await brief(1000);
      audit.push("generate");
      return sha256(edition);
    },
    async review(digest: string) {
      if (!edition || digest !== (await sha256(edition)))
        throw Error("wrong edition");
      approved = digest;
      audit.push("review");
    },
    grant() {
      if (!approved || order.status !== "paid" || entitled)
        throw Error("not eligible");
      entitled = true;
      audit.push("grant");
    },
    hold() { held = true; },
    refund() {
      order.status = "refunded";
    },
    revoke() {
      entitled = false;
    },
    withdraw() {
      withdrawn = true;
    },
    get(token: string, id = releaseId) {
      return marketplaceApi(
        new Request("https://market.test/api/downloads", {
          method: "POST",
          headers: {
            Cookie: "max_session=" + token,
            "Content-Type": "application/json",
            Authorization: "Bearer synthetic-staff",
          },
          body: JSON.stringify({ releaseId: id }),
        }),
        env,
      );
    },
  };
}
test("freshness is an explicit fixture limit; public edition excludes private evidence", async () => {
  await expect(brief(0)).rejects.toThrow("ABSTAIN");
  const text = await brief(1000);
  expect(text).toEqual(await brief(1000));
  expect(JSON.parse(text)).toEqual({
    product,
    version: 1,
    synthetic: true,
    cutoff: "2099-01-10T00:00:00.000Z",
    match: ["Harbor Owls", "Mesa Lights"],
    observations: 6,
    forecast: "ABSTAIN",
  });
});
test("edition-bound fulfillment with repeat access and one synthetic fulfillment receipt", async () => {
  const s = await shop();
  await expect(s.generate()).rejects.toThrow();
  s.authorize();
  const digest = await s.generate();
  await expect(s.review("stale")).rejects.toThrow();
  expect(() => s.grant()).toThrow();
  expect((await s.get(s.account)).status).toBe(403);
  await s.review(digest);
  s.grant();
  expect(() => s.grant()).toThrow();
  expect((await s.get("")).status).toBe(401);
  expect((await s.get(s.peer)).status).toBe(403);
  expect((await s.get(s.account, "other")).status).toBe(404);
  for (let i = 0; i < 2; i++) expect((await s.get(s.account)).status).toBe(200);
  expect(s.receipts.size).toBe(1);
  expect(s.audit).toEqual([
    "product",
    "intent",
    "authorize",
    "generate",
    "review",
    "grant",
    "deliver",
    "download:buyer:pre-v1",
    "download:buyer:pre-v1",
  ]);
});
test.each(["refund", "revoke", "withdraw", "hold"] as const)(
  "%s prevents new grants after access",
  async (change) => {
    const s = await shop();
    s.authorize();
    await s.review(await s.generate());
    s.grant();
    expect((await s.get(s.account)).status).toBe(200);
    s[change]();
    expect((await s.get(s.account)).status).toBe(
      change === "withdraw" ? 404 : change === "hold" ? 503 : 403,
    );
    expect(s.audit.filter((e) => e.startsWith("download"))).toHaveLength(1);
  },
);

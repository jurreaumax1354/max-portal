import { expect, test } from "vitest";
import { marketplaceApi } from "../../apps/worker/src/marketplace";
import { sha256 } from "../../apps/worker/src/access";
import type { Env } from "../../apps/worker/src/types";

test("order history queries only the authenticated customer's records without invoking writes or providers", async () => {
  const owner = "a".repeat(64), other = "b".repeat(64);
  const customers = new Map([[await sha256(owner), "owner"], [await sha256(other), "other"]]);
  const reads: string[] = [];
  const env = { DB: { prepare(sql: string) {
    if (sql.includes("FROM customer_sessions")) return {
      bind: (token: string) => ({ first: async () => customers.has(token) ? { id: customers.get(token), name: "Fixture" } : null }),
    };
    if (/FROM marketplace_orders.*WHERE o.customer_id=\?/.test(sql)) return {
      bind: (customerId: string) => ({ all: async () => {
        reads.push(customerId);
        return { results: customerId === "owner" ? [{ id: "fixture-order", status: "pending" }] : [] };
      } }),
    };
    throw new Error("Unexpected database operation");
  } } } as unknown as Env;
  const req = (token: string) => marketplaceApi(new Request("https://market.test/api/orders",
    { headers: { Cookie: `max_session=${token}` } }), env);
  expect((await req("c".repeat(64))).status).toBe(401);
  expect(await (await req(owner)).json()).toEqual([{ id: "fixture-order", status: "pending" }]);
  expect(await (await req(other)).json()).toEqual([]);
  expect(reads).toEqual(["owner", "other"]);
});

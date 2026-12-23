import type { Env } from "../types.js";

const origin = "https://marketplace.invalid";
function requireCheck(value: unknown): asserts value {
  if (!value) throw new Error("Local Marketplace contract mismatch");
}

// No operator-supplied URL, SQL, customer data or Portal credentials cross this binding.
export async function verifyMarketplace(env: Env, operation: string, write: boolean) {
  const market = env.MII_MARKETPLACE;
  const install = env.MII_INSTALL;
  if (!market || !install) return { blocker: "Start the disposable Portal preview with the isolated Marketplace bindings." };
  if (!write && (operation === "storage" || operation === "customer"))
    return { blocker: "Governor must allow local writes for disposable storage and synthetic customer verification." };

  const fetchLocal = (path: string, init: RequestInit = {}) => market.fetch(origin + path,
    { ...init, redirect: "manual", signal: AbortSignal.timeout(30_000) });
  const check = async (path: string, status: number, init?: RequestInit) => {
    const response = await fetchLocal(path, init);
    requireCheck(response.status === status);
    return response;
  };
  switch (operation) {
    case "storage": {
      const response = await install.fetch("https://local.invalid/schema", {
        method: "POST", redirect: "manual", signal: AbortSignal.timeout(30_000),
      });
      requireCheck(response.status === 201 || response.status === 200);
      const { count, digest } = await response.json<{ count: number; digest: string }>();
      requireCheck(Number.isSafeInteger(count) && (env.MARKETPLACE_DOMAIN ? count === 9 : count >= 59) && /^[0-9a-f]{64}$/.test(digest));
      await check("/api/products?limit=1", 200);
      return { evidence: "Isolated disposable D1: " + count + " repository migrations; customer Worker read succeeded.",
        ref: "schema:" + digest, executed: response.status === 201 };
    }
    case "catalogue": {
      const payload = await (await check("/api/products", 200)).json<{ items: unknown[]; nextCursor: unknown }>();
      requireCheck(Array.isArray(payload.items) && payload.items.length === 0 && payload.nextCursor === null);
      return { evidence: "Customer catalogue returned an empty page; no listing created." };
    }
    case "isolation": {
      await check("/api/mii/snapshots", 404);
      await check("/api/factory/academy-registration", 404);
      await check("/api/products", 403, { headers: { Origin: "https://foreign.invalid" } });
      for (const path of ["account", "orders", "library", "seller/submissions"])
        await check("/api/" + path, 401, { headers: { Authorization: "Bearer synthetic-staff" } });
      return { evidence: "Staff routes absent (404), foreign origin denied (403), four private routes require customer sessions (401)." };
    }
    case "customer": {
      const start = await check("/api/auth/start", 200, { method: "POST", headers: { Origin: origin } });
      const state = /^max_login=([a-f0-9]{64});/.exec(start.headers.get("Set-Cookie") ?? "")?.[1];
      requireCheck(state);
      const login = await check("/api/auth/complete", 200, { method: "POST",
        headers: { Origin: origin, Cookie: "max_login=" + state, "Content-Type": "application/json" },
        body: JSON.stringify({ state, code: "local-fixture" }) });
      const cookie = /^(max_session=[a-f0-9]{64});/.exec(login.headers.get("Set-Cookie") ?? "")?.[1];
      requireCheck(cookie);
      const headers = { Origin: origin, Cookie: cookie };
      try {
        const account = await (await check("/api/account", 200, { headers })).json<{ id: string }>();
        requireCheck(account.id === (await login.json<{ id: string }>()).id && account.id.startsWith("customer:"));
        for (const path of ["orders", "library"]) {
          const data = await (await check("/api/" + path, 200, { headers })).json();
          requireCheck(Array.isArray(data) && !data.length);
        }
        await check("/api/mii/snapshots", 404, { headers });
      } finally {
        await check("/api/auth/logout", 200, { method: "POST", headers });
      }
      await check("/api/account", 401, { headers });
      return { evidence: "Synthetic sign-in, account, empty orders and library, staff route exclusion and logout verified.", executed: true };
    }
    default: throw new Error("Unsupported Marketplace contract");
  }
}

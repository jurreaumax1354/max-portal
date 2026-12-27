import { applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, expect, it, vi } from "vitest";
import market from "../../apps/worker/src/marketplace-worker";
import control from "../../apps/worker/src/marketplace-control";
import {
  inspectMarketplace,
  readMarketplace,
} from "../../apps/worker/src/marketplace-domain";
import type { Env } from "../../apps/worker/src/types";

const bindings = env as unknown as {
  OTHER_DB: D1Database;
  TEST_MARKET: D1Migration[];
};
const store = bindings.OTHER_DB;
const isolated = {
  MARKETPLACE_DB: store,
  MARKETPLACE_DOMAIN: "staging",
  ENVIRONMENT: "staging",
  MARKETPLACE_ORIGIN: "https://market.test",
} as Env;
const request = (overrides: Partial<Env> = {}, path = "/api/products") =>
  market.fetch(new Request("https://market.test" + path), {
    ...isolated,
    ...overrides,
  });

beforeAll(async () => {
  await applyD1Migrations(store, bindings.TEST_MARKET);
});

it("serves the customer catalogue without any Portal bindings and refuses incorrect or unavailable storage", async () => {
  expect((await request()).status).toBe(200);
  expect((await request({}, "/api/mii")).status).toBe(404);
  expect((await request({}, "/api/sports/mission-control")).status).toBe(502);
  const sportsFetch = vi.fn();
  const sportsWiring = {
    SPORTS_API: { fetch: sportsFetch } as unknown as Fetcher,
    SPORTS_TELEMETRY_TOKEN: "synthetic-grant",
  };
  expect((await request(sportsWiring)).status).toBe(503);
  expect((await request(sportsWiring, "/api/sports/mission-control")).status).toBe(503);
  expect(sportsFetch).not.toHaveBeenCalled();
  for (const change of [
    { MARKETPLACE_DB: undefined },
    { MARKETPLACE_DB: {} as D1Database },
    { DB: store },
    { ENVIRONMENT: "production" },
    { STAFF_JWT_SECRET: "test" },
    { MARKETPLACE_DOMAIN: "isolated-test" as const, ENVIRONMENT: "local" },
  ])
    expect((await request(change)).status).toBe(503);
  expect((await request()).status).toBe(200);
  await expect(
    store.prepare("SELECT * FROM staff_sessions").all(),
  ).rejects.toThrow();
  const signIn = new Request("https://market.test/api/auth/start", {
    method: "POST",
    headers: { Origin: "https://market.test" },
  });
  expect((await market.fetch(signIn, isolated)).status).toBe(503);
});

it("requires exact Factory artifact and release; cannot import genuine authority into disposable storage", async () => {
  await store
    .prepare(
      "INSERT INTO marketplace_creators(id,slug,name) VALUES('c','c','Fixture')",
    )
    .run();
  await expect(
    store
      .prepare(
        "INSERT INTO marketplace_factory_refs VALUES('p','MAX-GAMES','v1','digest','r','test',0)",
      )
      .run(),
  ).rejects.toThrow();
  await store
    .prepare(
      "INSERT INTO marketplace_factory_refs VALUES('p','MAX-GAMES','v1','digest','r','test',1)",
    )
    .run();
  const release = store.prepare(
    "INSERT INTO marketplace_releases(id,product_id,slug,title,summary,type,creator_id,price_minor,currency,artifact,digest,download_ref) VALUES(?,'p','demo','demo','demo','game','c',0,'USD','fixture',?,'demo')",
  );
  await expect(release.bind("other", "digest").run()).rejects.toThrow();
  await expect(release.bind("r", "other").run()).rejects.toThrow();
});

it("authenticates private aggregate reads and denies replay, credential coupling, revocation, expiry and token substitution", async () => {
  const receiver = {
    ...isolated,
    MARKETPLACE_CONTROL_KEY: crypto.randomUUID(),
    MARKETPLACE_CONTROL_REVOKED: "false",
    MARKETPLACE_CONTROL_UNTIL: String(Date.now() + 60000),
  };
  let captured!: Request;
  const sender = {
    MARKETPLACE_DOMAIN: receiver.MARKETPLACE_DOMAIN,
    MARKETPLACE_CONTROL_KEY: receiver.MARKETPLACE_CONTROL_KEY,
    MARKETPLACE_CONTROL_REVOKED: "false",
    MARKETPLACE_CONTROL_UNTIL: receiver.MARKETPLACE_CONTROL_UNTIL,
    MARKETPLACE_CONTROL: {
      fetch: (url: string, options: RequestInit) => {
        captured = new Request(url, options);
        return control.fetch(captured, receiver);
      },
    },
  } as unknown as Env;
  expect(await inspectMarketplace(sender)).toBe(true);
  const altered = {
    ...sender,
    MARKETPLACE_CONTROL: {
      fetch: async (url: string, options: RequestInit) => {
        const actual = await control.fetch(new Request(url, options), receiver);
        return Response.json(
          { events: [], next: 99 },
          { headers: actual.headers },
        );
      },
    },
  } as unknown as Env;
  expect((await readMarketplace(altered, "events/0")).status).toBe(503);
  expect((await control.fetch(captured, receiver)).status).toBe(409);
  expect(
    (
      await control.fetch(
        new Request(captured.url, {
          headers: { Authorization: "Bearer synthetic-staff" },
        }),
        receiver,
      )
    ).status,
  ).toBe(403);
  expect((await readMarketplace(sender, "operations")).status).toBe(200);
  expect((await readMarketplace(sender, "revenue")).status).toBe(200);
  expect(
    await inspectMarketplace({
      ...sender,
      STAFF_JWT_SECRET: sender.MARKETPLACE_CONTROL_KEY,
    }),
  ).toBe(false);
  expect(
    await inspectMarketplace({
      ...sender,
      MARKETPLACE_CONTROL_KEY: crypto.randomUUID(),
    }),
  ).toBe(false);
  expect(
    await inspectMarketplace({ ...sender, MARKETPLACE_DOMAIN: "development" }),
  ).toBe(false);
  receiver.MARKETPLACE_CONTROL_REVOKED = "true";
  expect(await inspectMarketplace(sender)).toBe(false);
  receiver.MARKETPLACE_CONTROL_REVOKED = "false";
  receiver.MARKETPLACE_CONTROL_UNTIL = "1";
  expect(await inspectMarketplace(sender)).toBe(false);
  expect(
    (
      await market.fetch(
        new Request("https://market.test/api/account", {
          headers: {
            Authorization: "Bearer " + sender.MARKETPLACE_CONTROL_KEY,
          },
        }),
        isolated,
      )
    ).status,
  ).toBe(401);
});

import { createExecutionContext,waitOnExecutionContext } from "cloudflare:test";
import portal from "../../apps/worker/src/index";
import { sha256 } from "../../apps/worker/src/access";


it("checks principal, project, department, verb, resource, expiry and revocation on each staff or BEEMAX request", async () => {
  const key = {
    MARKETPLACE_DOMAIN: "staging",
    MARKETPLACE_CONTROL_KEY: crypto.randomUUID(),
    MARKETPLACE_CONTROL_REVOKED: "false",
    MARKETPLACE_CONTROL_UNTIL: String(Date.now() + 60000),
  };
  const until = Date.now() + 60000;
  const token = crypto.randomUUID();
  const sender = {
    ...env,
    ...key,
    MARKETPLACE_CONTROL: {
      fetch: (url: string, init: RequestInit) =>
        control.fetch(new Request(url, init), { ...isolated, ...key } as Env),
    },
    AUTOMATION_CREDENTIALS: JSON.stringify([
      {
        id: "BEEMAX",
        tokenSha256: await sha256(token),
        scopes: ["marketplace:delegated"],
        revoked: false,
        until,
      },
    ]),
  } as unknown as Env;
  const b = env as unknown as { TEST_MIGRATIONS: D1Migration[] };
  await applyD1Migrations(sender.DB, b.TEST_MIGRATIONS);
  const grant = {
    principal: "Automation:BEEMAX",
    environment: "staging",
    project: "MAX-MARKETPLACE",
    department: "audit",
    action: "events",
    resource: "aggregate",
    revoked: false,
    until,
  };
  const call = async (
    change = {},
    query = "view=events",
    method = "GET",
    bearer = token,
  ) => {
    sender.MARKETPLACE_GRANTS = JSON.stringify([{ ...grant, ...change }]);
    const req = new Request(
      "https://portal.test/api/marketplace/operations?" + query,
      { method, headers: { Authorization: "Bearer " + bearer } },
    );
    const ctx=createExecutionContext();
    const res=await portal.fetch(req,sender,ctx);
    await waitOnExecutionContext(ctx);
    return res;
  };
  expect((await call()).status).toBe(200);
  for (const change of [
    { project: "other" },
    { department: "other" },
    { action: "export" },
    { until: 0 },
    { revoked: true },
    { principal: "Governor:BEEMAX" },
    { environment: "production" },
  ])
    expect((await call(change)).status).toBe(403);
  expect((await call({}, "view=events&export=true")).status).toBe(403);
  expect(
    (await call({}, "view=events", "GET", "synthetic-operator-token")).status,
  ).toBe(403);
  const scope = {
    principal: "Operator:operator",
    department: "support",
    action: "orders",
    resource: "assigned",
  };
  expect(
    (
      await call(
        scope,
        "view=orders&resource=assigned",
        "GET",
        "synthetic-operator-token",
      )
    ).status,
  ).toBe(200);
  expect(
    (
      await call(
        scope,
        "view=orders&resource=other",
        "GET",
        "synthetic-operator-token",
      )
    ).status,
  ).toBe(403);
  const customer = "customer:" + "a".repeat(64);
  await store
    .prepare(
      "INSERT INTO customer_accounts (id,identity_subject,name) VALUES(?,?,?)",
    )
    .bind(customer, "hidden", "private")
    .run();
  const account = await call(
    { ...scope, action: "accounts", resource: customer },
    "view=accounts&resource=" + customer,
    "GET",
    "synthetic-operator-token",
  );
  expect(await account.json()).toEqual({
    id: customer,
    created_at: expect.any(String),
  });
  const ops = await call(
    { department: "operations", action: "operations" },
    "view=operations",
  );
  expect(await ops.json()).toEqual({
    products: expect.any(Array),
    sampledAt: expect.any(String),
  });
  const post = () =>
    call(
      { action: "escalate", department: "operations", resource: "case1" },
      "view=escalate&resource=case1",
      "POST",
    );
  expect((await post()).status).toBe(202);
  expect((await post()).status).toBe(202);
  expect(
    await sender.DB.prepare(
      "SELECT COUNT(*) FROM access_audit WHERE action='marketplace.review.requested'",
    ).first("COUNT(*)"),
  ).toBe(1);
  for(const action of ["grant","discover","create","edit","export","approve","release","publish","refund","administer","staff","policy","assign","audit"]){
    expect((await call({}, "view="+action,"POST")).status).toBe(403);
  }
  for(const path of ["mii/snapshots","bemax/conversations","security/internal/my-sessions","workflows","marketplace/operations?view=revenue","marketplace/operations?view=accounts&resource="+customer]){
    const ctx=createExecutionContext();
    const res=await portal.fetch(new Request("https://portal.test/api/"+path,{headers:{Authorization:"Bearer synthetic-operator-token"}}),sender,ctx);
    await waitOnExecutionContext(ctx);
    expect(res.status,path).toBe(403);
  }
  expect((await call({department:"security",action:"authorization"},"view=authorization")).status).toBe(200);
  for(const state of [{revoked:true},{until:Date.now()-1}]){
    const credential=crypto.randomUUID();
    sender.STAFF_CREDENTIALS=JSON.stringify([{id:"operator",role:"Operator",tokenSha256:await sha256(credential),...state}]);
    expect((await call(scope,"view=orders&resource=assigned","GET",credential)).status).toBe(401);
  }
  sender.AUTOMATION_CREDENTIALS=JSON.stringify([{...JSON.parse(sender.AUTOMATION_CREDENTIALS!)[0],revoked:true}]);
  expect([401,403]).toContain((await call()).status);
});

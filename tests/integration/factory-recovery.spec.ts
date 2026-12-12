import { applyD1Migrations, env, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { expect, it } from "vitest";
import type { Env } from "../../apps/worker/src/types";

it("caps stalled factory alarms, retains the journal and rejects duplicate activation", async () => {
  const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  const productId = crypto.randomUUID(), id = crypto.randomUUID(), actors = bindings.FACTORY_ACTOR!;
  await bindings.DB.prepare("INSERT INTO products(id,name,description,stage) VALUES(?,?,?,'Build')")
    .bind(productId, "Fixture", "Synthetic blocked build").run();
  const stub = actors.get(actors.idFromName(productId));
  await runInDurableObject(stub, async (_, ctx) => {
    await ctx.storage.put("workflow", { id, productId, version: 2, stage: "Build", sequence: 2, status: "running",
      brief: { name: "Fixture", description: "Synthetic blocked build" }, message: "waiting", pending: { id: "preserved" },
      recovery: { stage: "Build", attempts: 5 } });
    await ctx.storage.setAlarm(Date.now() + 60000);
  });
  expect(await runDurableObjectAlarm(stub)).toBe(true);
  expect(await runDurableObjectAlarm(stub)).toBe(false);
  expect((await stub.fetch("https://factory.internal/run", {method:"POST",body:JSON.stringify({productId})})).status).toBe(409);
  const state = await runInDurableObject(stub, (_, ctx) => ctx.storage.get("workflow"));
  expect(state).toMatchObject({status:"blocked",pending:{id:"preserved"},recovery:{attempts:5,exhausted:true}});
  expect(await bindings.DB.prepare("SELECT status,message FROM factory_runs WHERE id=?").bind(id).first())
    .toMatchObject({status:"blocked",message:expect.stringContaining("Governor")});
});

it("binds factory evidence to its original session even after a successful adapter reply", async () => {
  const {executeTracked} = await import("../../apps/worker/src/execution");
  const {factoryGrant} = await import("../../apps/worker/src/factory-authority");
  const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
  await applyD1Migrations(bindings.DB,bindings.TEST_MIGRATIONS);
  const product = crypto.randomUUID(), run = crypto.randomUUID(), session = crypto.randomUUID();
  const now = Date.now();
  await bindings.DB.batch([
    bindings.DB.prepare("INSERT INTO products(id,name,description,stage) VALUES(?,?,?,'Build')").bind(product,"Fixture","Synthetic"),
    bindings.DB.prepare("INSERT INTO factory_runs(id,product_id,status,stage) VALUES(?,?,'running','Build')").bind(run,product),
    bindings.DB.prepare("INSERT INTO staff_sessions(id,user_id,role,created_at,expires_at) VALUES(?,'governor','Governor',?,?)").bind(session,now,now+60000),
    factoryGrant(bindings.DB,product,"governor",session)
  ]);
  const operation = {id:run+":Build",productId:product,runId:run,worker:"Build",leaseExpiresAt:now+60000};
  const goodId = run+":fixture", good = {...operation,id:goodId};
  let successCalls=0;
  const successful = {fetch:async()=>{successCalls++;return Response.json({ok:true});}} as unknown as Fetcher;
  for (let i=0;i<2;i++) expect(await executeTracked(bindings,good,successful,"https://fixture.internal",{},x=>x)).toEqual({ok:true});
  expect(successCalls).toBe(1);
  let calls=0;
  const adapter={fetch:async()=>{
    calls++;
    await bindings.DB.prepare("UPDATE staff_sessions SET revoked_at=? WHERE id=?").bind(Date.now(),session).run();
    return Response.json({ok:true});
  }} as unknown as Fetcher;
  expect(await executeTracked(bindings,operation,adapter,"https://fixture.internal",{},x=>x)).toBeNull();
  await expect(executeTracked(bindings,operation,adapter,"https://fixture.internal",{},x=>x)).rejects.toThrow(/authority/);
  expect(calls).toBe(1);
  expect(await bindings.DB.prepare("SELECT evidence FROM worker_operations WHERE id=?").bind(operation.id).first()).toEqual({evidence:null});
});

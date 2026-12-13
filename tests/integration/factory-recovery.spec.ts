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

it.each(["lost", "pending", "expired"])("does not duplicate a %s operation even under fresh authority",async outcome=>{
  const { executeTracked }=await import("../../apps/worker/src/execution");
  const bindings=env as unknown as Env & {TEST_MIGRATIONS:D1Migration[]};
  await applyD1Migrations(bindings.DB,bindings.TEST_MIGRATIONS);
  const local={...bindings,ENV:"test",ENVIRONMENT:"test"}, productId=crypto.randomUUID(),runId=crypto.randomUUID();
  await bindings.DB.prepare("INSERT INTO products(id,name,description,stage) VALUES(?,'Fixture','Synthetic','Build')").bind(productId).run();
  await bindings.DB.prepare("INSERT INTO factory_runs(id,product_id,status,stage) VALUES(?,?,'running','Build')").bind(runId,productId).run();
  const operation={id:runId+":Build",productId,runId,worker:"Build",leaseExpiresAt:Date.now()+60000};
  let effects=0;
  const adapter={fetch:async()=>{
    effects++;
    if(outcome==="lost") throw new Error("reply lost");
    if(outcome==="expired") await bindings.DB.prepare("UPDATE worker_operations SET lease_expires_at=0 WHERE id=?").bind(operation.id).run();
    return Response.json({ok:true},{status:outcome==="pending"?202:200});
  }} as unknown as Fetcher;
  const run=()=>executeTracked(local,operation,adapter,"https://fixture.internal",{},x=>x);
  if(outcome==="lost") await expect(run()).rejects.toThrow("reply lost");
  else expect(await run()).toBeNull();
  operation.leaseExpiresAt+=60000;
  await expect(run()).rejects.toThrow(/reconciliation/);
  expect(effects).toBe(1);
  expect(await bindings.DB.prepare("SELECT attempts,evidence FROM worker_operations WHERE id=?").bind(operation.id).first()).toEqual({attempts:1,evidence:null});
});

it("blocks automatic compensation and only projects a verified receipt for the exact target",async()=>{
  const { reconcileCompensation }=await import("../../apps/worker/src/execution");
  const bindings=env as unknown as Env & {TEST_MIGRATIONS:D1Migration[]};
  await applyD1Migrations(bindings.DB,bindings.TEST_MIGRATIONS);
  let calls=0;
  const local={...bindings,ENV:"test",ENVIRONMENT:"test",ICVS_COMPENSATOR:{fetch:async()=>{calls++;return new Response();}} as unknown as Fetcher};
  const product=crypto.randomUUID(),run=crypto.randomUUID(),approval=crypto.randomUUID(),id=run+":Compensate";
  const plan={buildArtifact:"fixture",buildDigest:"a",packageDigest:"b"};
  await bindings.DB.batch([
    bindings.DB.prepare("INSERT INTO products(id,name,description,stage) VALUES(?,'Fixture','Synthetic','Build')").bind(product),
    bindings.DB.prepare("INSERT INTO factory_runs(id,product_id,status,stage) VALUES(?,?,'running','Build')").bind(run,product),
    bindings.DB.prepare("INSERT INTO approvals(id,product_id,action,priority,risk,status) VALUES(?,?,'Release','High','High','rejected')").bind(approval,product),
    bindings.DB.prepare("INSERT INTO workflow_approvals(approval_id,run_id) VALUES(?,?)").bind(approval,run),
    bindings.DB.prepare("INSERT INTO compensation_jobs(id,product_id,run_id,approval_id,status,plan) VALUES(?,?,?,?,'queued',?)").bind(id,product,run,approval,JSON.stringify(plan)),
  ]);
  const status=()=>bindings.DB.prepare("SELECT status FROM compensation_jobs WHERE id=?").bind(id).first("status");
  await reconcileCompensation(local);expect(await status()).toBe("blocked");
  for (const packageDigest of ["wrong","b"]) {
    const receipt={...plan,packageDigest,operationId:id,reversed:true,receipt:"https://fixture.internal/receipt"};
    await bindings.DB.prepare(`INSERT OR REPLACE INTO worker_operations(id,product_id,run_id,worker,status,evidence)
      VALUES(?,?,?,'Compensation','verified',?)`).bind(id,product,run,JSON.stringify(receipt)).run();
    await bindings.DB.prepare("UPDATE compensation_jobs SET next_attempt=0 WHERE id=?").bind(id).run();
    await reconcileCompensation(local);expect(await status()).toBe(packageDigest==="wrong"?"blocked":"completed");
  }
  await reconcileCompensation(local);expect(calls).toBe(0);
});

// Runs only a disposable local D1 and the synthetic Worker. No Wrangler environment.
import { custodian } from "./custody.mjs";
import { createHash, randomBytes } from "node:crypto";
import { readFile, mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { build } from "esbuild";
import { readD1Migrations } from "@cloudflare/vitest-plugin";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

const trial = process.env.WP005_TRIAL;
if (trial && !/^[a-z0-9-]{1,40}$/.test(trial)) throw new Error("Invalid trial name");
const state = join(homedir(), ".beemax-wp005-fixture"+(trial?"-"+trial:""));
// Select the Nth matching boundary in a supervised multi-step trial.
let occurrences = 0;
const checkpoint = async point => {
  if (trial && point===process.env.WP005_INTERRUPT &&
      ++occurrences===Number(process.env.WP007_STAGE ?? 1)) {
    console.log("BARRIER:"+point);
    await new Promise(()=>{});
  }
};
await mkdir(state, { recursive: true, mode: 0o700 });
const privateFile = join(state, "credentials.json");
try {
  const secret = () => randomBytes(32).toString("hex");
  await writeFile(privateFile, JSON.stringify({ governor:secret(), jwt:secret() }), { flag:"wx", mode:0o600 });
} catch (error) { if (error.code !== "EEXIST") throw error; }
const { governor, jwt } = JSON.parse(await readFile(privateFile, "utf8"));
const bundle = join(await mkdtemp(join(tmpdir(), "wp003-worker-")), "worker.mjs");
await build({ entryPoints:["tools/beemax-wp003/worker.ts"], outfile:bundle, bundle:true,
  format:"esm", platform:"browser", external:["cloudflare:*","node:*"] });
const mf = new Miniflare(convertV4MiniflareOptions({
  host:"127.0.0.1", port:8787, resourcePersistencePath:join(state,"d1"), cf:false,
  workers:[{ name:"wp003", modules:true, scriptPath:bundle, modulesRoot:dirname(bundle), compatibilityDate:"2026-10-26",
    compatibilityFlags:["nodejs_compat"], serviceBindings:{
      CUSTODY:await custodian(join(state,"retained"),checkpoint),
      ...(trial ? {BARRIER:async request=>{await checkpoint(new URL(request.url).pathname.slice(1));return new Response("ok");}} : {}),
    }, d1Databases:{ DB:"beemax-wp003-disposable" }, bindings:{
    ENV:"wp003-local", ENVIRONMENT:"wp003-local", WP003_LOCAL:"synthetic-crates-v1", WP003_HOST:"enabled",
    STAFF_JWT_SECRET:jwt, STAFF_CREDENTIALS:JSON.stringify([{
      id:"wp003-governor", role:"Governor", tokenSha256:createHash("sha256").update(governor).digest("hex"),
    }]),
    ALLOWED_ORIGINS:"http://localhost:5176", PROJECT_ICV_EMBEDDED_ENABLED:"false", RESEARCH_SOURCE_EMBEDDED_ENABLED:"false",
  } }],
}));
try {
  const db = await mf.getD1Database("DB");
  if (!await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='wp003_plans'").first()) {
    for (const m of await readD1Migrations("apps/worker/d1/migrations"))
      await db.batch(m.queries.map(query => db.prepare(query)));
    await db.exec(await readFile("apps/worker/d1/runtime-icv-seed.sql","utf8"));
    await db.prepare("UPDATE icv_registry SET status='active',updated_by='wp003-governor' WHERE id IN ('analysis-icv','review-icv','writer-icv')").run();
    await db.prepare(await readFile("tools/beemax-wp003/schema.sql","utf8")).run();
  }
  await db.prepare(await readFile("tools/beemax-wp003/validation.sql","utf8")).run();
  // One local runner owns this disposable DB. Never redispatch an interrupted claim.
  await db.prepare("UPDATE wp003_plans SET state='blocked',message='Interrupted; inspect recorded evidence. No retry.' WHERE state='executing'").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS wp005_pages(owner TEXT PRIMARY KEY,proposal TEXT NOT NULL,active TEXT NOT NULL)").run();
  console.log("Synthetic BEEMAX Worker ready at http://127.0.0.1:8787/wp003-health");
} catch (error) { await mf.dispose(); throw error; }
for (const signal of ["SIGTERM","SIGINT"]) process.once(signal, async () => { await mf.dispose(); process.exit(0); });

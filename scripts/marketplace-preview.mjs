import { execFile } from "node:child_process";
import { promisify } from "node:util";
// Local bindings only. No Wrangler configuration, remote bindings or provider credentials.
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readD1Migrations } from "@cloudflare/vitest-plugin";
import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { partition } from "./marketplace-schema.mjs";
import { createHash, randomBytes } from "node:crypto";

export async function worker(name, entry, database, bindings, serviceBindings = {}) {
  const { outputFiles } = await build({
    entryPoints: ["apps/worker/src/" + entry + ".ts"], bundle: true, format: "esm",
    write: false, external: ["cloudflare:*", "node:*"],
  });
  return { name, modules: true, script: outputFiles[0].text, compatibilityDate: "2026-04-01",
    d1Databases: { DB: database }, outboundService: () => new Response(null, { status: 403 }),
    bindings, serviceBindings };
}

export async function createPreview(portal, port, portalOrigin = "http://localhost:5173", keyFile = process.env.MII_PUBLIC_PIN_FILE, persistence, independent = true) {
  const migrations = await readD1Migrations("apps/worker/d1/migrations");
  const domain = portal ? "isolated-test" : "development";
  const stores = independent ? partition(migrations, domain) : { market: migrations, portal: migrations };
  const hash = plan => createHash("sha256").update(JSON.stringify(plan)).digest("hex");
  const digest = hash(stores.market);
  const install = async (db, start = 0) => {
    const plan = portal && db !== isolated ? stores.portal : stores.market;
    const digest = hash(plan);
    if (persistence && await db.prepare("SELECT 1 FROM sqlite_schema WHERE name='preview_manifest'").first()) {
      if (await db.prepare("SELECT digest FROM preview_manifest").first("digest") !== digest)
        throw Error("Preview schema identity mismatch");
      if (portal && db === isolated) installed = plan.length;
      return;
    }
    for (const migration of plan.slice(start)) {
      await db.batch(migration.queries.map(q => db.prepare(q)));
      if (portal && db === isolated) installed++;
    }
    if (persistence) await db.batch([db.prepare("CREATE TABLE preview_manifest(digest TEXT PRIMARY KEY)"),
      db.prepare("INSERT INTO preview_manifest VALUES (?)").bind(digest)]);
  };
  // A single internal Worker per disposable preview. Only the Portal entry
  // Worker listens on the preview port. Concurrent installs share the same D1.
  let isolated, installing, installed = 0;
  const provision = async request => {
    if (independent && request.method === "GET" && request.url === "https://local.invalid/private-study") {
      const { studySheet } = await import("./marketplace-study.mjs");
      return new Response(studySheet());
    }
    if (request.method === "GET" && request.url === "https://local.invalid/readiness") {
      const [staff, config] = await Promise.all(["wrangler.toml", "wrangler.marketplace.toml"].map(path => readFile(path, "utf8")));
      const [production, staging] = config.split(/^\[env\.staging\]$/m);
      const database = text => text.match(/^database_id = "([^"]+)"$/m)?.[1];
      if (!database(staff) || !database(production) || !staging) return new Response(null, { status: 422 });
      const bindings = new Set([...production.matchAll(/^binding = "([^"]+)"$/gm)].map(match => match[1]));
      const environment = (text, expected) => {
        const value = name => text.match(new RegExp('^' + name + ' = "([^"]+)"$', 'm'))?.[1];
        const site = value("MARKETPLACE_ORIGIN");
        const origins = value("ALLOWED_ORIGINS")?.split(",") ?? [];
        const secure = url => {
          try { return new URL(url).protocol === "https:" && new URL(url).origin === url; }
          catch { return false; }
        };
        return value("ENVIRONMENT") === expected && secure(site) && origins.includes(site) && origins.every(secure);
      };
      const dependencies = independent ? JSON.parse((await promisify(execFile)("python3", ["scripts/marketplace-boundary.py"])).stdout) : undefined;
      return Response.json({ dependencies, productionConfig: environment(production, "production"),
        stagingConfig: environment(staging, "staging"), stagingSeparate: !!database(staging) &&
          ![database(staff), database(production)].includes(database(staging)),
        configDigest: createHash("sha256").update(JSON.stringify([staff, config])).digest("hex"),
        artifact: createHash("sha256").update(market.script).digest("hex"),
        shared: database(staff) === database(production), stagingPortal: /^service = "max-portal"$/m.test(staging),
        identity: bindings.has("CUSTOMER_IDENTITY"), payments: bindings.has("PAYMENTS"), downloads: bindings.has("DOWNLOADS") });
    }
    if (request.method !== "POST" || request.url !== "https://local.invalid/schema" || !isolated)
      return new Response(null, { status: 403 });
    const creating = !installing;
    installing ??= install(isolated, installed).catch(error => { installing = undefined; throw error; });
    await installing;
    return Response.json({ count: installed, digest }, { status: creating ? 201 : 200 });
  };
  const fixture = async request => {
    const url = new URL(request.url);
    if (request.method === "POST" && url.hostname === "identity.internal") {
      if (url.pathname === "/start") return Response.json({ url: "https://identity.invalid/local" });
      if (url.pathname === "/exchange" && (await request.json()).code === "local-fixture")
        return Response.json({ subject: "synthetic:wp002", name: "Local fixture" });
    }
    return new Response(null, { status: 403 });
  };
  const control = independent ? { MARKETPLACE_DOMAIN: domain, MARKETPLACE_CONTROL_KEY: randomBytes(32).toString("hex"),
    MARKETPLACE_CONTROL_UNTIL: String(Date.now() + 3600000), MARKETPLACE_CONTROL_REVOKED: "false" } : {};
  const market = await worker("market", "marketplace-worker", "market-only", {
    ...(independent && { MARKETPLACE_DOMAIN: domain }), ENVIRONMENT: "local", MARKETPLACE_ORIGIN: portal ? "https://marketplace.invalid" : "http://localhost:5174",
  }, portal ? { CUSTOMER_IDENTITY: fixture } : {});
  if (independent) market.d1Databases = { MARKETPLACE_DB: "market-only" };
  // Optional local public trust catalogue; fixed launcher path, never selected by a request.
  const trust = async request => {
    if (request.method !== "GET" || request.url !== "https://local.invalid/pins") return new Response(null, { status: 403 });
    try { return new Response(await readFile(keyFile, "utf8")); }
    catch { return Response.json([], { status: 503 }); }
  };
  const workers = portal ? [await worker("portal", "index", "portal-only",
    { ...control, ENV: "development", ENVIRONMENT: "development", ALLOWED_ORIGINS: portalOrigin },
    { ...(independent && { MARKETPLACE_CONTROL: "control" }), ...(keyFile && { MII_LOCAL_TRUST: trust }), MII_INSTALL: provision, MII_MARKETPLACE: "market" }), market] : [market];
  if (independent && portal) {
    const oversight = await worker("control", "marketplace-control", "market-only", { ...control, ENVIRONMENT: "local" });
    oversight.d1Databases = { MARKETPLACE_DB: "market-only" };
    workers.push(oversight);
  }
  const mf = new Miniflare(convertV4MiniflareOptions({ cf: false, host: "127.0.0.1", port, workers, resourcePersistencePath: persistence, isolatedResourcePersistencePath: persistence }));
  try {
    const db = await mf.getD1Database(!portal && independent ? "MARKETPLACE_DB" : "DB", portal ? "portal" : "market");
    await install(db);
    if (portal) isolated = await mf.getD1Database(independent ? "MARKETPLACE_DB" : "DB", "market");
    else {
      let seed = await readFile("apps/worker/d1/marketplace-preview-seed.sql", "utf8");
      if (independent) seed = seed.replace(/^INSERT OR IGNORE INTO products.*VALUES \('([^']+)'.*,'([^']+)'\);$/gm,
        "INSERT OR IGNORE INTO marketplace_factory_refs VALUES ('$1','$2','demo','sample-only','$1','fixture',1);");
      await db.batch(seed.split(";").filter(q => q.trim()).map(q => db.prepare(q)));
    }
    return mf;
  } catch (error) {
    await mf.dispose();
    throw error;
  }
}

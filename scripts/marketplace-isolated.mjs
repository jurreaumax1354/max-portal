// Run from the repository root. No Wrangler config, persistent database or sample catalogue.
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { Readable } from "node:stream";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build, preview } from "vite";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readD1Migrations } from "@cloudflare/vitest-plugin";
import { partition } from "./marketplace-schema.mjs";
import { worker } from "./marketplace-preview.mjs";

import { pilotDefinitions, restrictedFixtures, seedRestricted, releaseId } from "./marketplace-restricted.mjs";

export const restrictedOrigin = "https://127.0.0.1:4174";
const origin = "http://127.0.0.1:4174";

// Construct a fresh test schema only. Fold the additive order columns into CREATE
// so no migration or ALTER runs, and reject unknown changes to the fixture contract.
export async function emptySchema(domain = "development") {
  const definitions = await readD1Migrations("apps/worker/d1/migrations");
  const queries = partition(definitions, domain).market.flatMap(group => group.queries)
    .map(q => q.replace(/^(?:--[^\n]*\n\s*)+/, ""));
  const add = "ALTER TABLE marketplace_orders ADD COLUMN ";
  const columns = queries.filter(q => q.startsWith(add)).map(q => q.slice(add.length).replace(/;$/, ""));
  const constraint = "UNIQUE(customer_id,release_id)";
  if (columns.length !== 8) throw Error("Review order fixture columns");
  return queries.filter(q => !q.startsWith(add)).map(q => {
    if (q.startsWith("CREATE TABLE marketplace_orders (") && q.includes(constraint))
      return q.replace(constraint, [...columns, constraint].join(", "));
    if (q.startsWith("CREATE ") || q.startsWith("INSERT INTO marketplace_domain ")) return q;
    throw Error("Unexpected customer schema statement");
  });
}

export async function isolatedMarketplace() {
  const market = await worker("market", "marketplace-worker", "unused", {
    MARKETPLACE_DOMAIN: "development", ENVIRONMENT: "local", MARKETPLACE_ORIGIN: origin,
  });
  market.d1Databases = { MARKETPLACE_DB: "preview-only" };
  const mf = new Miniflare(convertV4MiniflareOptions({ host: "127.0.0.1", port: 0, cf: false, workers: [market] }));
  try {
    const db = await mf.getD1Database("MARKETPLACE_DB", "market");
    await db.batch((await emptySchema()).map(sql => db.prepare(sql)));
    const res = await mf.dispatchFetch(origin + "/api/products");
    if (!res.ok || (await res.json()).items.length) throw Error("Expected empty local catalogue");
    return mf;
  } catch (error) {
    await mf.dispose();
    throw error;
  }
}

export async function restrictedMarketplace() {
  const fixtures = await restrictedFixtures(restrictedOrigin);
  const market = await worker("market", "marketplace-worker", "unused", {
    MARKETPLACE_DOMAIN: "staging", ENVIRONMENT: "staging", MARKETPLACE_ORIGIN: restrictedOrigin,
    MARKETPLACE_STAGING_TESTERS: JSON.stringify(fixtures.grants),
  }, { CUSTOMER_IDENTITY: "identity", IMMUTABLE_ARTIFACTS: "preview-artifacts" });
  market.d1Databases = { MARKETPLACE_DB: "restricted-preview-only" };
  const mf = new Miniflare(convertV4MiniflareOptions({ host: "127.0.0.1", port: 0, cf: false, workers: [market, fixtures.identity, fixtures.storage] }));
  try {
    const db = await mf.getD1Database("MARKETPLACE_DB", "market");
    const schema = await pilotDefinitions(await emptySchema("staging"));
    await db.batch(schema.map(sql => db.prepare(sql)));
    await seedRestricted(db);
    const catalogue = await mf.dispatchFetch(restrictedOrigin + "/api/products");
    const { items } = await catalogue.json();
    if (items?.length !== 1 || items[0].id !== releaseId) throw Error("Unexpected restricted catalogue");
    return { mf, db, authorize: fixtures.authorize };
  } catch (error) {
    await mf.dispose();
    throw error;
  }
}

const previewPolicy = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-src 'none'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'";

function restrictedProxy(instance) {
  return {
    name: "restricted-preview-loopback",
    configurePreviewServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith("/api/") && !req.url?.startsWith("/__preview/")) return next();
        if ((req.headers[":authority"] ?? req.headers.host) !== new URL(restrictedOrigin).host) { res.writeHead(403).end(); return; }
        try {
          const url = new URL(req.url, restrictedOrigin);
          if (url.origin !== restrictedOrigin) { res.writeHead(403).end(); return; }
          const chunks = [];
          let length = 0;
          for await (const chunk of req) {
            length += chunk.length;
            if (length > 8192) { res.writeHead(413).end(); return; }
            chunks.push(chunk);
          }
          const headers = Object.fromEntries(Object.entries(req.headers).filter(([key]) => !key.startsWith(":")));
          const options = { method: req.method, headers, redirect: "manual",
            body: length ? Buffer.concat(chunks) : undefined };
          const response = url.pathname.startsWith("/api/")
            ? await instance.mf.dispatchFetch(url.href, options)
            : await instance.authorize(new Request(url, options));
          for (const [key, value] of response.headers)
            if (!["set-cookie", "connection", "transfer-encoding"].includes(key)) res.setHeader(key, value);
          const cookies = response.headers.getSetCookie();
          if (cookies.length) res.setHeader("Set-Cookie", cookies);
          res.setHeader("Cache-Control", "no-store");
          res.setHeader("Referrer-Policy", url.pathname === "/__preview/authorize" && req.method === "GET" ? "same-origin" : "no-referrer");
          res.setHeader("Content-Security-Policy", previewPolicy);
          res.statusCode = response.status;
          if (response.body) Readable.fromWeb(response.body).on("error", () => res.destroy()).pipe(res);
          else res.end();
        } catch {
          if (res.headersSent) res.destroy();
          else res.writeHead(503).end();
        }
      });
    },
  };
}

async function start() {
  const restricted = process.argv.includes("--restricted");
  const root = "apps/marketplace";
  const outDir = await mkdtemp(join(tmpdir(), "max-marketplace-"));
  const tlsDir = restricted ? await mkdtemp(join(tmpdir(), "max-preview-tls-")) : null;
  let mf, server;
  async function close() {
    await server?.close();
    await mf?.dispose();
    await rm(outDir, { recursive: true, force: true });
    if (tlsDir) await rm(tlsDir, { recursive: true, force: true });
  }
  try {
    await build({
      root, mode: restricted ? "restricted-preview" : "isolated-preview", envDir: false, build: { outDir, emptyOutDir: false },
      plugins: [{
        name: "local-fonts-only",
        enforce: "pre",
        transform(css, id) {
          if (id.endsWith("/marketplace/src/style.css"))
            return css.replace(/^@import url\("https:\/\/fonts\.googleapis\.com[^"]+"\);/, "");
        },
      }],
    });
    const instance = restricted ? await restrictedMarketplace() : null;
    mf = instance?.mf ?? await isolatedMarketplace();
    let https;
    if (tlsDir) {
      const key = join(tlsDir, "key.pem"), cert = join(tlsDir, "cert.pem");
      execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
        "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1", "-keyout", key, "-out", cert],
        { stdio: "ignore" });
      https = { key: await readFile(key), cert: await readFile(cert) };
    }
    server = await preview({
      root, configFile: false, envDir: false, build: { outDir },
      plugins: instance ? [restrictedProxy(instance)] : [],
      preview: {
        host: "127.0.0.1", port: 4174, strictPort: true, cors: false,
        https, proxy: instance ? undefined : { "/api/": (await mf.ready).origin },
        headers: {
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
          "Content-Security-Policy": previewPolicy,
        },
      },
    });
    for (const signal of ["SIGTERM", "SIGINT"]) process.once(signal, close);
    console.log("Isolated Marketplace ready at " + (restricted ? restrictedOrigin : origin));
  } catch (error) {
    await close();
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await start();

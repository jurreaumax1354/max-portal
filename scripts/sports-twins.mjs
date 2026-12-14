// Loopback synthetic harness. Never mounts on the production Worker.
import { createServer } from "node:http";
import { mkdtemp, mkdir, writeFile, chmod, readFile } from "node:fs/promises";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readD1Migrations } from "@cloudflare/vitest-plugin";
const root = await mkdtemp(join(tmpdir(), "sports-twin-"));
const local = join(homedir(), ".max-sports-wp018");
await mkdir(local, { recursive: true, mode: 0o700 });
await chmod(local, 0o700);
const origin = "http://localhost:4181";
function database(d1Persist) {
  return new Miniflare(
    convertV4MiniflareOptions({
      cf: false,
      resourcePersistencePath: d1Persist || undefined,
      workers: [
        {
          name: "twins",
          modules: true,
          script: "export default {fetch(){return new Response()}}",
          compatibilityDate: "2026-01-01",
          d1Databases: { DB: "offline-twin" },
        },
      ],
    }),
  );
}
const file = join(root, "server.cjs");
await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `export {sources} from './apps/worker/test/sports-studio.fixture'; export {timelineFixtures} from './apps/worker/test/sports-timeline.fixture';export * from './apps/worker/src/sports-twin-local';export {workspaceApi} from './apps/worker/src/sports-broadcast-local'`,
  },
  bundle: true,
  platform: "node",
  format: "cjs",
  outfile: file,
});
const api = (await import(file)).default;
const seed = database(false),
  fixtures = await seed.getD1Database("DB");
for (const m of await readD1Migrations("./apps/worker/d1/migrations"))
  if (/^(004[2-7]|005[3456])_/.test(m.name))
    await fixtures.batch(m.queries.map((q) => fixtures.prepare(q)));
const entries = await api.timelineFixtures(fixtures),
  catalog = await api.sources(fixtures);
await seed.dispose();
const store = database(join(local, "d1")),
  db = await store.getD1Database("DB");
await api.provision(db);
const reports = await Promise.all(catalog.map((s) => api.ingest(db, s))),
  sources = reports.map((x) => x.source);
const result = await build({
  entryPoints: ["apps/pages/src/pages/sports/TwinStudio.tsx"],
  define: { "import.meta.env": "{}", "process.env.NODE_ENV": '"production"' },
  jsx: "automatic",
  minify: true,
  bundle: true,
  platform: "browser",
  write: false,
  outfile: join(root, "app.js"),
});
const sessions = new Map(),
  session = (r) =>
    sessions.get(
      r.headers.get("cookie")?.match(/(?:^|; )sports18=([\w-]+)/)?.[1],
    );
const clips = new Map();
const media = process.env.SPORTS_LOCAL_REELS || (process.env.WORKSPACE_ROOT && join(process.env.WORKSPACE_ROOT, "output"));
if (media) for (const league of ["nfl", "nba"]) {
  const data = await readFile(join(media, `wp020-${league}.webm`)).catch(() => null);
  const film = await readFile(join(media, `wp021-${league}-film.webm`)).catch(() => null);
  if (film) clips.set(`${league}_desk22:film`, new Uint8Array(film));
  if (data) clips.set(`${league}_desk22`, new Uint8Array(data));
}
const route = await api.workspaceApi(db, sources, origin, session, clips);
const code = crypto.randomUUID();
await writeFile(join(local, "access"), code, { mode: 0o600 });
createServer(async (req, res) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
    if (
      req.headers.host !== "localhost:4181" ||
      (req.headers.origin && req.headers.origin !== origin) ||
      !["none", "same-origin", undefined].includes(
        req.headers["sec-fetch-site"],
      )
    )
      return res.writeHead(403).end();
    const path = req.url;
    if (path === "/health") return res.end("ready");
    if (path === "/")
      return res
        .writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
        .end(
          '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MAX Sports · Spatial lab</title><link rel="stylesheet" href="/app.css"><div id="root"></div><script src="/app.js"></script></html>',
        );
    if (["/app.js", "/app.css"].includes(path))
      return res
        .writeHead(200, {
          "Content-Type": path.endsWith("js") ? "text/javascript" : "text/css",
        })
        .end(result.outputFiles.find((f) => f.path.endsWith(path)).contents);
    let body = "";
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 2048) return res.writeHead(413).end();
    }
    if (
      req.method === "POST" &&
      path === "/session" &&
      req.headers.origin === origin &&
      body === code
    ) {
      const id = crypto.randomUUID();
      sessions.set(id, {
        customer: "fixture",
        subject: "local-analyst",
        role: "analyst",
        entitled: true,
        limit: 240,
        session: id,
        until: Date.now() + 3600000,
      });
      return res
        .writeHead(204, {
          "Set-Cookie": `sports18=${id}; HttpOnly; SameSite=Strict; Max-Age=3600; Path=/`,
        })
        .end();
    }
    if (!/^\/(api\/sports\/|catalog$)/.test(path))
      return res.writeHead(404).end();
    const request = new Request(origin + path, {
      method: req.method,
      headers: req.headers,
      body: req.method === "POST" ? body : undefined,
    });
    if (path === "/catalog")
      return (await route(new Request(origin + "/api/sports/session", {headers:request.headers}))).ok
        ? res
            .writeHead(200, { "Content-Type": "application/json" })
            .end(JSON.stringify({ entries, sources }))
        : res.writeHead(401).end();
    const response = await route(request);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(new Uint8Array(await response.arrayBuffer()));
  } catch {
    res.writeHead(500).end("Unavailable");
  }
}).listen(4181, "127.0.0.1", () => console.log("Local sports monitor ready"));

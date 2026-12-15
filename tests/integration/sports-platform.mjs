// Standalone isolated fixture harness. Never use the fixture principal in the Portal Worker.
import { createHash } from "node:crypto";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readD1Migrations } from "@cloudflare/vitest-plugin";
import { mkdtemp, rm, writeFile, readFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { backup, restore } from "./sports-local-backup.mjs";
const origin = "http://localhost:4182",
  port = 4182,
  mode = process.argv[2],
  serve = mode === "serve";
const root = serve
  ? "/tmp/max-sports-review-local-v2"
  : await mkdtemp(join(tmpdir(), "sports-lab-"));
await mkdir(root, { recursive: true });
const migrations = await readD1Migrations("./apps/worker/d1/migrations");
const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
import {sportsApi} from './apps/worker/src/routes/sports';
import {seedPlatform} from './apps/worker/test/sports-platform.fixture';import {sportsReview} from './apps/worker/src/routes/sports-review';
export default {async fetch(req,env){if(new URL(req.url).pathname==='/initialize'){await seedPlatform(env.DB,'${origin}');return new Response('ready')}
if(req.method==='GET' && ['/api/sports/games','/api/sports/teams','/api/sports/players'].includes(new URL(req.url).pathname))return sportsApi(req,env);
return sportsReview(req,env.DB,{role:'Governor',id:'researcher'},env.FILMS)}}`,
  },
  bundle: true,
  write: false,
  platform: "neutral",
  format: "esm",
  mainFields: ["module", "main"],
  conditions: ["worker", "browser"],
  external: ["cloudflare:*", "node:*"],
});
async function start(dir) {
  const worker = new Miniflare(
    convertV4MiniflareOptions({
      resourcePersistencePath: dir,
      cf: false,
      workers: [
        {
          name: "research",
          modules: true,
          script: bundle.outputFiles[0].text,
          compatibilityDate: "2026-01-01",
          compatibilityFlags: ["nodejs_compat"],
          serviceBindings: serve
            ? {
                FILMS: async (req) => {
                  const path = new URL(req.url).pathname;
                  if (
                    !/^\/(NFL|NBA)-(baseline|opponent)\.webm$/.test(path) ||
                    req.headers.get("X-Tenant") !== "lab"
                  )
                    return new Response(null, { status: 403 });
                  const file = join(
                    process.env.SPORTS_FILM_DIR ?? join(process.env.WORKSPACE_ROOT, "output"),
                    path.slice(1),
                  );
                  const [digest, version, sequence, hash] = (
                    await readFile(file + ".receipt", "utf8")
                  )
                    .trim()
                    .split(" ");
                  if (
                    req.headers.get("X-Snapshot") !== digest ||
                    req.headers.get("X-Sequence") !== sequence ||
                    version !== "possession-replay-v1"
                  )
                    return new Response(null, { status: 409 });
                  const bytes = await readFile(file);
                  return new Response(bytes, {
                    headers: {
                      "X-Sequence": sequence,
                      "X-Tenant": "lab",
                      "Content-Type": "video/webm",
                      "Content-Length": String(bytes.length),
                      "X-Content-SHA256": hash,
                    },
                  });
                },
              }
            : {},
          d1Databases: { DB: "synthetic" },
        },
      ],
    }),
  );
  const db = await worker.getD1Database("DB");
  if (
    !(await db
      .prepare(
        "SELECT name FROM sqlite_master WHERE name='sports_review_grants'",
      )
      .first())
  ) {
    for (const m of migrations.filter((m) =>
      /^(004[2-7]|005[34567])_/.test(m.name),
    ))
      await db.batch(m.queries.map((q) => db.prepare(q)));
    const res = await worker.dispatchFetch(origin + "/initialize");
    assert.equal(res.status, 200, await res.text());
  }
  return worker;
}
const source = join(root, "source");
async function inspect(dir, seed = false) {
  const worker = await start(dir);
  try {
    const call = async (path, data) => {
      const r = await worker.dispatchFetch(origin + "/" + path, {
        headers: { Origin: origin },
        ...(data ? { method: "POST", body: JSON.stringify(data) } : {}),
      });
      const text = await r.text();
      assert.equal(r.status, 200, text.slice(0, 150));
      return JSON.parse(text);
    };
    const results = [];
    for (const grant of (await call("catalog")).grants) {
      const query = `?tenant=lab&grant=${grant.id}&snapshot=${grant.snapshot}`;
      const { game } = await call("review" + query);
      if (seed)
        await call("save" + query, {
          name: game.league,
          digest: game.digest,
          state: { seed: 123, branch: "baseline", questions: ["pressure"] },
        });
      const { saved } = await call("review" + query);
      assert.equal(saved.length, 1);
      assert.equal(saved[0].digest, game.digest);
      results.push({ game, saved });
    }
    return results;
  } finally {
    await worker.dispose();
  }
}
if (!serve) {
  try {
    const initial = await inspect(source, true);
    assert.equal(initial.length, 4);
    assert.deepEqual(await inspect(source), initial);
    const archive = await backup(root, source, migrations, initial);
    const copy = await restore(root, archive, migrations, inspect);
    assert.deepEqual(await inspect(copy), initial);
    console.log(
      "Verified four saved investigations, reopen and cold restore",
      initial.map((x) => x.game.digest),
    );
    if (mode === "frames") {
      const sim = await build({
        entryPoints: ["services/sports-data/twin.ts"],
        bundle: true,
        format: "esm",
        platform: "node",
        write: false,
      });
      const { frame, simulateSequence } = await import(
        "data:text/javascript;base64," +
          Buffer.from(sim.outputFiles[0].contents).toString("base64")
      );
      for (const { game } of initial)
        for (const branch of ["baseline", "opponent"]) {
          const seq = simulateSequence(game, 123, branch);
          if (!seq) continue;
          await writeFile(
            `/tmp/${game.league}-${branch}.identity`,
            game.digest +
              " " +
              seq.version +
              " " +
              createHash("sha256").update(JSON.stringify(seq)).digest("hex"),
          );
          const lines = [];
          for (let i = 0; i < 288; i++) {
            const f = frame(game.league, seq, i / 12);
            lines.push(
              [
                f.ball.x,
                f.ball.z,
                f.ball.height,
                ...f.actors.flatMap((p) => [p.x, p.z, p.phase, p.jump]),
              ].join(" "),
            );
          }
          await writeFile(
            `/tmp/${game.league}-${branch}.frames`,
            lines.join("\n") + "\n",
          );
        }
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
} else {
  const ui = await build({
    stdin: {
      resolveDir: process.cwd(),
      loader: "tsx",
      contents: `import {createRoot} from 'react-dom/client';import {MemoryRouter} from "react-router-dom";import GameCenter from "./apps/pages/src/pages/sports/GameCenter";createRoot(document.getElementById('root')).render(<MemoryRouter><GameCenter/></MemoryRouter>);`,
    },
    jsx: "automatic",
    define: { "import.meta.env": "{}", "process.env.NODE_ENV": '"production"' },
    bundle: true,
    write: false,
    outdir: "dist",
    minify: true,
  });
  const worker = await start(source);
  createServer(async (req, res) => {
    try {
      const path = new URL(req.url, origin).pathname;
      if (path === "/") {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        return res.end(
          '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><title>MAX-SPORTS · Investigation</title><style>body{margin:0}</style><link rel="stylesheet" href="/app.css"><small>Synthetic catalog · isolated local research</small><div id="root"></div><script src="/app.js"></script>',
        );
      }
      if (["/app.js", "/app.css"].includes(path)) {
        res.setHeader(
          "Content-Type",
          path.endsWith("js") ? "text/javascript" : "text/css",
        );
        return res.end(
          ui.outputFiles.find((f) => f.path.endsWith(path.slice(-3))).contents,
        );
      }
      if (
        !/^\/api\/sports\/(games|teams|players|research\/(catalog|review|monitor|save|film))$/.test(path) ||
        (req.headers.origin && req.headers.origin !== origin)
      ) {
        res.writeHead(403);
        return res.end();
      }
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 32768) throw Error("size");
      }
      const r = await worker.dispatchFetch(origin + req.url, {
        method: req.method,
        headers: { Origin: origin, ...(req.headers.range && { Range: req.headers.range }) },
        body: body || undefined,
      });
      res.writeHead(r.status, {
        ...Object.fromEntries(r.headers),
        "Cache-Control": "no-store",
      });
      res.end(Buffer.from(await r.arrayBuffer()));
    } catch (e) {
      console.error(e);
      res.writeHead(500);
      res.end();
    }
  }).listen(port, "127.0.0.1");
}

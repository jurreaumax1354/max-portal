import { room } from "./sports-room-local.js";
import { localApi, type Principal } from "./sports-twin-local.js";
import type { Source } from "../../../services/sports-data/studio/workspace.js";
import { fingerprint } from "../../../services/sports-data/nfl-comparison.js";
import { qualify } from "../../../services/sports-data/twins/research.js";
import { brief } from "../../../services/sports-data/qualification/brief.js";
export async function workspaceApi(
  db: D1Database,
  sources: Source[],
  origin: string,
  resolve: (r: Request) => Principal | undefined,
  clips: ReadonlyMap<string, Uint8Array> = new Map(),
) {
  for (const sql of [
    "CREATE TABLE IF NOT EXISTS cases19 (tenant TEXT,actor TEXT,id TEXT,body TEXT,PRIMARY KEY(tenant,actor,id))",
    "CREATE TABLE IF NOT EXISTS revoked19 (id TEXT PRIMARY KEY,at INTEGER)",
    "CREATE TABLE IF NOT EXISTS audit19 (at INTEGER,actor TEXT,resource TEXT,status INTEGER)",
  ])
    await db.prepare(sql).run();
  const research = await room(db, sources, clips);
  const inherited = localApi(db, sources, origin, resolve);
  return async (req: Request) => {
    const u = new URL(req.url),
      p = resolve(req),
      now = Date.now(),
      route = u.pathname;
    const send = (data: unknown, status = 200) =>
      Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
    const actor = await fingerprint(
      p?.customer && p.subject ? [p.customer, p.subject] : ["anonymous"],
    );
    if (
      u.origin !== origin ||
      (req.headers.has("origin") && req.headers.get("origin") !== origin) ||
      !["none", null, "same-origin"].includes(req.headers.get("sec-fetch-site"))
    )
      return audit(send("Foreign origin", 403));
    if (!p?.customer || !p.subject || !p.session || !(p.until > now))
      return audit(send("Authentication required", 401));
    const session = await fingerprint([actor, p.session]);
    async function audit(res: Response) {
      await db
        .prepare("INSERT INTO audit19 VALUES(?,?,?,?)")
        .bind(now, actor, route, res.status)
        .run();
      return res;
    }
    if (
      !p.entitled ||
      !Number.isSafeInteger(p.limit) ||
      p.limit < 1 ||
      sources.some(
        (x) => !x.runtime.verified || x.runtime.storage !== "REQUEST_ONLY",
      ) ||
      !["reader", "analyst"].includes(p.role) ||
      (await db
        .prepare("SELECT 1 FROM revoked19 WHERE id=?")
        .bind(session)
        .first())
    )
      return audit(send("Denied", 403));
    if (route === "/api/sports/room" || route === "/api/sports/reel")
      return audit(await research(req, p, actor, session));
    if (route === "/api/sports/monitor-health") {
      if (
        req.method !== "GET" ||
        req.headers.get("X-Monitor-Version") !== "governor-read-v2"
      )
        return audit(send("Unsupported interface", 406));
      const source = sources.find(
        (s) => s.game.id === u.searchParams.get("game"),
      );
      if (!source) return audit(send("Unknown game", 404));
      const cut = (await qualify(source)).c.digest;
      if (
        req.headers.has("X-Monitor-Evidence") &&
        req.headers.get("X-Monitor-Evidence") !== cut
      )
        return audit(send("Stale monitor evidence", 409));
      return audit(
        send({
          evidence: cut,
          version: "governor-read-v2",
          owner: "MAX-SPORTS",
          scope: "SYNTHETIC",
          game: source.game.id,
          authorizedUntil: p.until,
          delivery: "portal-monitor-v1",
          live: false,
          capabilities: ["view", "seek"],
          health: "LOCAL_READY",
        }),
      );
    }
    if (route === "/api/sports/revoke" && req.method === "POST") {
      await db
        .prepare("INSERT OR IGNORE INTO revoked19 VALUES(?,?)")
        .bind(session, now)
        .run();
      return audit(send("Revoked"));
    }
    if (route === "/api/sports/session" && req.method === "GET")
      return send({ until: p.until });
    if (route !== "/api/sports/investigations")
      return audit(await inherited(req));
    if (req.method === "GET")
      return audit(
        send(
          (
            await db
              .prepare("SELECT body FROM cases19 WHERE tenant=? AND actor=?")
              .bind(p.customer, actor)
              .all<{ body: string }>()
          ).results.map((x) => JSON.parse(x.body)),
        ),
      );
    if (req.method !== "POST" || p.role !== "analyst")
      return audit(send("Denied", 403));
    const input = await req
      .json<{
        game: string;
        player: string;
        seed: number;
        name: string;
        digest: string;
        view?: {
          version: string;
          snapshot: string;
          simulation: string;
          investigation: string;
          periodOffset: number;
          windowIndex: number;
        };
      }>()
      .catch(() => null);
    const source = sources.find((x) => x.game.id === input?.game);
    if (
      !input ||
      !source?.runtime.verified ||
      source.runtime.storage !== "REQUEST_ONLY" ||
      ![42, 73].includes(input.seed) ||
      typeof input.name !== "string" ||
      !input.name.trim() ||
      input.name.length > 70 ||
      ![source.game.home, source.game.away].some((t) =>
        t.players.some((x) => x.id === input.player),
      )
    )
      return audit(send("Invalid investigation", 400));
    const cut = (await qualify(source)).c;
    if (input.digest !== cut.digest) return audit(send("Stale evidence", 409));
    let view: typeof input.view;
    if (input.view !== undefined) {
      const v = input.view;
      if (
        !v ||
        v.version !== "investigation-view-v1" ||
        input.seed !== 42 ||
        !Number.isSafeInteger(v.periodOffset) ||
        !Number.isSafeInteger(v.windowIndex)
      )
        return audit(send("Invalid investigation view", 400));
      const current = await brief(source);
      if (
        v.snapshot !== current.id ||
        v.simulation !== current.simulation.digest ||
        v.investigation !== current.investigation.id ||
        !current.simulation.paired.some(
          (step) => step.offset === v.periodOffset,
        ) ||
        v.windowIndex < 0 ||
        v.windowIndex >= current.investigation.windows.length
      )
        return audit(send("Stale investigation view", 409));
      view = {
        version: v.version,
        snapshot: v.snapshot,
        simulation: v.simulation,
        investigation: v.investigation,
        periodOffset: v.periodOffset,
        windowIndex: v.windowIndex,
      };
    }
    const body = {
      version: view ? "case-v2" : "case-v1",
      game: source.game.id,
      name: input.name.trim(),
      player: input.player,
      seed: input.seed,
      cutoff: cut.cutoff,
      digest: cut.digest,
      ...(view ? { view } : {}),
    };
    const id = await fingerprint(body);
    const result = await db
      .prepare(
        "INSERT OR IGNORE INTO cases19 SELECT ?,?,?,? WHERE (SELECT count(*) FROM cases19 WHERE tenant=?) < ?",
      )
      .bind(p.customer, actor, id, JSON.stringify(body), p.customer, p.limit)
      .run();
    return audit(
      result.meta.changes
        ? send(body, 201)
        : send("Duplicate or limit reached", 409),
    );
  };
}

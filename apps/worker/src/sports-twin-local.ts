// Local harness only. No production router registration or hosted migration.
import type { Source } from "../../../services/sports-data/studio/workspace.js";
import { openGame } from "../../../services/sports-data/studio/workspace.js";
import { qualify } from "../../../services/sports-data/twins/research.js";
import { catalog, twin } from "../../../services/sports-data/twins/model.js";
import { fingerprint } from "../../../services/sports-data/nfl-comparison.js";
import { candidate } from "../../../services/sports-data/twins/validation.js";
import { researchDesk } from "../../../services/sports-orchestrator/research.js";
export async function provision(db: D1Database) {
  for (const sql of [
    "CREATE TABLE IF NOT EXISTS journals (id TEXT, revision INTEGER, data TEXT, forecast TEXT, PRIMARY KEY(id,revision))",
    "CREATE TABLE IF NOT EXISTS receipts (token TEXT PRIMARY KEY, customer TEXT, subject TEXT, action TEXT, resource TEXT, digest TEXT, issued INTEGER, expires INTEGER)",
  ])
    await db.prepare(sql).run();
}
export async function ingest(db: D1Database, s: Source) {
  const key = s.game.id;
  const row = await db
    .prepare("SELECT * FROM journals WHERE id=? ORDER BY revision DESC LIMIT 1")
    .bind(key)
    .first<{ revision: number; data: string }>();
  const old: Source | undefined = row && JSON.parse(row.data);
  const next = structuredClone(s);
  if (old) {
    const identity = (v: Source) => [
      v.archive.namespace,
      v.game.start,
      v.game.sport,
      ...[v.game.home, v.game.away].map((t) => [
        t.id,
        t.players.map((p) => p.id).sort(),
      ]),
    ];
    if (
      (await fingerprint(identity(old))) !== (await fingerprint(identity(s))) ||
      s.cutoff < old.cutoff
    )
      throw Error("Canonical identity or clock conflict");
    function merge<T>(a: T[], b: T[]) {
      return [
        ...new Map([...a, ...b].map((x) => [JSON.stringify(x), x])).values(),
      ];
    }
    next.archive.packets = merge(old.archive.packets, s.archive.packets);
    next.events = merge(old.events, s.events);
    next.trials = merge(old.trials, s.trials);
    for (const side of ["home", "away"] as const)
      for (const p of next.game[side].players)
        p.bulletins = merge(
          old.game[side].players.find((x) => x.id === p.id)!.bulletins,
          p.bulletins,
        );
  }
  const q = await qualify(next);
  if (
    q.c.excluded.some((x) => x.reason === "later than cutoff") ||
    next.events.some((x) => x.observed > s.cutoff)
  )
    throw Error("Future journal entry");
  const v = await openGame(next, 42, "all");
  const forecast = await candidate(next, 42);
  const data = JSON.stringify(next);
  const write = await db
    .prepare("INSERT OR IGNORE INTO journals VALUES(?,?,?,?)")
    .bind(key, (row?.revision ?? 0) + 1, data, JSON.stringify(forecast))
    .run();
  if (!write.meta.changes) throw Error("Retry concurrent capture");
  return {
    source: next,
    forecast,
    ready: q.ready,
    ageHours: q.c.ageHours,
    health: v.tape?.health ?? "EMPTY",
    pending: v.tape?.pending ?? [],
    index: v.tape?.states.map((x) => ({
      event: x.id,
      seq: x.seq,
      seconds: x.seconds,
      classification: x.seconds === null ? "UNREVIEWED" : "REVIEWED_FIXTURE",
    })),
    lastObserved: v.tape?.states.at(-1)?.observed ?? null,
  };
}
export type Principal = {
  customer: string;
  subject: string;
  session: string;
  entitled: boolean;
  limit: number;
  until: number;
  role: "reader" | "analyst";
};
const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
};
export function localApi(
  db: D1Database,
  sources: Source[],
  origin: string,
  resolve: (request: Request) => Principal | undefined,
  now = Date.now,
) {
  return async (req: Request) => {
    const u = new URL(req.url),
      t = now(),
      actor = resolve(req);
    const send = (data: unknown, status = 200) =>
      Response.json(data, { status, headers });
    if (
      u.origin !== origin ||
      (req.headers.has("Origin") && req.headers.get("Origin") !== origin) ||
      !["same-origin", "none", null].includes(req.headers.get("Sec-Fetch-Site"))
    )
      return send("Foreign origin", 403);
    if (
      !actor?.session ||
      !actor.subject ||
      !actor.customer ||
      !(actor.until > t)
    )
      return send("Authentication required", 401);
    if (
      !actor.entitled ||
      !["reader", "analyst"].includes(actor.role) ||
      !Number.isSafeInteger(actor.limit) ||
      actor.limit < 1
    )
      return send("Denied", 403);
    const m = /^\/api\/sports\/digital-twins\/([\w~-]+)\/(monitor|view)$/.exec(
      u.pathname,
    );
    const command =
      u.pathname === "/api/sports/research" && req.method === "POST";
    if (!command && (!m || req.method !== "GET"))
      return send("Unknown endpoint", 404);
    const id = m?.[1],
      source = sources.find((s) =>
        command
          ? s.game.id === u.searchParams.get("game")
          : catalog(s).some((x) => x.id === id),
      );
    if (!source) return send("Unknown resource", 404);
    if (!source.runtime.verified || source.runtime.storage !== "REQUEST_ONLY")
      return send("Unverified ICV", 403);
    const subject = await fingerprint([actor.subject, actor.session]),
      token = crypto.randomUUID(),
      expires = Math.min(t + 120000, actor.until);
    async function reserve(action: string, resource: string, digest: string) {
      const result = await db
        .prepare(
          "INSERT INTO receipts SELECT ?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM receipts WHERE customer=? AND issued>?) < ?",
        )
        .bind(
          token,
          actor!.customer,
          subject,
          action,
          resource,
          digest,
          t,
          expires,
          actor!.customer,
          t - 3600000,
          actor!.limit,
        )
        .run();
      return !!result.meta.changes;
    }
    if (command) {
      const r = researchDesk({ ...actor, workspace: actor.customer }).route(
        actor.customer,
        await req.text(),
        source.game.id,
      );
      if (r.result !== "READ_ONLY") return send(r, 403);
      return (await reserve(r.command, source.game.id, await fingerprint(r)))
        ? send({ ...r, receipt: token })
        : send("Quota reached", 429);
    }
    const seed = u.searchParams.get("seed") ?? "42";
    if (!["42", "73"].includes(seed)) return send("Unsupported scenario", 400);
    const resource = id + ":" + seed;
    if (m![2] === "view") {
      const row = await db
        .prepare(
          "SELECT digest,expires FROM receipts WHERE token=? AND customer=? AND subject=? AND resource=? AND action='monitor'",
        )
        .bind(
          u.searchParams.get("grant") ?? "",
          actor.customer,
          subject,
          resource,
        )
        .first<{ digest: string; expires: number }>();
      if (!row) return send("Denied", 403);
      if (row.expires <= t) return send("Expired", 410);
      const state = await twin(source, id!, Number(seed));
      return state.digest === row.digest
        ? send(state)
        : send("State changed", 409);
    }
    const state = await twin(source, id!, Number(seed));
    if (!state.states.length) return send("Unavailable", 503);
    if (!(await reserve("monitor", resource, state.digest)))
      return send("Quota reached", 429);
    return send({
      version: "portal-monitor-v1",
      owner: "MAX-SPORTS",
      identity: state.identity,
      issued: t,
      expires,
      health: state.health,
      clock: state.clock,
      cutoff: state.cutoff,
      provenance: state.provenance,
      digest: state.digest,
      playback: ["play", "pause", "seek", ...state.cameras],
      url: `/api/sports/digital-twins/${id}/view?seed=${seed}&grant=${token}`,
    });
  };
}

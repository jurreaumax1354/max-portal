import { simulateSequence } from "../../../../services/sports-data/twin.js";
import { investigation } from "../sports-investigation.js";
import { sha256 } from "../access.js";
import { canonical } from "../sports-pregame.js";
export async function sportsReview(
  request: Request,
  db: D1Database,
  actor: { id: string; role: string } | null,
  library?: Pick<Fetcher, "fetch">,
) {
  const url = new URL(request.url),
    action = url.pathname.split("/").pop()!,
    grant = url.searchParams.get("grant"),
    tenant = url.searchParams.get("tenant");
  const reply = async (body: unknown, status = 200) => {
    await db
      .prepare(
        "INSERT INTO sports_review_audit(actor,grant_id,action,status) VALUES(?,?,?,?)",
      )
      .bind(actor?.id ?? "anonymous", grant, action, status)
      .run();
    return Response.json(body, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  };
  if (!actor) return reply({ error: "Authentication required" }, 401);
  if (actor.role !== "Governor")
    return reply({ error: "Governor access required" }, 403);
  const origin = request.headers.get("Origin") ?? url.origin;
  const grants = (
    await db
      .prepare(
        `SELECT g.id,g.tenant,g.snapshot,g.monitor,g.expires,s.game,s.cutoff FROM sports_review_grants g JOIN sports_matchup_snapshots s ON s.id=g.snapshot WHERE subject=? AND origin=? AND revoked=0 AND expires>? ORDER BY s.cutoff DESC,g.id LIMIT 101`,
      )
      .bind(actor.id, origin, Date.now())
      .all<{
        id: string;
        tenant: string;
        snapshot: string;
        monitor: number;
        expires: number;
        game: string;
        cutoff: string;
      }>()
  ).results;
  if (action === "catalog" && request.method === "GET")
    return reply({ grants: grants.slice(0, 100), more: grants.length > 100 });
  const g = grants.find((x) => x.tenant === tenant && x.id === grant);
  if (!g)
    return reply({ error: "Entitlement unavailable, expired or revoked" }, 403);
  if (url.searchParams.get("snapshot") !== g.snapshot)
    return reply({ error: "Stale snapshot" }, 409);
  if (["monitor", "film"].includes(action) && !g.monitor)
    return reply({ error: "Monitor unavailable" }, 403);
  const game = await investigation(db, g.snapshot);
  if (action === "monitor" && request.method === "GET")
    return reply({
      filmAvailable: !!library,
      protocol: "max-sports-monitor-v1",
      owner: "MAX-SPORTS",
      health:
        game.synthetic &&
        game.exposures.length &&
        game.panels.every((p) => p.ci !== null)
          ? "research"
          : "unavailable",
      snapshot: g.snapshot,
      digest: game.digest,
      expires: g.expires,
      tenant: g.tenant,
    });
  // The caller cannot provide an upstream address or grant itself playback rights.
  if (action === "film" && request.method === "GET") {
    const branch = url.searchParams.get("branch");
    if (!library || !game.synthetic)
      return reply({ error: "Film unavailable" }, 404);
    if (
      game.digest !== url.searchParams.get("digest") ||
      (branch !== "baseline" && branch !== "opponent")
    )
      return reply({ error: "Stale edition" }, 409);
    const sequence = simulateSequence(game, 123, branch);
    if (!sequence) return reply({ error: "Insufficient evidence" }, 409);
    const identity = await sha256(JSON.stringify(sequence));
    const film = await library.fetch(
      `https://twin.internal/${game.league}-${branch}.webm`,
      {
        headers: {
          "X-Sequence": identity,
          "X-Tenant": g.tenant,
          "X-Snapshot": game.digest,
        },
        redirect: "manual",
      },
    );
    const length = Number(film.headers.get("Content-Length"));
    if (
      !film.ok ||
      length <= 0 ||
      length > 4000000 ||
      !Number.isSafeInteger(length) ||
      film.headers.get("X-Sequence") !== identity ||
      film.headers.get("X-Tenant") !== g.tenant ||
      film.headers.get("Content-Type") !== "video/webm"
    )
      return reply({ error: "Unqualified film" }, 409);
    const bytes = await film.arrayBuffer();
    const hash = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
      (n) => n.toString(16).padStart(2, "0"),
    ).join("");
    if (
      bytes.byteLength !== length ||
      hash !== film.headers.get("X-Content-SHA256")
    )
      return reply({ error: "Damaged film" }, 409);
    if (
      !(await db
        .prepare(
          "SELECT id FROM sports_review_grants WHERE id=? AND monitor=1 AND revoked=0 AND expires>?",
        )
        .bind(g.id, Date.now())
        .first())
    )
      return reply({ error: "Grant expired or revoked" }, 403);
    // Validate the full edition and recheck the grant before serving any slice.
    const headers = new Headers({
      "Cache-Control": "private, no-store",
      "Content-Type": "video/webm",
      "Accept-Ranges": "bytes",
      "X-Sequence": identity,
    });
    const range = request.headers.get("Range");
    let start = 0,
      end = length - 1;
    if (range !== null) {
      const parts = /^bytes=(\d*)-(\d*)$/i.exec(range);
      const first = parts?.[1],
        last = parts?.[2];
      start = first ? Number(first) : Math.max(0, length - Number(last));
      if (first && last) end = Math.min(end, Number(last));
      if ((!first && !last) || start > end) {
        const error = await reply({ error: "Unsatisfiable film range" }, 416);
        error.headers.set("Content-Range", `bytes */${length}`);
        return error;
      }
      headers.set("Content-Range", `bytes ${start}-${end}/${length}`);
    }
    const status = range === null ? 200 : 206;
    await reply({ sequence: identity }, status);
    return new Response(bytes.slice(start, end + 1), { status, headers });
  }
  if (action === "review" && request.method === "GET") {
    const saved = (
      await db
        .prepare(
          "SELECT id,name,state,digest FROM sports_investigations WHERE grant_id=? ORDER BY rowid DESC LIMIT 30",
        )
        .bind(g.id)
        .all()
    ).results;
    return reply({ game, saved });
  }
  if (action === "save" && request.method === "POST") {
    if (!request.headers.has("Origin"))
      return reply({ error: "Origin required" }, 403);
    const text = await request.text();
    if (new TextEncoder().encode(text).length > 32768)
      return reply({ error: "Investigation too large" }, 413);
    const input = await Promise.resolve()
      .then(() => JSON.parse(text))
      .catch(() => null);
    if (
      !input ||
      input.digest !== game.digest ||
      typeof input.name !== "string" ||
      !input.name.trim() ||
      input.name.length > 100 ||
      !input.state
    )
      return reply({ error: "Invalid or stale investigation" }, 400);
    const {
      seed,
      branch,
      clock = 0,
      camera = "Tactical",
      player = "",
      omit = "",
      questions,
    } = input.state;
    const member = (id: unknown) =>
      id === "" ||
      (typeof id === "string" &&
        game.facts.some((f) => f.category === "roster" && f.player === id));
    if (
      !Number.isSafeInteger(seed) ||
      seed < 1 ||
      seed > 2147483647 ||
      !["baseline", "opponent"].includes(branch) ||
      !Number.isFinite(clock) ||
      clock < 0 ||
      clock > 24 ||
      !["Tactical", "Broadcast", "Follow", "End zone", "Native film"].includes(
        camera,
      ) ||
      !member(player) ||
      !member(omit) ||
      !Array.isArray(questions) ||
      questions.some((q) => typeof q !== "string" || q.length > 240)
    )
      return reply({ error: "Invalid replay settings" }, 400);
    const state = canonical({
        seed,
        branch,
        clock,
        camera,
        player,
        omit,
        questions,
      }),
      id = await sha256(canonical([g.id, input.name, game.digest, state]));
    await db
      .prepare(
        `INSERT INTO sports_investigations(id,grant_id,name,digest,state) SELECT ?,id,?,?,? FROM sports_review_grants WHERE id=? AND revoked=0 AND expires>? ON CONFLICT(id) DO NOTHING`,
      )
      .bind(id, input.name, game.digest, state, g.id, Date.now())
      .run();
    if (
      !(await db
        .prepare("SELECT id FROM sports_investigations WHERE id=?")
        .bind(id)
        .first())
    )
      return reply({ error: "Grant expired" }, 403);
    return reply({ id });
  }
  return reply({ error: "Unsupported operation" }, 405);
}

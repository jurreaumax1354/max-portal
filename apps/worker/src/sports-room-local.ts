import {
  brief,
  answer,
} from "../../../services/sports-data/qualification/brief.js";
import type { Source } from "../../../services/sports-data/studio/workspace.js";
import type { Principal } from "./sports-twin-local.js";

// Only original local simulation captures. A changed source requires fresh review.
const films = new Map([
  [
    "nfl_desk22",
    "0999b6d58b867019d6f027153d4a7498e6473acc2e226961658bda281d771c60",
  ],
  [
    "nba_desk22",
    "efc2266916398cdf1de7bbd56e94d8011933a47140de8092c6f6ae92a8e0761c",
  ],
]);
const reels = new Map([
  [
    "nfl_desk22",
    {
      cut: "4ecb3bafc6ce844dc0930e40e703ff93c45eb5c6b154c1c30b342bdbda27d044",
      hash: "6cd710a0fb9f5fa0e45533331e935429e2859b25804967dc34f278fc2e5e72e4",
    },
  ],
  [
    "nba_desk22",
    {
      cut: "e2f2d5743c62ed2b079d1ab1face891966a18fc976a353a4206b66c31ee05e5b",
      hash: "0f0fd40d2bc05298abfc4adbeca270b29c8c0ac13fa029de57256a4ed17ea88d",
    },
  ],
]);
export function playback(bytes: Uint8Array, range: string | null) {
  const match = range?.match(/^bytes=(\d+)-(\d*)$/),
    start = Number(match?.[1] ?? 0),
    end = match?.[2]
      ? Math.min(Number(match[2]), bytes.length - 1)
      : bytes.length - 1;
  if (range && (!match || start > end))
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${bytes.length}` },
    });
  return new Response(bytes.slice(start, end + 1), {
    status: match ? 206 : 200,
    headers: {
      "Content-Type": "video/webm",
      "Cache-Control": "private, no-store",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Accept-Ranges": "bytes",
      "Content-Length": String(end - start + 1),
      ...(match
        ? { "Content-Range": `bytes ${start}-${end}/${bytes.length}` }
        : {}),
    },
  });
}
export async function room(
  db: D1Database,
  sources: Source[],
  clips: ReadonlyMap<string, Uint8Array>,
) {
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS room20 (seq INTEGER PRIMARY KEY,actor TEXT,session TEXT,game TEXT,body TEXT)",
    )
    .run();
  const cache = new Map<string, ReturnType<typeof brief>>();
  const approved = new Map<string, Uint8Array>();
  for (const [id, data] of clips) {
    const copy = data.slice(),
      digest = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", copy)),
        (x) => x.toString(16).padStart(2, "0"),
      ).join("");
    const expected = id.endsWith(":film")
      ? films.get(id.slice(0, -5))
      : reels.get(id)?.hash;
    if (digest === expected) approved.set(id, copy);
  }
  return async (req: Request, p: Principal, actor: string, session: string) => {
    const url = new URL(req.url),
      source = sources.find((s) => s.game.id === url.searchParams.get("game"));
    const send = (body: unknown, status = 200) =>
      Response.json(body, {
        status,
        headers: { "Cache-Control": "private, no-store" },
      });
    if (!source) return send("Unknown game", 404);
    const game = source.game.id;
    if (!cache.has(game)) cache.set(game, brief(source));
    const b = await cache.get(game)!,
      clip = approved.get(game),
      rights = reels.get(game),
      available = !!clip && rights?.cut === b.source;
    const film =
      rights?.cut === b.source ? approved.get(game + ":film") : undefined;
    if (
      url.pathname === "/api/sports/reel" &&
      url.searchParams.has("edition")
    ) {
      if (
        req.method !== "GET" ||
        url.searchParams.get("edition") !== "film" ||
        !film
      )
        return send("No approved edition", 404);
      if (url.searchParams.get("snapshot") !== b.id)
        return send("Stale research", 409);
      return playback(film, req.headers.get("range"));
    }
    if (url.pathname === "/api/sports/reel" && url.searchParams.has("snapshot") &&
        url.searchParams.get("snapshot") !== b.id) return send("Stale research", 409);
    if (url.pathname === "/api/sports/reel")
      return req.method === "GET" && available && clip
        ? playback(clip, req.headers.get("range"))
        : send("No approved clip", 404);
    if (req.method === "GET") {
      const rows = await db
        .prepare(
          "SELECT body FROM room20 WHERE actor=? AND game=? ORDER BY seq DESC LIMIT 40",
        )
        .bind(actor, game)
        .all<{ body: string }>();
      return send({
        brief: b,
        film: film ? films.get(game) : null,
        clip: available ? rights?.hash : null,
        history: rows.results.reverse().map((r) => JSON.parse(r.body)),
      });
    }
    if (req.method !== "POST" || p.role !== "analyst")
      return send("Read only", 403);
    const input = await req
      .json<{ text: string; player: string; id: string }>()
      .catch(() => null);
    if (
      !input ||
      typeof input.text !== "string" ||
      !input.text.trim() ||
      input.text.length > 240 ||
      !b.players.some((x) => x.id === input.player)
    )
      return send("Invalid question", 400);
    if (input.id !== b.id) return send("Stale research", 409);
    const entry = {
      question: input.text.trim(),
      player: input.player,
      reply: answer(b, input.player, input.text),
      id: b.id,
      at: Date.now(),
    };
    const result = await db
      .prepare(
        "INSERT INTO room20(actor,session,game,body) SELECT ?,?,?,? WHERE (SELECT count(*) FROM room20 WHERE session=?) < ?",
      )
      .bind(actor, session, game, JSON.stringify(entry), session, p.limit)
      .run();
    return result.meta.changes
      ? send(entry)
      : send("Question limit reached", 429);
  };
}

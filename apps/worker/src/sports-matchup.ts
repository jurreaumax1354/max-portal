/** Private, offline extension of the WP005 evidence contract. No ingestion or prediction route. */
import { canonical } from "./sports-pregame.js";
import { byteLimits, measureJson } from "./sports-bytes.js";
import { sha256 } from "./access.js";
import type { SportsDataBundle } from "../../../services/sports-data/types.js";
import type { SicmDimensions } from "../../../services/sports-data/sicm.js";

type Source = {
  provider: string;
  event: string;
  reference: string;
  published: string | null;
  observed: string | null;
  ingested: string;
  raw: unknown;
};
type Catalog = Pick<
  SportsDataBundle["games"][number],
  "leagueId" | "homeTeamId" | "awayTeamId" | "season" | "gameDate"
>;
export type EventInput = Source &
  Catalog & {
    phase: string;
    round: string;
    leg: string;
    neutral: boolean;
    venue: string | null;
    status: "scheduled" | "postponed";
  };
type Method =
  | "catalog"
  | "established"
  | "deterministic"
  | "candidate"
  | "conflict"
  | "unresolved";
type Binding = { game: string | null; method: Method; candidates: string[] };
type EventBody = Binding & {
  source: Omit<EventInput, "raw">;
  fingerprint: string;
};
type Row = { id: string; body: string };
const hash = (value: unknown) => sha256(canonical(value));
function utc(s: string) {
  return Number.isFinite(Date.parse(s)) && new Date(s).toISOString() === s;
}
function required(...fields: string[]) {
  if (fields.some((s) => typeof s !== "string" || !s.trim() || s.length > 256))
    throw Error("Missing or invalid reference");
}
async function normalize<T extends Source>(input: T) {
  measureJson("snapshot", input);
  const { raw, ...source } = JSON.parse(canonical(input)) as T;
  required(source.provider, source.event, source.reference);
  if (!utc(source.ingested) || raw == null) throw Error("Invalid ingestion");
  measureJson("evidence", raw);
  return { source, fingerprint: await hash(raw) };
}
async function checked<T>(row: Row): Promise<T> {
  if (!row || (await sha256(row.body)) !== row.id)
    throw Error("Missing reference or fingerprint mismatch");
  const data = JSON.parse(row.body);
  measureJson("snapshot", data);
  return data;
}
async function put(
  db: D1Database,
  table: string,
  fields: Record<string, string | null>,
  value: unknown,
) {
  measureJson("snapshot", value);
  const body = canonical(value),
    id = await sha256(body);
  const columns = Object.keys(fields);
  await db
    .prepare(
      `INSERT INTO ${table}(id,body,${columns.join(",")}) SELECT ?,?,${columns.map(() => "?").join(",")} WHERE NOT EXISTS(SELECT 1 FROM ${table} WHERE id=?)`,
    )
    .bind(id, body, ...Object.values(fields), id)
    .run();
  const saved = await db
    .prepare(`SELECT body FROM ${table} WHERE id=?`)
    .bind(id)
    .first("body");
  if (saved !== body) throw Error("Fingerprint mismatch");
  return id;
}
// Only enrollment uses the mutable catalog. Subsequent resolutions compare frozen anchors.
export async function mapEvent(
  db: D1Database,
  input: EventInput,
  anchor?: string,
) {
  const normalized = await normalize(input),
    s = normalized.source;
  const {
    provider,
    event,
    observed,
    leagueId,
    season,
    homeTeamId,
    awayTeamId,
    gameDate,
    phase,
    round,
    leg,
    neutral,
    venue,
  } = s;
  required(leagueId, homeTeamId, awayTeamId, phase, round, leg);
  if (venue !== null) required(venue);
  if (
    !["league_nfl", "league_nba", "league_mlb", "league_nhl"].includes(
      leagueId,
    ) ||
    !Number.isInteger(season) ||
    homeTeamId === awayTeamId ||
    !utc(gameDate) ||
    !observed ||
    !utc(observed) ||
    observed > s.ingested ||
    typeof neutral !== "boolean" ||
    !["scheduled", "postponed"].includes(s.status)
  )
    throw Error("Invalid schedule");
  if (measureJson("snapshot", s) > 8192) throw Error("Schedule byte limit");
  const identity = {
    leagueId,
    season,
    homeTeamId,
    awayTeamId,
    phase,
    round,
    leg,
    neutral,
  };
  const slot = await hash({ ...identity, gameDate });
  const existing = await db
    .prepare(
      `SELECT id,body FROM sports_event_log WHERE provider=? AND event=? AND method IN ('catalog','deterministic')`,
    )
    .bind(provider, event)
    .first<Row>();
  let binding: Binding;
  if (existing) {
    const prior = await checked<EventBody>(existing),
      p = prior.source;
    const collision =
      p.gameDate !== gameDate &&
      (await db
        .prepare(
          "SELECT 1 FROM sports_event_log WHERE slot=? AND game<>? LIMIT 1",
        )
        .bind(slot, prior.game)
        .first());
    const conflict =
      collision ||
      (anchor !== undefined && anchor !== prior.game) ||
      Object.entries(identity).some(([k, v]) => p[k as keyof typeof p] !== v);
    if (
      !conflict &&
      canonical(normalized) ===
        canonical({ source: p, fingerprint: prior.fingerprint })
    )
      return { id: existing.id, ...prior };
    binding = conflict
      ? { method: "conflict", game: null, candidates: [prior.game!] }
      : { method: "established", game: prior.game, candidates: [] };
  } else {
    const matches = (
      await db
        .prepare(
          `SELECT id,body FROM sports_event_log WHERE method='catalog' AND json_extract(body,'$.source.leagueId')=? AND json_extract(body,'$.source.season')=? AND json_extract(body,'$.source.homeTeamId')=? AND json_extract(body,'$.source.awayTeamId')=? ORDER BY game LIMIT 33`,
        )
        .bind(leagueId, season, homeTeamId, awayTeamId)
        .all<Row>()
    ).results;
    if (matches.length > 32) throw Error("Candidate limit");
    const anchors = await Promise.all(
      matches.map((r) => checked<EventBody>(r)),
    );
    const candidates = anchors.map((a) => a.game!);
    const exact = anchors.filter(
      ({ source: p }) =>
        Object.entries(identity).every(
          ([k, v]) => p[k as keyof typeof p] === v,
        ) && p.gameDate === gameDate,
    );
    if (anchor !== undefined) {
      required(anchor);
      const found = await db
        .prepare(
          `SELECT id FROM sports_games WHERE id=? AND league_id=? AND season=? AND home_team_id=? AND away_team_id=? AND game_date=?`,
        )
        .bind(anchor, leagueId, season, homeTeamId, awayTeamId, gameDate)
        .first();
      binding =
        !found || candidates.includes(anchor) || exact.length > 0
          ? { method: "conflict", game: null, candidates }
          : { method: "catalog", game: anchor, candidates: [] };
    } else if (
      exact.length === 1 &&
      exact[0].source.venue === venue &&
      s.status === "scheduled" &&
      exact[0].source.status === "scheduled" &&
      !(await db
        .prepare(
          `SELECT 1 FROM sports_event_log WHERE game=? AND (slot<>? OR json_extract(body,'$.source.status')<>'scheduled' OR json_extract(body,'$.source.venue') IS NOT ?) LIMIT 1`,
        )
        .bind(exact[0].game, slot, venue)
        .first()) &&
      exact[0].source.provider !== provider &&
      !(await db
        .prepare(
          `SELECT 1 FROM sports_event_log WHERE provider=? AND game=? LIMIT 1`,
        )
        .bind(provider, exact[0].game)
        .first()) &&
      (!neutral || venue !== null)
    ) {
      binding = {
        method: "deterministic",
        game: exact[0].game,
        candidates: [],
      };
    } else
      binding = {
        method: candidates.length ? "candidate" : "unresolved",
        game: null,
        candidates,
      };
  }
  const body = { ...normalized, ...binding };
  const id = await put(
    db,
    "sports_event_log",
    {
      provider,
      event,
      observed,
      slot,
      game: binding.game,
      method: binding.method,
    },
    body,
  );
  return { id, ...body };
}
export type ObservationInput = Source & {
  game: string;
  receipt: string;
  team: string;
  player: string | null;
  category:
    | "team"
    | "affiliation"
    | "roster"
    | "injury"
    | "lineup"
    | "availability"
    | "stat"
    | "form";
  field: string;
  quality:
    | "confirmed"
    | "reported"
    | "projected"
    | "derived"
    | "missing"
    | "conflicting";
  value: unknown;
  validFrom: string | null;
  validUntil: string | null;
};
type Observation = {
  source: Omit<ObservationInput, "raw">;
  fingerprint: string;
  version: "observation-v1";
};
export async function observe(db: D1Database, input: ObservationInput) {
  const normalized = await normalize(input),
    s = normalized.source;
  required(s.team, s.field, s.game, s.receipt);
  if (s.player !== null) required(s.player);
  measureJson("evidence", s.value);
  const row = await db
    .prepare("SELECT id,body FROM sports_event_log WHERE id=? AND game=?")
    .bind(s.receipt, s.game)
    .first<Row>();
  if (!row) throw Error("Missing event reference");
  const { source: p } = await checked<EventBody>(row);
  if (
    p.provider !== s.provider ||
    p.event !== s.event ||
    ![p.homeTeamId, p.awayTeamId].includes(s.team) ||
    p.ingested > s.ingested
  )
    throw Error("Identity conflict");
  return put(
    db,
    "sports_matchup_observations",
    { game: s.game, receipt: s.receipt },
    { ...normalized, version: "observation-v1" },
  );
}
function timing(s: Omit<Source, "raw">, cutoff: string) {
  if (!s.published || !s.observed) return "unknown-time";
  if (
    ![s.published, s.observed, s.ingested].every(utc) ||
    s.published > s.observed ||
    s.observed > s.ingested
  )
    return "contradictory-time";
  if (s.published > cutoff) return "published-late";
  if (s.observed > cutoff) return "observed-late";
  if (s.ingested > cutoff) return "ingested-late";
  return null;
}
function exclude(s: Observation["source"], cutoff: string) {
  const issue = timing(s, cutoff);
  if (issue) return issue;
  if (
    (s.validFrom !== null && !utc(s.validFrom)) ||
    (s.validUntil !== null && !utc(s.validUntil)) ||
    (s.validFrom && s.validUntil && s.validFrom >= s.validUntil)
  )
    return "invalid-window";
  if (s.validFrom && s.validFrom > cutoff) return "future";
  if (s.validUntil && s.validUntil <= cutoff) return "expired";
  if (s.quality === "conflicting") return "conflicting";
  if (
    !["confirmed", "reported", "projected", "derived"].includes(s.quality) ||
    s.value == null ||
    s.value === ""
  )
    return "missing";
  return null;
}
type Policy = "as-of-v1" | "confirmed-only-v1";
// One statement fixes the read boundary. Bound rows AND combined bytes before returning bodies to JS.
export async function freezeMatchup(
  db: D1Database,
  game: string,
  cutoff: string,
  policy: Policy = "as-of-v1",
) {
  required(game);
  if (!utc(cutoff) || !["as-of-v1", "confirmed-only-v1"].includes(policy))
    throw Error("Invalid cutoff or policy");
  const rows = (
    await db
      .prepare(
        `WITH sources AS (
 SELECT id,body,'event' AS kind FROM sports_event_log WHERE game=?1 UNION ALL
 SELECT id,body,'observation' FROM sports_matchup_observations WHERE game=?1 LIMIT 257)
 SELECT id,kind,CASE WHEN sum(length(CAST(body AS BLOB))) OVER ()<=${byteLimits.dependencies} THEN body END AS body FROM sources ORDER BY id`,
      )
      .bind(game)
      .all<Row & { kind: string }>()
  ).results;
  if (rows.length > 256 || rows.some((r) => !r.body))
    throw Error("Dependency limit");
  measureJson("dependencies", rows);
  const events = new Map<string, EventBody>();
  const observations = new Map<string, Observation>();
  for (const r of rows) {
    if (r.kind === "event") events.set(r.id, await checked<EventBody>(r));
    else observations.set(r.id, await checked<Observation>(r));
  }
  const anchor = [...events.values()].find((e) => e.method === "catalog");
  if (!anchor || timing(anchor.source, cutoff))
    throw Error("No known schedule");
  const authority = anchor.source;
  if ([...events.values()].some((e) => e.game !== game))
    throw Error("Conflicting event game");
  const schedules = [...events]
    .filter(
      ([, e]) =>
        e.source.provider === authority.provider &&
        e.source.event === authority.event &&
        !timing(e.source, cutoff),
    )
    .sort(([, a], [, b]) =>
      b.source.published!.localeCompare(a.source.published!),
    );
  const [scheduleId, { source: schedule }] = schedules[0];
  const scheduleKey = (s: EventBody["source"]) =>
    canonical([s.gameDate, s.status, s.venue]);
  if (
    schedule.status !== "scheduled" ||
    cutoff >= schedule.gameDate ||
    schedules.some(
      ([, e]) =>
        e.source.published === schedule.published &&
        scheduleKey(e.source) !== scheduleKey(schedule),
    )
  )
    throw Error("Not an unambiguous pregame schedule");
  const excluded: { id: string; fingerprint: string; reason: string }[] = [];
  const included: (Observation & { id: string })[] = [];
  const groups = new Map<string, typeof included>();
  for (const [id, o] of observations) {
    const s = o.source,
      p = events.get(s.receipt);
    if (
      !p ||
      p.game !== game ||
      s.game !== game ||
      s.provider !== p.source.provider ||
      s.event !== p.source.event
    )
      throw Error("Missing or conflicting reference");
    const reason =
      timing(s, cutoff) ||
      timing(p.source, cutoff) ||
      (s.validFrom && utc(s.validFrom) && s.validFrom > cutoff
        ? "future"
        : null);
    if (reason) {
      excluded.push({ id, fingerprint: o.fingerprint, reason });
      continue;
    }
    const key = canonical([s.team, s.player, s.category, s.field]);
    const bucket = groups.get(key) ?? [];
    bucket.push({ id, ...o });
    groups.set(key, bucket);
  }
  for (const bucket of groups.values()) {
    const latest = bucket.filter(
      (o) =>
        !bucket.some(
          (n) =>
            n.source.provider === o.source.provider &&
            n.source.published! > o.source.published!,
        ),
    );
    // Choose revisions before quality checks. An expired or withdrawn update must
    // never make an older report from that provider current again.
    const disagreement =
      new Set(
        latest
          .filter((o) => !exclude(o.source, cutoff))
          .map((o) => canonical(o.source.value)),
      ).size > 1;
    for (const item of bucket) {
      const { id, fingerprint } = item;
      const reason =
        exclude(item.source, cutoff) ||
        (policy === "confirmed-only-v1" && item.source.quality !== "confirmed"
          ? "unconfirmed"
          : null);
      if (!latest.includes(item))
        excluded.push({ id, fingerprint, reason: "superseded" });
      else if (reason) excluded.push({ id, fingerprint, reason });
      else if (disagreement)
        excluded.push({ id, fingerprint, reason: "conflicting" });
      else included.push(item);
    }
  }
  const missing = [schedule.homeTeamId, schedule.awayTeamId].filter(
    (team) =>
      !included.some(
        ({ source: s }) =>
          s.team === team &&
          s.category === "team" &&
          s.player === null &&
          s.field === "identity" &&
          s.value === team &&
          s.quality === "confirmed",
      ),
  );
  const snapshot = {
    game,
    cutoff,
    policy,
    normalization: "matchup-v1",
    scheduleId,
    schedule,
    included,
    excluded,
    missing,
    completeness:
      missing.length || excluded.some((x) => x.reason === "conflicting")
        ? "incomplete"
        : "team-identities-only",
    decision: "abstain",
  } as const;
  const id = await put(
    db,
    "sports_matchup_snapshots",
    { game, cutoff },
    snapshot,
  );
  return { id, ...snapshot };
}
type Snapshot = Awaited<ReturnType<typeof freezeMatchup>>;
export async function readMatchup(
  db: D1Database,
  id: string,
): Promise<Snapshot> {
  const row = await db
    .prepare("SELECT id,body FROM sports_matchup_snapshots WHERE id=?")
    .bind(id)
    .first<Row>();
  if (!row) throw Error("Missing snapshot");
  const snapshot = await checked<Omit<Snapshot, "id">>(row);
  return { id, ...snapshot };
}
export function matchupInputs(
  snapshot: Snapshot,
  links: Partial<Record<keyof SicmDimensions, readonly string[]>> = {},
) {
  const { id, game, cutoff, policy, normalization } = snapshot;
  const reference = { snapshotId: id, game, cutoff, policy, normalization };
  const dimensions: Record<keyof SicmDimensions, string[]> = {
    TI: [],
    PS: [],
    FR: [],
    MG: [],
    CP: [],
    CSP: [],
  };
  const availableObservationIds = snapshot.included.map((o) => o.id);
  for (const dimension of Object.keys(dimensions) as (keyof SicmDimensions)[]) {
    const ids = links[dimension] ?? [];
    if (
      ids.length > availableObservationIds.length ||
      ids.some((key) => !availableObservationIds.includes(key))
    )
      throw Error("Unknown SICM observation");
    dimensions[dimension] = [...new Set(ids)].sort();
  }
  return {
    simulation: reference,
    prediction: { ...reference, decision: snapshot.decision },
    sicm: {
      ...reference,
      dimensions,
      availableObservationIds,
    },
  };
}

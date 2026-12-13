import { byteLimits, charge, measureJson } from "./sports-bytes.js";
/** Local synthetic D1 only. Never installed by Worker routes or the migration runner. */
import { sha256 } from "./access.js";
import { canonical } from "./sports-pregame.js";
import {
  inventory,
  reconcileInventory,
  tables,
} from "./sports-reconciliation.js";

export const algorithm = "wp006-canonical-v1/scan-v1";
const sources = tables.filter((t) => t !== "sports_accuracy_current");
export const scanSchema = [
  `CREATE TABLE scan_clock(id INTEGER PRIMARY KEY CHECK(id=1), generation INTEGER NOT NULL)`,
  `INSERT INTO scan_clock VALUES(1,0)`,
  ...sources.flatMap((table) =>
    ["INSERT", "UPDATE", "DELETE"].map(
      (op) =>
        `CREATE TRIGGER scan_${table}_${op} AFTER ${op} ON ${table} BEGIN UPDATE scan_clock SET generation=generation+1; END`,
    ),
  ),
  `CREATE TABLE scan_runs(id TEXT PRIMARY KEY, body TEXT NOT NULL, checksum TEXT NOT NULL)`,
  `CREATE TABLE scan_pages(run TEXT REFERENCES scan_runs(id), n INTEGER, records TEXT NOT NULL, hash TEXT NOT NULL,PRIMARY KEY(run,n))`,
  `CREATE TABLE scan_publications(run TEXT PRIMARY KEY REFERENCES scan_runs(id), receipt TEXT NOT NULL)`,
  ...["scan_pages", "scan_publications"].flatMap((t) =>
    ["UPDATE", "DELETE"].map(
      (op) =>
        `CREATE TRIGGER ${t}_${op} BEFORE ${op} ON ${t} BEGIN SELECT RAISE(ABORT,'Immutable scan artifact'); END`,
    ),
  ),
  `CREATE TRIGGER scan_fence BEFORE UPDATE ON scan_runs WHEN json_extract(OLD.body,'$.status') IN ('published','failed') OR
 (json_extract(NEW.body,'$.status')!='failed' AND json_extract(NEW.body,'$.boundary') IS NOT (SELECT generation FROM scan_clock WHERE id=1))
 BEGIN SELECT RAISE(ABORT,'Scan boundary changed'); END`,
];
export async function installScanFixture(db: D1Database) {
  await db.batch(scanSchema.map((sql) => db.prepare(sql)));
}
// Foreign keys exclude dangling grade, accuracy and replay roots. Reject damaged imports before scanning.
const stages = [
  ["sports_prediction_versions", "1"],
  ["sports_pregame_assessments", "prediction_version_id IS NULL"],
  [
    "sports_predictions",
    "NOT EXISTS(SELECT 1 FROM sports_prediction_versions v WHERE v.prediction_id=t.id)",
  ],
  [
    "sports_result_revisions",
    "NOT EXISTS(SELECT 1 FROM sports_prediction_versions v WHERE v.game_id=t.game_id)",
  ],
] as const;
type Report = Awaited<ReturnType<typeof reconcileInventory>>;
type Counts = Report["counts"];
type State = {
  id: string;
  algorithm: string;
  boundary: number;
  size: number;
  stage: number;
  cursor: string | null;
  pages: number;
  chain: string;
  counts: Counts;
  sampleSize: number;
  wins: number;
  status:
    | "pending"
    | "running"
    | "interrupted"
    | "completed"
    | "published"
    | "failed";
  digest?: string;
  reason?: string;
  previousToken?: string;
};
type Checkpoint = State & { checksum: string };
const clock = (db: D1Database) =>
  db
    .prepare("SELECT generation FROM scan_clock WHERE id=1")
    .first<number>("generation");
const encode = async (s: State) => {
  measureJson("checkpoint", s);
  const body = canonical(s);
  const checksum = await sha256(body);
  measureJson("checkpoint", { ...s, checksum });
  return { body, checksum };
};
export async function checkpoint(
  db: D1Database,
  id: string,
): Promise<Checkpoint> {
  const row = await db
    .prepare(
      "SELECT body,checksum FROM scan_runs WHERE id=? AND length(cast(body AS blob))<=?",
    )
    .bind(id, byteLimits.checkpoint)
    .first<{ body: string; checksum: string }>();
  if (!row || (await sha256(row.body)) !== row.checksum)
    throw Error("Missing or damaged checkpoint");
  const s: State = JSON.parse(row.body);
  measureJson("checkpoint", { ...s, checksum: row.checksum });
  if (
    s.id !== id ||
    s.algorithm !== algorithm ||
    s.stage < 0 ||
    s.stage > stages.length ||
    !Number.isInteger(s.stage) ||
    !Number.isInteger(s.size) ||
    s.size < 1 ||
    s.size > 16
  )
    throw Error("Incompatible checkpoint");
  if (s.pages) {
    const head = await db
      .prepare("SELECT hash FROM scan_pages WHERE run=? AND n=?")
      .bind(id, s.pages)
      .first("hash");
    if (head !== s.chain) throw Error("Missing or damaged page");
  }
  return { ...s, checksum: row.checksum };
}
export async function startScan(
  db: D1Database,
  size: number,
  slot?: { group: string; ordinal: number },
) {
  if (!Number.isInteger(size) || size < 1 || size > 16)
    throw Error("Invalid scan page size");
  const boundary = await clock(db);
  if (boundary === null) throw Error("Missing clock");
  if (
    await db.prepare("SELECT 1 FROM pragma_foreign_key_check LIMIT 1").first()
  )
    throw Error("Broken source references");
  const id = crypto.randomUUID();
  const s: State = {
    id,
    algorithm,
    boundary,
    size,
    stage: 0,
    cursor: null,
    pages: 0,
    chain: "",
    counts: {
      total: 0,
      complete: 0,
      legacy: 0,
      abstentions: 0,
      incomplete: 0,
      missing: 0,
      conflicts: 0,
      fingerprints: 0,
      corrected: 0,
      eligible: 0,
      blocked: 0,
      review: 0,
    },
    wins: 0,
    sampleSize: 0,
    status: "pending",
  };
  const { body, checksum } = await encode(s);
  if (slot) {
    // D1 serializes the pair: a losing recovery never allocates a spare run.
    await db.batch([
      db
        .prepare(
          `INSERT INTO scan_runs SELECT ?,?,? WHERE NOT EXISTS
        (SELECT 1 FROM scan_attempts WHERE job=? AND ordinal=?)`,
        )
        .bind(id, body, checksum, slot.group, slot.ordinal),
      db
        .prepare(
          `INSERT INTO scan_attempts SELECT ?,?,id FROM scan_runs WHERE id=?`,
        )
        .bind(slot.group, slot.ordinal, id),
    ]);
    const assigned = await db
      .prepare("SELECT run FROM scan_attempts WHERE job=? AND ordinal=?")
      .bind(slot.group, slot.ordinal)
      .first<string>("run");
    if (!assigned) throw Error("Missing retry slot");
    const run = await checkpoint(db, assigned);
    if (run.size !== size) throw Error("Retry configuration mismatch");
    return run;
  }
  await db
    .prepare("INSERT INTO scan_runs VALUES(?,?,?)")
    .bind(id, body, checksum)
    .run();
  return { ...s, checksum };
}
// Pull only this page's dependency closure. Never truncate a large history and classify it as complete.
async function classify(db: D1Database, s: State) {
  const [table, condition] = stages[s.stage];
  const keys = (
    await db
      .prepare(
        `SELECT CASE WHEN length(cast(id AS blob))<=2048 THEN id END AS root_id, CASE WHEN length(cast(game_id AS blob))<=32768 THEN game_id END AS game_id FROM ${table} t WHERE ${condition} AND id${s.cursor === null ? ">=" : ">"}? ORDER BY id LIMIT ?`,
      )
      .bind(s.cursor ?? "", s.size + 1)
      .all<{ root_id: string; game_id: string }>()
  ).results.map(({ root_id: id, game_id }) => {
    if (id === null || game_id === null) throw Error("Key byte limit exceeded");
    return { id, game_id };
  });
  const page = keys.slice(0, s.size);
  if (!page.length) return { last: true, report: null, cursor: null };
  const ids = page.map((k) => k.id),
    games = [...new Set(page.map((k) => k.game_id))];
  const game = `game_id IN (SELECT value FROM json_each(?1))`,
    key = `IN (SELECT value FROM json_each(?2))`;
  const proposals = `SELECT proposal_id FROM sports_result_revisions WHERE ${game}`;
  const filters: Record<(typeof tables)[number], string> = {
    sports_games: "id IN (SELECT value FROM json_each(?1))",
    sports_prediction_versions: s.stage === 0 ? `id ${key}` : "0",
    sports_predictions:
      s.stage === 2
        ? `id ${key}`
        : s.stage === 0
          ? `id IN (SELECT prediction_id FROM sports_prediction_versions WHERE id ${key})`
          : "0",
    sports_simulations: `id IN (SELECT simulation_id FROM sports_predictions WHERE id IN (SELECT prediction_id FROM sports_prediction_versions WHERE id ${key}))`,
    sports_pregame_assessments:
      s.stage === 0
        ? `prediction_version_id ${key}`
        : s.stage === 1
          ? `id ${key}`
          : "0",
    sports_replay_verifications: `assessment_id IN (SELECT id FROM sports_pregame_assessments WHERE prediction_version_id ${key} OR id ${key})`,
    sports_accuracy: `prediction_version_id ${key}`,
    sports_accuracy_current: `prediction_version_id ${key}`,
    sports_result_revisions: game,
    sports_grade_revisions: `result_id IN (SELECT id FROM sports_result_revisions WHERE ${game}) OR prediction_version_id ${key}`,
    bemax_command_proposals: `id IN (${proposals})`,
    bemax_command_events: `proposal_id IN (${proposals})`,
  };
  // D1 preflight: count raw text bytes without returning large rows to JS.
  // The generation predicate on the subsequent batch closes the read/write gap.
  const columns = await db.batch<{ name: string }>(
    tables.map((t) => db.prepare(`SELECT name FROM pragma_table_info('${t}')`)),
  );
  const args = [JSON.stringify(games), JSON.stringify(ids)];
  const totals = await db.batch<{ n: number; raw: number; largest: number }>(
    tables.map((t, i) => {
      const raw = columns[i].results
        .map(({ name }) => {
          if (!/^\w+$/.test(name)) throw Error("Invalid source schema");
          return `CASE WHEN typeof("${name}") IN ('text','blob') THEN length(cast("${name}" AS blob)) ELSE 0 END`;
        })
        .join("+");
      const snapshot =
        t === "sports_pregame_assessments"
          ? "length(cast(snapshot AS blob))"
          : "0";
      return db
        .prepare(
          `SELECT count(*) n,coalesce(sum(bytes),0) raw,coalesce(max(snap),0) largest FROM
      (SELECT ${raw} bytes,${snapshot} snap FROM ${t} WHERE (${filters[t]}) AND ?1 IS NOT NULL AND ?2 IS NOT NULL LIMIT 257)`,
        )
        .bind(...args);
    }),
  );
  const sizes = totals.map((r) => r.results[0]);
  if (sizes.some((x) => x.n > 256)) throw Error("Dependency limit exceeded");
  if (sizes.some((x) => x.largest > byteLimits.snapshot))
    throw Error("snapshot byte limit exceeded");
  if (sizes.reduce((n, x) => n + x.raw, 0) > byteLimits.dependencies)
    throw Error("dependencies byte limit exceeded");
  const sets = await db.batch(
    tables.map((t) =>
      db
        .prepare(
          `SELECT * FROM ${t} WHERE (${filters[t]}) AND ?1 IS NOT NULL AND ?2 IS NOT NULL AND (SELECT generation FROM scan_clock WHERE id=1)=?3 ORDER BY 1,2 LIMIT 257`,
        )
        .bind(...args, s.boundary),
    ),
  );
  if (sets.some((r) => r.results.length > 256))
    throw Error("Dependency limit exceeded");
  const data = Object.fromEntries(
    tables.map((t, i) => [t, sets[i].results]),
  ) as Awaited<ReturnType<typeof inventory>>;
  measureJson("dependencies", data);
  for (const row of data.sports_pregame_assessments) {
    const snapshot = JSON.parse(String(row.snapshot));
    if (!snapshot || !Array.isArray(snapshot.observations))
      throw new SyntaxError("Invalid snapshot");
    measureJson("snapshot", snapshot);
    for (const item of snapshot.observations) {
      if (item?.observation?.payload !== undefined)
        measureJson("evidence", item.observation.payload);
    }
  }
  const report = await reconcileInventory(db, data, undefined, (row) => {
    const root =
      s.stage === 0 ? row.version : s.stage === 1 ? row.assessment : row.orphan;
    return (
      !!root &&
      ids.includes(String(root.id)) &&
      (s.stage !== 1 || !row.version) &&
      (s.stage !== 2 || root.prediction_id === root.id) &&
      (s.stage !== 3 || root.revision != null)
    );
  });
  if (
    report.records.length !== page.length ||
    report.records.some((r, i) => r.id !== ids[i])
  )
    throw Error("Page identity mismatch");
  return { last: keys.length <= s.size, report, cursor: page.at(-1)!.id };
}
const pageHash = (s: State, n: number, previous: string, records: string) =>
  sha256(canonical([s.id, s.algorithm, s.boundary, n, previous, records]));
const accuracy = (s: State) => ({
  sampleSize: s.sampleSize,
  wins: s.wins,
  winRate: s.sampleSize ? s.wins / s.sampleSize : null,
});
// WP006 canonical summary, streamed in key order. Finalization reads one staged page at a time.
async function finishDigest(db: D1Database, s: State) {
  const stream = new (
      crypto as Crypto & { DigestStream: typeof DigestStream }
    ).DigestStream("SHA-256"),
    writer = stream.getWriter(),
    encoder = new TextEncoder();
  let used = 0;
  const write = (text: string) => {
    used = charge("findings", text, used);
    return writer.write(encoder.encode(text));
  };
  let previous = "",
    total = 0;
  await write(
    `{"accuracy":${canonical(accuracy(s))},"counts":${canonical(s.counts)},"kind":"synthetic-reconciliation","records":[`,
  );
  for (let n = 1; n <= s.pages; n++) {
    const page = await db
      .prepare(
        `SELECT records,hash FROM scan_pages WHERE run=? AND n=? AND length(cast(records AS blob))<=${byteLimits.page}`,
      )
      .bind(s.id, n)
      .first<{ records: string; hash: string }>();
    if (page) charge("page", page.records);
    if (!page || page.hash !== (await pageHash(s, n, previous, page.records)))
      throw Error("Damaged page chain");
    previous = page.hash;
    const rows = JSON.parse(page.records);
    if (!rows.length || rows.length > s.size)
      throw Error("Invalid page length");
    await write((total ? "," : "") + page.records.slice(1, -1));
    total += rows.length;
  }
  if (total !== s.counts.total || previous !== s.chain)
    throw Error("Incomplete scan");
  await write("]}");
  await writer.close();
  return Array.from(new Uint8Array(await stream.digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
async function commit(
  db: D1Database,
  s: State,
  expected: string,
  records?: string,
) {
  const { body, checksum } = await encode({ ...s, previousToken: expected });
  const statements = [];
  if (records)
    statements.push(
      db
        .prepare(
          "INSERT INTO scan_pages SELECT id,?,?,? FROM scan_runs WHERE id=? AND checksum=?",
        )
        .bind(s.pages, records, s.chain, s.id, expected),
    );
  if (s.status === "published")
    statements.push(
      db
        .prepare(
          "INSERT INTO scan_publications SELECT id,? FROM scan_runs WHERE id=? AND checksum=?",
        )
        .bind(body, s.id, expected),
    );
  statements.push(
    db
      .prepare(
        "UPDATE scan_runs SET body=?,checksum=? WHERE id=? AND checksum=?",
      )
      .bind(body, checksum, s.id, expected),
  );
  await db.batch(statements);
  return checkpoint(db, s.id);
}
export async function pauseScan(db: D1Database, id: string) {
  const { checksum, ...s } = await checkpoint(db, id);
  if (s.status !== "running" && s.status !== "pending")
    throw Error("Scan cannot pause");
  return commit(db, { ...s, status: "interrupted" }, checksum);
}
// The expected token belongs to one step. A retry cannot accidentally advance the next cursor.
export async function advanceScan(
  db: D1Database,
  id: string,
  expected: string,
) {
  const current = await checkpoint(db, id);
  if (expected && current.previousToken === expected) return current;
  if (current.checksum !== expected) throw Error("Stale continuation");
  if (current.status === "failed" || current.status === "published")
    return current;
  const { checksum, ...s } = current;
  const fail = (reason: string) =>
    commit(db, { ...s, status: "failed", reason }, checksum);
  if ((await clock(db)) !== s.boundary) return fail("source changed");
  try {
    if (s.status === "completed") {
      const digest = await finishDigest(db, s);
      return await commit(db, { ...s, digest, status: "published" }, checksum);
    }
    const { last, report, cursor } = await classify(db, s);
    const next: State = {
      ...s,
      status: "running",
      counts: { ...s.counts },
      stage: s.stage + Number(last),
      cursor: last ? null : cursor,
    };
    if (next.stage === stages.length) next.status = "completed";
    let records: string | undefined;
    if (report) {
      if (s.pages >= 128) return fail("page budget exceeded");
      for (const k of Object.keys(next.counts) as (keyof Counts)[])
        next.counts[k] += report.counts[k];
      next.sampleSize += report.accuracy.sampleSize;
      next.wins += report.accuracy.wins;
      records = canonical(report.records);
      charge("page", records);
      next.pages++;
      next.chain = await pageHash(s, next.pages, s.chain, records);
    }
    return await commit(db, next, checksum, records);
  } catch (error) {
    if ((await clock(db)) !== s.boundary) return fail("source changed");
    if (error instanceof SyntaxError)
      return fail("Malformed serialized dependency");
    if (
      error instanceof Error &&
      /limit exceeded|Page identity mismatch/.test(error.message)
    )
      return fail(error.message);
    throw error;
  }
}
export async function publishedPage(db: D1Database, id: string, n: number) {
  const { checksum, ...s } = await checkpoint(db, id);
  if (
    s.status !== "published" ||
    !Number.isInteger(n) ||
    n < 1 ||
    n > Math.max(1, s.pages)
  )
    throw Error("No published page");
  const receipt = await db
    .prepare(
      `SELECT receipt FROM scan_publications WHERE run=? AND length(cast(receipt AS blob))<=${byteLimits.checkpoint}`,
    )
    .bind(id)
    .first<string>("receipt");
  if (!receipt || (await sha256(receipt)) !== checksum)
    throw Error("Receipt mismatch");
  const page = await db
    .prepare(
      `SELECT records,hash FROM scan_pages WHERE run=? AND n=? AND length(cast(records AS blob))<=${byteLimits.page}`,
    )
    .bind(id, n)
    .first<{ records: string; hash: string }>();
  const previous =
    n === 1
      ? ""
      : await db
          .prepare("SELECT hash FROM scan_pages WHERE run=? AND n=?")
          .bind(id, n - 1)
          .first<string>("hash");
  if (
    s.pages &&
    (!page ||
      previous === null ||
      page.hash !== (await pageHash(s, n, previous, page.records)))
  )
    throw Error("Damaged page");
  return {
    kind: "synthetic-reconciliation",
    executionId: id,
    boundary: s.boundary,
    algorithm: s.algorithm,
    status: s.status,
    counts: s.counts,
    accuracy: accuracy(s),
    digest: s.digest,
    page: n,
    pages: s.pages,
    records: JSON.parse(page?.records ?? "[]") as Report["records"],
  };
}

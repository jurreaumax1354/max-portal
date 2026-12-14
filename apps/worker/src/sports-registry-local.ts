import {
  verifyChain,
  type sign,
} from "../../../services/sports-data/qualification/assessment.js";
import {
  registry,
  candidate,
} from "../../../services/sports-data/twins/validation.js";
import { fingerprint } from "../../../services/sports-data/nfl-comparison.js";
import type { Source } from "../../../services/sports-data/studio/workspace.js";
type Entry = Awaited<ReturnType<typeof sign>>;
// Local research register. The trust store is supplied by the host, never a request.
export async function researchRegister(
  db: D1Database,
  keys: ReadonlyMap<string, CryptoKey>,
  permissions?: ReadonlyMap<string, readonly ("review" | "retire")[]>,
) {
  const trust = new Map(keys);
  const grants = permissions && structuredClone(new Map(permissions));
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS signed19 (kind TEXT,id TEXT,revision INTEGER,entry TEXT,PRIMARY KEY(kind,id,revision))",
    )
    .run();
  async function read(kind: Entry["body"]["kind"], id: string) {
    const rows = await db
      .prepare(
        "SELECT entry FROM signed19 WHERE kind=? AND id=? ORDER BY revision",
      )
      .bind(kind, id)
      .all<{ entry: string }>();
    return rows.results.map((x) => JSON.parse(x.entry) as Entry);
  }
  const terminal = "lifecycle:" + registry.model;
  return {
    async disposition() {
      const rows = await read("review", terminal);
      if (!rows.length) return { state: "RESEARCH_ONLY", operational: false };
      await verifyChain(rows, trust);
      return {
        state: rows[0].body.payload.startsWith("REVOKED:")
          ? "REVOKED"
          : "SUPERSEDED",
        operational: false,
      };
    },
    async head(kind: Entry["body"]["kind"], id: string) {
      return verifyChain(await read(kind, id), trust);
    },
    async append(
      entry: Entry,
      input?: {
        s: Source;
        seed: number;
        quotes: Parameters<typeof candidate>[2];
      },
    ) {
      const frozen = structuredClone(entry),
        b = frozen.body,
        prior = await read(b.kind, b.id);
      const next = await verifyChain([...prior, frozen], trust);
      if (b.kind === "model") {
        if (
          b.revision !== 1 ||
          b.id !== registry.model ||
          b.payload !== (await fingerprint(registry))
        )
          throw Error("Immutable model definition");
      } else {
        const model = await read("model", registry.model);
        const identity = await verifyChain(model, trust);
        if (b.issued < model[0].body.issued)
          throw Error("Model not yet registered");
        if (b.kind === "review") {
          if (
            grants &&
            !grants
              .get(b.owner)
              ?.includes(b.id === terminal ? "retire" : "review")
          )
            throw Error("Missing reviewer permission");
          // A signature valid under the model author's key cannot also be independent.
          const author = trust.get(registry.owner)!;
          if (
            await crypto.subtle.verify(
              { name: "ECDSA", hash: "SHA-256" },
              author,
              new Uint8Array(frozen.signature),
              new TextEncoder().encode(await fingerprint(b)),
            )
          )
            throw Error("Reviewer key reused");
          if (b.id === terminal) {
            const [action, subject, successor, ...rest] = b.payload.split(":");
            if (
              b.revision !== 1 ||
              rest.length ||
              subject !== identity.head ||
              !(
                (action === "REVOKED" && successor === undefined) ||
                (action === "SUPERSEDED" &&
                  !!successor &&
                  successor !== registry.model)
              )
            )
              throw Error("Invalid lifecycle record");
          } else if (b.payload !== identity.head)
            throw Error("Wrong review subject");
        } else {
          if (!input) throw Error("Missing evidence");
          const forecast = await candidate(input.s, input.seed, input.quotes);
          if (
            b.id !== forecast.game ||
            b.payload !== forecast.id ||
            forecast.asOf > b.issued ||
            b.issued >= input.s.game.start ||
            forecast.gradeEligible
          )
            throw Error("Invalid forecast binding");
        }
      }
      const inserted = await db
        .prepare(
          "INSERT INTO signed19 SELECT ?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM signed19 WHERE kind='review' AND id=?)",
        )
        .bind(b.kind, b.id, b.revision, JSON.stringify(frozen), terminal)
        .run();
      if (!inserted.meta.changes) throw Error("Model retired");
      return next;
    },
  };
}

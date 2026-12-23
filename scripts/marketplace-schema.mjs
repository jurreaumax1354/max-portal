import { commerceEvents } from "./marketplace-events.mjs";
// Compose fresh disposable stores from the reviewed migrations. Never apply to an existing store.
const customer = new Set([
  "0010",
  "0011",
  "0036",
  "0037",
  "0041",
  "0051",
  "0058",
  "0059",
]);
export function partition(migrations, environment) {
  if (!["development", "isolated-test", "staging"].includes(environment))
    throw Error("Disposable environments only");
  const portal = [],
    market = [];
  for (const migration of migrations) {
    const { name, queries } = migration;
    const number = name.slice(0, 4);
    if (number === "0006") {
      const split = queries.findIndex((q) =>
        q.startsWith("CREATE TABLE customer_accounts"),
      );
      if (split !== 6 || !queries[4].includes("REFERENCES products(id)"))
        throw Error("Review ecosystem schema partition");
      // Staff keep historic Factory release references, never customer tables.
      portal.push({ name, queries: queries.slice(0, split) });
      market.push({
        name,
        queries: [
          "CREATE TABLE marketplace_domain(id INTEGER PRIMARY KEY CHECK(id=1), environment TEXT NOT NULL, mode TEXT NOT NULL)",
          `INSERT INTO marketplace_domain VALUES(1,'${environment}','disposable')`,
          `CREATE TABLE marketplace_factory_refs(
          id TEXT PRIMARY KEY, origin TEXT NOT NULL, version TEXT NOT NULL, digest TEXT NOT NULL,
          release_id TEXT NOT NULL UNIQUE, authority_ref TEXT NOT NULL, synthetic INTEGER NOT NULL CHECK(synthetic=1),
          UNIQUE(id,release_id,digest))`,
          "CREATE TRIGGER immutable_factory_ref BEFORE UPDATE ON marketplace_factory_refs BEGIN SELECT RAISE(ABORT,'Immutable origin reference'); END",
          ...queries
            .slice(1)
            .map((q) =>
              q
                .replace(
                  "REFERENCES products(id)",
                  "REFERENCES marketplace_factory_refs(id)",
                )
                .replace(
                  "withdrawn_at TEXT",
                  "withdrawn_at TEXT, FOREIGN KEY(product_id,id,digest) REFERENCES marketplace_factory_refs(id,release_id,digest)",
                ),
            ),
        ],
      });
    } else if (number === "0013") {
      const staff = queries.filter(
        (q) => !q.includes("sovereign_customer_sessions"),
      );
      if (staff.length !== queries.length - 2)
        throw Error("Review legacy customer session references");
      portal.push({ name, queries: staff });
      // Legacy sovereign tokens have no grant in the new domain. Do not migrate them.
    } else (customer.has(number) ? market : portal).push(migration);
  }
  if (market.length !== customer.size + 1)
    throw Error("Incomplete Marketplace migration plan");
  market[market.length-1] = { ...market.at(-1), queries: [...market.at(-1).queries, ...commerceEvents(environment)] };
  return { portal, market };
}

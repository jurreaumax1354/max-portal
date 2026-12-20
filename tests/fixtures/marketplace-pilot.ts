import {
  reset,
  applyD1Migrations,
  env,
  createExecutionContext,
  waitOnExecutionContext,
} from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import worker from "../../apps/worker/src/marketplace-worker";
import type { Env } from "../../apps/worker/src/types";
import { sha256 } from "../../apps/worker/src/access";
import { randomToken } from "../../apps/worker/src/customer-auth";
import payment from "../../apps/worker/d1/proposals/marketplace-pilot/01_attempts.sql?raw";
import artifacts from "../../apps/worker/d1/proposals/marketplace-pilot/02_artifacts.sql?raw";

const bindings = env as unknown as Env & {
  TEST_MIGRATIONS: D1Migration[];
  TEST_PAYMENT_MIGRATIONS: D1Migration[];
  OTHER_DB: D1Database;
};
export const db = bindings.DB,
  payments = bindings.OTHER_DB;
export const origin = "https://market.test",
  buyer = "customer:" + "1".repeat(64);
const token = randomToken(),
  other = randomToken();
export const legacyId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const payload = "approved bytes";
export async function publish(version: string, bytes: string) {
  await db
    .prepare(
      `INSERT INTO marketplace_manifests
    (version,release_id,offer_id,revision,publisher,approval,namespace,object_key,generation,digest,bytes)
    SELECT ?,release_id,id,revision,'publisher',?,'pilot','file',?,?,? FROM marketplace_offers WHERE id='offer'`,
    )
    .bind(
      version,
      "approval-" + version,
      "gen-" + version,
      await sha256(bytes),
      new TextEncoder().encode(bytes).length,
    )
    .run();
}

export async function install(price: number) {
  await reset();
  await applyD1Migrations(db, bindings.TEST_MIGRATIONS);
  await applyD1Migrations(payments, bindings.TEST_PAYMENT_MIGRATIONS);
  await db.batch([
    db.prepare("INSERT INTO products(id,name,stage) VALUES('book','Book','Published')"),
    db.prepare("INSERT INTO marketplace_creators(id,slug,name) VALUES('publisher','writer','Writer')"),
    db
      .prepare(
        `INSERT INTO marketplace_releases(id,product_id,slug,title,summary,type,creator_id,price_minor,currency,artifact,digest,download_ref)
      VALUES('r','book','book','Book','Test','media','publisher',?,'USD','metadata','metadata-digest','mutable')`,
      )
      .bind(price),
    db
      .prepare("INSERT INTO marketplace_offers VALUES('offer','r',1,'eligible',0,?)")
      .bind(Date.now() + 600000),
    db
      .prepare(
        "INSERT INTO customer_accounts(id,identity_subject,name) VALUES(?,?,'Buyer'),('other','other','Other')",
      )
      .bind(buyer, buyer),
    db
      .prepare("INSERT INTO customer_sessions VALUES(?,?,?),(?,'other',?)")
      .bind(await sha256(token), buyer, Date.now() + 600000, await sha256(other), Date.now() + 600000),
    db
      .prepare(
        "INSERT INTO marketplace_orders(id,customer_id,release_id,price_minor,currency,status,provider_ref) VALUES(?,'other','r',500,'EUR',?,'old')",
      )
      .bind(legacyId, price ? "pending" : "paid"),
  ]);
  await db.batch(
    [payment, artifacts].flatMap((sql) => sql.split("-- statement").map((s: string) => db.prepare(s.trim()))),
  );
  await publish("v1", payload);
}

export function pilot(pay?: Fetcher, storage?: Fetcher) {
  const cfg = {
    ...bindings,
    ENVIRONMENT: "staging",
    MARKETPLACE_ORIGIN: origin,
    ALLOWED_ORIGINS: origin,
    PAYMENTS: pay,
    IMMUTABLE_ARTIFACTS: storage,
  };
  const call = (path: string, body?: object, foreign = false) =>
    worker.fetch(
      new Request(new URL(path, origin), {
        method: body ? "POST" : "GET",
        headers: {
          Origin: origin,
          Cookie: "max_session=" + (foreign ? other : token),
          "Content-Type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
      }),
      cfg,
    );
  const review = async () =>
    (await call("/api/offers/review", { releaseId: "r" })).json<{
      reviewRef: string;
      offer: Record<string, unknown>;
    }>();
  const accept = (reviewRef: string) => call("/api/orders", { releaseId: "r", reviewRef });
  const buy = async () => {
    const res = await accept((await review()).reviewRef);
    if (res.status !== 201) throw new Error(await res.text());
    return (await res.json<{ id: string }>()).id;
  };
  const tick = async () => {
    const ctx = createExecutionContext();
    await worker.scheduled({} as ScheduledController, cfg, ctx);
    await waitOnExecutionContext(ctx);
  };
  return { call, review, accept, buy, tick };
}

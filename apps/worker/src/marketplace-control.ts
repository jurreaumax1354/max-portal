// Private Worker: no route on either public application. Service identity only.
import {
  customerStore,
  controlKey,
  controlMessage,
  projectionMessage,
} from "./marketplace-domain";
import { marketplaceOperations } from "./universe-api";
import { revenueTotals } from "./operations";
import type { Env } from "./types";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const deny = (status = 403) => new Response(null, { status });
    try {
      const key = await controlKey(env);
      const at = request.headers.get("X-Time") ?? "";
      const nonce = request.headers.get("X-Nonce") ?? "";
      const mac = request.headers.get("X-MAC") ?? "";
      if (
        !key ||
        request.method !== "GET" ||
        request.headers.has("Authorization") ||
        request.headers.has("Cookie") ||
        !/^https:\/\/marketplace\.internal\/v1\/(inspect|operations|revenue|catalogue|events\/\d{1,13}|accounts\/customer:[a-f0-9]{64}|(?:orders|payments|delivery|reconciliation)\/[A-Za-z0-9_-]{1,96})$/.test(
          request.url,
        ) ||
        !/^[0-9a-f-]{36}$/.test(nonce) ||
        !/^\d{13}$/.test(at) ||
        Math.abs(Date.now() - Number(at)) > 30000 ||
        !/^[A-Za-z0-9+/]{43}=$/.test(mac) ||
        !(await crypto.subtle.verify(
          "HMAC",
          key,
          Uint8Array.from(atob(mac), (c) => c.charCodeAt(0)),
          controlMessage(env, request.url, at, nonce),
        ))
      )
        return deny();
      const db = await customerStore(env);
      if (!db) return deny(503);
      const action = new URL(request.url).pathname;
      // Atomic, single-use audit receipt. Duplicate requests never execute.
      const saved = await db
        .prepare(
          "INSERT OR IGNORE INTO access_audit(id,actor,action,resource,status) VALUES(?,'Portal-OS1',?,'aggregate',202)",
        )
        .bind("control:" + nonce, action)
        .run();
      if (saved.meta.changes !== 1) return deny(409);
      const headers = { "X-Request": nonce, "Cache-Control": "no-store" };
      const reply = async (data: unknown) => {
        const raw = JSON.stringify(data);
        const stamp = await crypto.subtle.sign(
          "HMAC",
          key,
          projectionMessage(request.url, nonce, raw),
        );
        return new Response(raw, {
          headers: {
            ...headers,
            "Content-Type": "application/json",
            "X-Projection": btoa(String.fromCharCode(...new Uint8Array(stamp))),
          },
        });
      };
      const [, , view, id] = action.split("/");
      if (view === "events") {
        const events = (
          await db
            .prepare(
              "SELECT * FROM commerce_events WHERE seq>? ORDER BY seq LIMIT 100",
            )
            .bind(Number(id))
            .all()
        ).results;
        if (
          events.some(
            (e, i) =>
              e.environment !== env.MARKETPLACE_DOMAIN ||
              e.seq !== Number(id) + i + 1,
          )
        )
          return deny(409);
        return await reply({ events, next: Number(id) + events.length });
      }
      if (view === "catalogue")
        return await reply(
          (
            await db
              .prepare(
                "SELECT r.id,r.product_id,r.published_at,r.withdrawn_at,o.qualification AS offer_status FROM marketplace_releases r LEFT JOIN marketplace_offers o ON o.release_id=r.id ORDER BY r.id LIMIT 100",
              )
              .all()
          ).results,
        );
      if (view === "reconciliation") {
        if (!env.PAYMENT_REPORT || env.MARKETPLACE_DOMAIN !== "staging")
          return deny(503);
        const row = await db
          .prepare(
            "SELECT price_minor,currency,provider_ref,status FROM marketplace_orders WHERE id=?",
          )
          .bind(id)
          .first();
        if (!row) return deny(404);
        const res = await env.PAYMENT_REPORT.fetch(
          "https://payments.internal/report/" + id,
          { signal: AbortSignal.timeout(4000), redirect: "error" },
        );
        if (!res.ok) return deny(503);
        const finance = await res.json<{
          order: string;
          environment: string;
          session: {
            adapter: string;
            amount: number;
            currency: string;
            session_id: string | null;
          };
          settlement: string;
          events: { kind: string; environment: string; provider: string }[];
          missing: string[];
        }>();
        const s = finance.session;
        const ref =
          s.adapter === "stripe_checkout"
            ? s.session_id
            : "sandbox_" + s.adapter + "_" + id;
        if (
          finance.environment !== "sandbox" ||
          finance.settlement !== "unverified" ||
          !["stripe_checkout", "paypal", "square", "braintree"].includes(
            s.adapter,
          ) ||
          finance.events.some(
            (e) =>
              e.environment !== "sandbox" ||
              e.provider !==
                (s.adapter === "stripe_checkout" ? "stripe" : s.adapter),
          ) ||
          finance.order !== id ||
          s.amount !== row.price_minor ||
          s.currency !== row.currency ||
          !ref ||
          row.provider_ref !== ref
        )
          return deny(409);
        const kinds = new Set(finance.events.map((e) => e.kind));
        const expected = kinds.has("refund_completed")
          ? "refunded"
          : kinds.has("payment_captured")
            ? "paid"
            : kinds.has("payment_failed") || kinds.has("payment_cancelled")
              ? "failed"
              : "pending";
        return await reply({
          finance,
          orderStatus: row.status,
          aligned: row.status === expected && !finance.missing.length,
        });
      }
      const projections: Record<string, string> = {
        accounts: "SELECT id,created_at FROM customer_accounts WHERE id=?",
        orders:
          "SELECT id,release_id,status,created_at FROM marketplace_orders WHERE id=?",
        payments:
          "SELECT id,status,price_minor,currency,provider_ref,checked_at FROM marketplace_orders WHERE id=?",
        delivery:
          "SELECT o.id,o.release_id,o.status,l.granted_at,(SELECT count(*) FROM marketplace_downloads d WHERE d.customer_id=o.customer_id AND d.release_id=o.release_id) AS grants FROM marketplace_orders o LEFT JOIN customer_library l ON o.customer_id=l.customer_id AND o.release_id=l.release_id WHERE o.id=?",
      };
      if (projections[view])
        return await reply(
          await db.prepare(projections[view]).bind(id).first(),
        );
      if (action === "/v1/operations") {
        const report = await marketplaceOperations({ ...env, DB: db });
        return await reply(await report.json());
      }
      if (action === "/v1/revenue") return await reply(await revenueTotals(db));
      const checks = [
        "SELECT token_hash, customer_id FROM customer_sessions",
        "SELECT customer_id FROM chess_reviews",
        "SELECT release_id, terms FROM marketplace_current_offers",
        "SELECT customer_id, release_id, accepted_terms, status FROM marketplace_orders",
        "SELECT customer_id, release_id FROM customer_library",
        "SELECT customer_id, status FROM marketplace_seller_submissions",
        "SELECT listing_id, revision FROM marketplace_current_listings",
        "SELECT o.customer_id,a.stage,a.version FROM marketplace_opportunities o JOIN marketplace_opportunity_activity a ON o.id=a.opportunity_id",
      ];
      await db.batch(checks.map((sql) => db.prepare(sql + " LIMIT 0")));
      return await reply({
        schema: "marketplace.control.v1",
        domain: env.MARKETPLACE_DOMAIN,
        owner: "MAX-MARKETPLACE",
        checks: checks.length,
      });
    } catch {
      return deny(503);
    }
  },
} satisfies ExportedHandler<Env>;

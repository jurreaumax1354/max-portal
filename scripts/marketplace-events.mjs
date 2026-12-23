// Only the isolated Marketplace schema installs these transactional triggers.
export function commerceEvents(environment) {
  const rows = [
    ["order_created", "INSERT", "marketplace_orders", "NEW.id"],
    ...["paid", "failed", "refunded"].map((s, i) => [
      ["payment_captured", "payment_failed", "refund_completed"][i],
      "UPDATE OF status",
      "marketplace_orders",
      "NEW.id",
      "NEW.status='" + s + "' AND OLD.status<>NEW.status",
    ]),
    [
      "access_revoked",
      "UPDATE OF status",
      "marketplace_orders",
      "NEW.id",
      "NEW.status='refunded' AND OLD.status='paid'",
    ],
    [
      "entitlement_granted",
      "INSERT",
      "customer_library",
      "NEW.customer_id || ':' || NEW.release_id",
    ],
    ["delivery_granted", "INSERT", "marketplace_downloads", "NEW.id"],
    [
      "delivery_completed",
      "INSERT",
      "marketplace_download_audits",
      "NEW.id",
      "NEW.event_type='RESOLVED_SUCCESS'",
    ],
    [
      "delivery_failed",
      "INSERT",
      "marketplace_download_audits",
      "NEW.id",
      "NEW.event_type IN ('EXPIRED','INVALID_SIGNATURE')",
    ],
    [
      "product_published",
      "INSERT",
      "marketplace_releases",
      "NEW.id",
      "NEW.withdrawn_at IS NULL AND datetime(NEW.published_at)<=CURRENT_TIMESTAMP",
    ],
    [
      "product_suspended",
      "UPDATE OF withdrawn_at",
      "marketplace_releases",
      "NEW.id",
      "OLD.withdrawn_at IS NULL AND NEW.withdrawn_at IS NOT NULL",
    ],
  ];
  return [
    "CREATE TABLE commerce_events(seq INTEGER PRIMARY KEY AUTOINCREMENT, environment TEXT NOT NULL CHECK(environment='" +
      environment +
      "'), kind TEXT NOT NULL, resource TEXT NOT NULL, origin TEXT NOT NULL, verification TEXT NOT NULL, recorded TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
    ...["UPDATE", "DELETE"].map(
      (op) =>
        "CREATE TRIGGER protect_events_" +
        op +
        " BEFORE " +
        op +
        " ON commerce_events BEGIN SELECT RAISE(ABORT,'Immutable events'); END",
    ),
    ...rows.map(
      ([kind, op, table, id, when = "1"]) =>
        "CREATE TRIGGER emit_" +
        kind +
        " AFTER " +
        op +
        " ON " +
        table +
        " WHEN " +
        when +
        " BEGIN INSERT INTO commerce_events(environment,kind,resource,origin,verification) VALUES('" +
        environment +
        "','" +
        kind +
        "'," +
        id +
        ",'" +
        table +
        "','local-transition'); END",
    ),
  ];
}

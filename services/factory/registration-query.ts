// Used with the existing Portal D1 store or an authorised offline snapshot.
export const factoryRegistrationQuery = `
  SELECT p.id AS productId, p.stage, p.status AS productStatus,
         a.id AS auditId, a.role, a.resource, a.event_type AS eventType,
         a.details, a.created_at AS registeredAt,
         EXISTS(SELECT 1 FROM factory_runs r WHERE r.product_id=target.id) AS hasRun,
         EXISTS(SELECT 1 FROM marketplace_releases r WHERE r.product_id=target.id) AS hasRelease
  FROM (SELECT ? AS id) target
  LEFT JOIN products p ON p.id=target.id
  LEFT JOIN security_audit a ON a.id=?`;

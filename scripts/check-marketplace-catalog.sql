-- Validate catalog columns on the database bound to the Worker. Return no rows.
SELECT r.id, r.slug, r.title, r.summary, r.type, r.price_minor, r.currency,
       r.published_at, c.name, c.slug
FROM marketplace_releases r
JOIN marketplace_creators c ON c.id = r.creator_id
WHERE r.withdrawn_at IS NULL
ORDER BY r.published_at DESC, r.id
LIMIT 0;

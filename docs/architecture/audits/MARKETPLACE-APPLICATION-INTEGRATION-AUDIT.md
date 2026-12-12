<!-- coderabbit-ai-generated:v1 -->

# MARKETPLACE APPLICATION INTEGRATION AUDIT

**WP001 · baseline** `ec1a3eb082491ab10aa0e61cf006e029100747a0`

## Scope

Customer storefront, public Worker, external identity/payment services and staff handoffs.

|Surface|Actual integration and persistence|Status / limit|
|---|---|---|
|Discovery, creators and details|apps/marketplace/src/main.tsx maps games, apps, art, media, sports and institute to Catalog; q/cursor through api.ts → marketplace-worker.ts → marketplace.ts release/profile queries. Product/:slug loads reviews and purchase affordance.|INTEGRATED; OPERATIONAL local empty catalogue. Category navigation does not establish inventory.|
|Games / MAX-CHESS|Lazy chess/MaxChess.tsx uses localGame, scene and validation lab. chess-reviews.ts handles persisted reviews. Games category lists products independently.|VERIFIED local chess tests and browser board render. Remote match service unverified.|
|Art / sellers|components/ArtStudio.tsx stores a browser canvas draft and transfer key. /sell posts to marketplace-seller.ts: scoped uploads, quotas, withdrawal and review state. Staff review enters via routes/api.ts; owner submissions use a separate table.|INTEGRATED; approval and publication of a purchasable release are distinct.|
|Sports / Media / Institute|Same catalogue query per category. Storefront also proxies sports mission-control GET through SPORTS_API with a server-held telemetry token.|INTEGRATED proxy; live feed, token and real stock unverified.|
|Account|customer-auth.ts delegates to CUSTOMER_IDENTITY; apps/customer-identity/src/index.ts discovers OIDC endpoints, exchanges code and verifies keys. max_session cookie lookup uses hashed token and expiry in D1.|INTEGRATED synthetic journey. Identity binding absent in checked-in Marketplace configuration.|
|Orders|marketplace.ts reads release price in D1; free acquisition creates paid order + library item. Paid acquisition creates pending order, calls PAYMENTS with order ID as idempotency key, stores provider reference. Settlement checks amount, currency, order and status.|VERIFIED synthetic provider. apps/customer-payments/src/index.ts accepts Stripe test keys only; storefront rejects test checkout outside staging. Production paid sales BLOCKED with supplied adapter.|
|Library / downloads|Customer-owned orders and library records constrain delivery. marketplace-downloads.ts resolves grants; marketplace.ts needs DOWNLOADS to issue provider-backed access. Refund state matters even if a library row remains.|VERIFIED synthetic entitlement/refund journey. Real issuer, secret, object availability and expiry unverified.|
|Reconciliation|marketplace-worker.ts scheduled handler calls reconcilePayments. wrangler.marketplace.toml has empty crons; customer order reads can settle on demand.|IMPLEMENTED; automatic scheduled reconciliation BLOCKED in declared config.|

Backend filenames above are relative to apps/worker/src/ unless qualified. Frontend uses same-origin credentials. Marketplace Worker checks allowed origin/method before dispatch; staff use separate routes and authentication, although default configs reference the same D1 database and migrations. api.ts rewrites any 403 as an origin problem, so permission and origin failures may be indistinguishable to customers.

## Release evidence and next step

tests/acceptance/marketplace-customer-journey.spec.ts covers sign-in → purchase → entitlement → download → refund → logout using synthetic providers. tests/integration/marketplace-payment-safety.spec.ts, marketplace-seller.spec.ts and apps/worker/test/{customer-payments,chess-reviews,marketplace-sports-proxy}.test.ts cover adjacent boundaries. Require staging provider identities, test checkout, refund revocation and signed delivery in one correlated journey before considering sales. Preserve staff/customer separation.

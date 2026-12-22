# Marketplace deployment

The Marketplace storefront (`apps/marketplace`) and public API Worker (`apps/worker/src/marketplace-worker.ts`) deploy together as one Cloudflare Worker. Wrangler uploads the Vite build in `apps/marketplace/dist` as static assets; `/api/*` requests run through the Worker, and other paths use the SPA fallback. The Marketplace frontend calls the API on the same origin, so the standalone Pages project and `VITE_API_BASE` are not needed for this deployment.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e1f71380f84ea5200fea24e0c63ad185622d18030809882e307d62ba5ec3c26c -->

## Restore public catalog browsing

The catalog reads `marketplace_releases` and `marketplace_creators` from the Marketplace Worker's `DB` binding. The storefront HTML can load while those queries fail. Check both the binding and the schema before redeploying. An HTTP 503 alone does not identify the cause.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:4723c6a4d90a6a8bc500401f9d33d6a8f3a32ce9b74da2a59c5a7da787d71aea -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:68d173817f38ce5a4fba641025c63c016741a5ff57758d51f900e9406485a552 -->

1. In Cloudflare, confirm the account and deployed Worker hostname. The production Marketplace and Portal configs both bind `DB` to `portal-os1-production4-db`; Marketplace staging uses a separate database. During cutover preparation, the operator reported that `production3` lacked `marketplace_releases` and that the Marketplace inventory was empty in `production4`. Before deployment, confirm that the currently deployed Worker used the expected old binding and check that no Marketplace records in other tables need to be retained. Record the current Worker version and compare its live bindings with Wrangler so existing integrations are preserved. A successful first deploy can show an empty catalog until an approved release is published.

<!-- /coderabbit-ai-generated:v1 -->
2. List the migrations and run the read-only catalog schema query below. Migration `0006_ecosystem.sql` creates the catalog tables. If the database is wrong or migrations are missing, review the migration history and arrange a backup or restore point before applying approved migrations to the confirmed target. Do not seed a remote database with demo releases.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3fe95a494f07dec62bbfd1a81eeeea615384f40404262114c93972babac17943 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:daac58c6280ea8da550e3cb2dc0e1c1f912fd33e528ce77d5fda563b52196c8b -->

3. **WP009 deployment hold:** The preceding staging database description is historical. The staging manifest removes the Portal service and DB binding; it does not prove that staged infrastructure was changed. The staging workflow no longer applies Portal migrations. Both deployment jobs require the offline Marketplace boundary check before remote operations. Production still declares shared D1. An approved commit alone cannot release this hold. The following release instructions are conditional on independent storage, an approved migration and hosted verification. See [Independent Marketplace](engineering/MAX_MII.md#independent-marketplace-wp009).

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
4. To use GitHub Actions as the production deploy path, configure the `production` environment with required reviewers, access restricted to `main`, and `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` secrets. Pause any automatic Marketplace production deployment in Cloudflare Workers Builds so it cannot bypass this gate. Set the production environment variable `MARKETPLACE_CATALOG_RELEASE_APPROVED_SHA` to the verified current `main` commit, then dispatch **Marketplace & MAX-CHESS CI** on `main`. The job checks the schema, deploys the Marketplace Worker and runs the public smoke check. It does not apply production migrations. If the check fails after deploy, capture the failure, inspect Worker logs and use the previously known good Worker version if a rollback is needed. A Worker rollback does not roll back D1.

```sh
npx wrangler d1 migrations list DB --remote --config wrangler.marketplace.toml --env ""
npx wrangler d1 execute DB --remote --config wrangler.marketplace.toml --env "" --file scripts/check-marketplace-catalog.sql
node scripts/smoke-marketplace.mjs https://marketplace.maxjurrreau1350.workers.dev
```

For staging D1 commands, replace `--env ""` with `--env staging`. Keep the smoke check's origin aligned with the URL configured for the target Worker. The public smoke check accepts a healthy empty catalog. Verify an approved product slug separately before inviting customers to browse a populated catalog.

<!-- /coderabbit-ai-generated:v1 -->

## Before enabling commerce

- **Sign-in:** Configure a real OIDC issuer and client ID in the identity Worker, provision `OIDC_CLIENT_SECRET` as a secret, and deploy the private `customer-identity` Worker. Configure the Marketplace Worker's `CUSTOMER_IDENTITY` service binding. Set both Workers' `MARKETPLACE_ORIGIN` to the exact storefront origin and register that origin plus `/account` as the OIDC callback. See the [customer sign-in guide](marketplace-customer-sign-in/README.md).
- **Orders and delivery:** Configure trusted `PAYMENTS` and `DOWNLOADS` service bindings and provision `DOWNLOADS_SECRET` as a secret. The current scheduled payment reconciliation is paused; restore the documented schedule as part of the commerce release. Test pending orders, settlement, refunds, revoked entitlement and audited delivery with the intended providers in staging. Verify a real signed-in journey before declaring commerce live. See [download auditing](marketplace-download-auditing.md).
- **Seller intake and sports:** Keep seller uploads disabled until sign-in, abuse controls and the Governor review workflow are ready. Intake approval does not publish a release or pay a seller. Sports telemetry separately requires a working `SPORTS_API` service binding and `SPORTS_TELEMETRY_TOKEN` secret. See [seller intake](engineering/MARKETPLACE_SELLER_INTAKE.md).

Local checks include `npm run build:marketplace`, the Marketplace tests in CI, and `npx wrangler deploy --dry-run --config wrangler.marketplace.toml`. Synthetic provider tests and a healthy public catalog do not verify provider access, payments, downloads, or seller operations.

<!-- /coderabbit-ai-generated:v1 -->

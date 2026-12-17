<!-- coderabbit-ai-generated:v1 -->

# Google sign-in and Stripe test checkout in staging

This setup is for staging tests. The payment Worker accepts only Stripe `sk_test_` keys and the Marketplace accepts its test-mode responses only when `ENVIRONMENT=staging`. It does not enable real payments or product delivery.

## Google sign-in

1. Create a Google OAuth web application and register `https://marketplace-worker-staging2.maxjurrreau1350.workers.dev/account` as its exact authorized redirect URI. Configure its consent screen for the intended test users.
2. In `wrangler.customer-identity.toml`, use `https://accounts.google.com` as `OIDC_ISSUER`, the Google client ID as `OIDC_CLIENT_ID`, and the exact staging origin as `MARKETPLACE_ORIGIN`. Check the Cloudflare account and Worker name before deploying.
3. Store the client secret interactively with `npx wrangler secret put OIDC_CLIENT_SECRET --config wrangler.customer-identity.toml`, then deploy that private Worker using `npx wrangler deploy --config wrangler.customer-identity.toml`.

## Stripe test checkout

1. Create a separate Cloudflare D1 database for this test service. Put its database ID in `wrangler.customer-payments.toml`, confirm the account and staging origin, and apply its migrations with `npx wrangler d1 migrations apply DB --remote --config wrangler.customer-payments.toml`. Do not use the Marketplace production database for this service.
2. Store a Stripe **test** secret key interactively using `npx wrangler secret put STRIPE_SECRET_KEY --config wrangler.customer-payments.toml`. Never put provider secrets in source control. Deploy the private Worker with `npx wrangler deploy --config wrangler.customer-payments.toml`.
3. Add service bindings to the Marketplace staging environment: `CUSTOMER_IDENTITY` for the private identity Worker and `PAYMENTS` for `customer-payments-test`. Deploy staging only after verifying its account, database, origin and existing bindings. Do not bind test payments to production.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:fa7ad5dd88285f72352cd66ce9e65a16b653a14b22d6a02047b5478a3f220be0 -->

4. Publish an approved staging test product and use a Stripe test payment method. Sign in, return to the product, purchase, and check the order and library. Test cancellation and refunds. A partial refund keeps this order paid with access. A verified cumulative full refund revokes this order’s entitlement. Check the provider’s actual refunded amount separately; the order value stays at the original price. The return URL alone does not mark an order paid.

<!-- /coderabbit-ai-generated:v1 -->

The service keeps its own D1 record for each order and uses Stripe idempotency. If a checkout request has an uncertain result for more than 23 hours, it stops automatic retries; inspect Stripe and the test database before manual recovery. Never delete the test database to recover a pending checkout without first resolving its Stripe session. The Marketplace's scheduled payment reconciliation remains paused; manual order checks trigger reconciliation. A separate trusted download service is required for actual downloads. Validate real Google and Stripe provider access in staging before treating the flow as ready; local synthetic tests do not prove credentials or delivery work. For production, follow the existing release gates and implement and verify a separate live payment service.

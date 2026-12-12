<!-- coderabbit-ai-generated:v1 -->

# Marketplace seller intake

The Marketplace can accept customer submissions for Governor review without R2. The feature is disabled by default. The separate Marketplace and Portal Workers share D1; the Marketplace handles customer submissions and the Portal restricts review to the Governor.

This is intake only. Approval records a review decision; it does not publish a release, enable customer purchases, or pay a seller. Existing factory publication and verified customer payment rules remain in force. Live seller onboarding, publication, payment settlement, payouts, moderation and delivery are not connected by this feature.

## Storage and access

Files are stored as base64 in D1 and limited to 128 KiB per submission, 10 active submissions per customer, 20 submissions per customer per rolling day, and 16 MiB of encoded file content across submissions. SQLite makes the limit check and insert a single statement. These are application limits, not a guarantee of zero Cloudflare charges: D1 history, metadata, requests, other services and account settings can add usage. File names must contain only ASCII letters, numbers, spaces, dots, underscores or hyphens.

Customers must confirm that they have rights to submit content. They can withdraw a submission, removing its file from the active database while retaining metadata and audit events. Cloudflare backups or time travel may retain earlier versions according to account settings. File contents are visible only to the submitting customer indirectly and to authorized Governor reviewers; downloaded review files are untrusted. The upload is never rendered as HTML.

Requests require a customer session, an allowed Marketplace Origin, and an `Idempotency-Key`; key reuse with changed content is rejected. Submissions and review/withdrawal decisions are recorded in `marketplace_seller_submission_events`. Reviewer actions require a note.

## Local and production configuration

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5bc0bfee440fb37693a0c5d62756db80185ab5755a2dda3808470081601ae430 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e7df190e817ddf471baa5c53833b2ef4c129a2e809a649e703ff790a2e1cf500 -->

Apply migrations `0036_marketplace_seller_submissions.sql` and `0051_marketplace_owner_submissions.sql` to the shared database before deploying both Workers. Pause customer uploads while deploying both Workers so both enforce the shared storage cap. Governors can upload their own files from Portal → Marketplace using their staff sign-in, even when customer uploads are disabled. Owner uploads enter the review queue and use the same file, per-actor and shared storage limits. Governors can withdraw their own uploads; approval does not publish them.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 --> To enable uploads, set `MARKETPLACE_SELLER_UPLOADS_ENABLED = "true"` in the Marketplace Worker deployment configuration. Keep it unset until customer identity and abuse controls are configured. The customer identity, payment and download bindings are separate from this switch. Do not configure real payment credentials for local tests.

The rollback refuses to remove submission data or audit history; stop writers and preserve or intentionally migrate that data before rollback. There is no automatic destructive rollback.

For a production launch, connect and verify customer identity, a payment adapter and seller settlement/payout provider, a secured download service, moderation and abuse controls, as well as a reviewed publication path. Validate quotas and account billing separately. R2 or another object store can replace D1 for larger files later.

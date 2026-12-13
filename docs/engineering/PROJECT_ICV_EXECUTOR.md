<!-- coderabbit-ai-generated:v1 -->

# Project ICV executor service

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:bd394a4af68e96384230322876cd041240b33a535b45cd80a5c94f7135278519 -->

`wrangler.project-icv.toml` defines a private service Worker for the analysis, writing and review ICVs. It accepts only active project assignments with a current lease and reviewed dependency results. It routes inference through the provider router, pins one configured provider for each operation and returns a labelled draft for Governor review. Model output is not a tool action, a verified fact or a publication approval.

The service is disabled by default. After model approval and production release checks, an administrator must apply migration 0035, configure the same D1 database, the approved `BEEMAX_REASONING_MODEL`, the existing free-neuron and zero-billing settings, and the Workers AI account and API token as secrets. Enable `PROJECT_ICV_EXECUTOR_ENABLED=true` on the executor and bind the deployed service as `PROJECT_ICV_EXECUTOR` on the Portal. Portal project execution separately requires `PROJECT_ORCHESTRATION_ENABLED=true` and a valid Governor session. Do not expose the executor on a public route. No flag or production binding is enabled by this change.

Workers AI is the default. Selecting another adapter requires `PROJECT_ICV_PROVIDER_ID`, `PROJECT_ICV_MODEL`, a configured and healthy provider and gateway, `PROJECT_ICV_ALLOW_BILLABLE_PROVIDER=true`, and a positive `BEEMAX_MAX_BILLED_USD` no lower than that provider's budget. These settings require explicit operator approval; zero billing blocks other providers. The trusted adapter must enforce reservations and deduplicate charges, and the provider account must enforce its own spending limit. The router does not guarantee an aggregate hard spending cap. Provider selection and model are part of the operation fingerprint. The executor never falls back to a different provider after a failed call.

The existing neuron reservation is a local budget control; the Cloudflare account must also enforce the appropriate free-plan or account-wide billing limit. The executor never chooses a model or rate dynamically from task text. Reviewed input and model output remain untrusted; the executor has no tool or deployment permissions and every result requires review.



<!-- /coderabbit-ai-generated:v1 --><!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:48010be2f69e7ace3e817dcb14405764abec8ff14c4730c2fc9cbfb727154b10 -->

A first dispatch uses the step ID. Concurrent requests share the gateway operation. After interruption the runner may only recover a locally stored, completed response for the matching provider, model, template, request and identities. A new project or fresh key must never be used to resolve an uncertain outcome. Cancellation cannot recall a request. See [P3 recovery](../architecture/recovery/MAX-COGNITIVE-004-RECOVERY.md) for evidence and ownership requirements. Migration rollback refuses to discard operation records.


<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:51d60a35a5266cc04dcb0a64d96e8aa3f593e5a35b5c2d602e2702af418b0e6e -->

Synthetic integration tests exercise the service, neuron accounting and project review path. They do not verify a live model call, model quality, account billing, distributed recovery, or production deployment.

## Optional embedded Portal executor

The Portal Worker can invoke this same handler internally for project steps, avoiding a separate executor deployment. An existing `PROJECT_ICV_EXECUTOR` binding takes precedence. The embedded path is disabled unless both `PROJECT_ICV_EMBEDDED_ENABLED=true` and `PROJECT_ICV_EXECUTOR_ENABLED=true` are configured. It is never exposed as a public route. HTTP requests and scheduled recovery use the same handler and project review requirements.

Before exposing the embedded executor to project startup, the Portal checks the selected provider's static configuration. Workers AI requires a valid account ID and API token, an approved configured model with known reservation rates, a valid daily neuron limit and `BEEMAX_MAX_BILLED_USD=0`. The AI binding alone does not satisfy this executor's existing HTTP adapter credentials. Other providers retain their explicit billing approval and budget requirements. These checks do not establish provider health, remaining account allowance, model quality or account-wide billing limits.

Apply and verify migration 0035 and all production release gates before enabling either project flag. A Governor JWT and `PROJECT_ORCHESTRATION_ENABLED=true` remain required for production. Real research also requires a separately configured or embedded research source. Validate Cloudflare account limits before any live call; no account-wide $0 guarantee is provided here.

<!-- /coderabbit-ai-generated:v1 -->

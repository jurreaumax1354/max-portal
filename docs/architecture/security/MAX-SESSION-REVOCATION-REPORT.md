<!-- coderabbit-ai-generated:v1 -->

# WP003 · Staff session revocation

**Decision:** locally verified for issued staff sessions. Keep hosted execution gated. The local evidence covers protected requests, BEEMAX conversation writes and the execution paths listed in the [authority report](MAX-ICV-EXECUTION-AUTHORITY.md). It cannot withdraw a request already received by a provider.

| Stage | Source and enforced boundary |
|---|---|
| Issue | `apps/worker/src/routes/staff-auth.ts`: verify configured staff credential; batch insert D1 session, hashed refresh token and creation audit. Access token lifetime 900 seconds; refresh token up to 7 days; session up to 30 days. |
| Use | `access.ts` and `staff-jwt.ts` under `apps/worker/src/`: check signature/issuer/audience, expiry, D1 session and configured staff identity. `index.ts` protects the Portal API; handlers check capability or role. |
| Refresh | The rotation trigger in `apps/worker/d1/migrations/0028_staff_sessions.sql` consumes the token; the idempotency key permits a bounded replay. Reuse with another key revokes the owner's sessions. WP003 checks both expiries on the concurrent replay branch. |
| Logout and revoke | `apps/pages/src/api/client.ts` posts to `/api/auth/revoke`. D1 verifies the requester owns the target, applies single-session or all-own-session revocation and appends the audit. A successful replay of the *same revoke* grants no further access. The client clearing local state is not the enforcement point. |
| In-flight chat | `routes/bemax-runtime.ts` passes the session into `bemax/conversation/repository.ts` and `bemax/memory-graph/graph.ts`. `session-write.ts` fences the message/node writes inside SQL. An input written before revocation remains; a successful late provider reply does not authorize an assistant message. Accounting of a provider call may still be recorded. No change to memory candidate identity. |
| Inspect | Governor-only internal read model under `routes/security.ts` selects the caller's rows, computes expired/revoked/active from D1, and paginates. It returns identifiers and dates, never access or refresh tokens. The private UI uses the existing revoke endpoint. |

**Compatibility and limits.** Issued JWT sessions and separately configured opaque bootstrap credentials already coexist. Revoking the former does not revoke the latter, nor prevent a person holding a valid independent credential from explicitly logging in again. The existing owner boundary in migration 0028 forbids one Governor revoking another user's sessions. The package does not invent a superuser permission. Organization-wide role-authorized workflow metadata is distinct from private project and research execution payloads.

**Verification.** See [scenario evidence](../recovery/MAX-RECOVERY-TEST-EVIDENCE.md), especially two-owner login/revocation, parallel reads and mocked chat completion. No real staff credentials or hosted revocations were used.

**Governor decisions.** Decide credential lifecycle and whether a separately audited cross-owner emergency revocation privilege is needed. No privilege expansion or production credential change is included.

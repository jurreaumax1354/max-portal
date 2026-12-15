<!-- coderabbit-ai-generated:v1 -->

# MAX-COGNITIVE-RUNTIME-INTEGRATION-003 · Read-only preflight

15 December 2026 UTC · **LOCAL ONLY / NO GRANT** · [Revision and verification ledger](MAX-COGNITIVE-RUNTIME-INTEGRATION-003.md)

`BemaxOperations` is shared by BemaxConsole, Architect and UniverseMax. Visit BE-MAX → Host preflight. Use the ICV and provenance panels to inspect both reads even when one blocker takes precedence. No operation is dispatched. Observe the sample at refresh; this is not a continuous lease or execution grant.

| Condition | Indication / action |
|---|---|
| Explicit 503 UNCONFIGURED for ICVs | Host not configured. Obtain the host inventory. |
| Generic 503 with independently confirmed current binding | Configured host unavailable. Ask operator to check service. Without evidence, configuration unknown; never guess from a timeout. |
| 401 / 403 | Authentication rejected / authorization rejected. Reauthenticate or request scoped access; session expiry may return to sign-in. 404 remains ambiguous. |
| Runtime read succeeds, no running ICV or explicit execution failure | Execution unavailable. Running without evidence is unverified. STOPPED is expected after recovery. |
| Missing, malformed, denied or empty event list | Denial takes precedence; otherwise provenance unavailable. Missing ordered IDs or foreign entity/source in a reported run means incomplete. |
| Executed, matching history, store unavailable | Checkpoint storage unavailable. Quarantine the run. |
| Unverified persistence, malformed digest, failed/missing replay or conflicting witness | Recovery verification incomplete. Resolve against the externally held receipt. |
| Durable, independently replayed, no witness receipt | Runtime operational; independent witness outstanding. |
| Current scoped completed run, running unit, full event sequence, durable receipt = replay = independent witness | Fully verified for that witnessed run only. This grants no new operation. |

## Evidence boundary

`apps/pages/src/api/runtime-readiness.ts` validates the two existing lists. Error strings for host reads are fixed locally; event payload, receipt, session and exception text are not diagnostic fields. Errors override retained success. In-progress reads cannot establish a new success. Health, registry rows and response flags never supply run proof.

`BemaxOperations` accepts optional internal `RunEvidence` from a trusted Governor composition only. Its issuer must authenticate environment, evidence signers, operation and current session, validate the actual bytes and independent state comparison, then supply owner/project/ICV, complete ordered event IDs, execution outcome, checkpoint status, digest, replay and optional witness digest, expiry and a synchronous current-grant predicate. Clear evidence on revocation, replacement, expiry or interruption. The component checks scope, expiry, predicate and agreement at render; it does not authenticate a signature, compare raw payloads or grant access. Do not source these fields from list flags, URL, browser storage or manual checkboxes. No issuer is installed in the normal Portal. Stronger outcomes, including configured outage, storage, replay and witnessed verdicts, are exercised with local evidence only. A recovered STOPPED instance cannot qualify as a running host. Keep its historical recovery evidence separate.

## Local challenge map

G = `apps/worker/test/gateway.test.ts`; R = `apps/pages/src/api/__tests__/runtime-readiness.test.ts`; P = `tests/playwright/bemax-hud.spec.ts`; E = `tests/integration/project-icv-gateway.spec.ts`. Numbers follow the request. These are scenarios, not additive test counts.

| IDs | Fixture and oracle |
|---|---|
| 1–4 | G scoped reads accept the assigned unit, reject wrong owner/session/ICV/project; unconfigured route returns 503. R separates unknown outages. |
| 5–7 | G expired/revoked session before storage, suspended registration, role change on retained handles and fresh recovery all deny. |
| 8–10 | R unavailable and malformed history, P 403 then invalid event without payload disclosure, G storage rejection before lookup/replay/factory. |
| 11–12 | G failed provider stays uncertain; repeat with new journals, kernels and factories over the same local D1 store. E private executor operation guards. This simulates service replacement, not machine durability. |
| 13–15 | G compares saved, reduced and restored terminal state, repeats with unchanged ledgers and denies revoked sync/factory paths. |
| 16–17 | R rejects health-only or incomplete proof; G completed draft plus empty recorder cannot checkpoint. |
| 18 | G “carries one Governor-authorized draft” signs a synthetic session, starts via Worker, claims and completes one local draft, requires review, journals the result, verifies bytes, replays twice and checks zero redispatch, initialization or execution. No external witness. |

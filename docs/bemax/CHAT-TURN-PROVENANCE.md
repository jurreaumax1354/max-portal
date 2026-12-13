<!-- coderabbit-ai-generated:v1 -->

# Implemented chat turn provenance (MAX-COGNITIVE-002)

Before P1, [the reasoning runtime](../../apps/worker/src/bemax/runtime/engine.ts) returned candidate IDs while [the chat route](../../apps/worker/src/routes/bemax-runtime.ts) consolidated a second time from the latest messages. Persisted node IDs differed from the response and an overlapping turn could change which message was selected.

Now [the conversation turn](../../apps/worker/src/bemax/conversation/turn.ts) anchors consolidation to the exact owner-scoped user message. [The consolidator](../../apps/worker/src/bemax/memory-consolidation/consolidator.ts) groups equivalent candidates by type and normalized statement within the operation, retaining their source IDs. It does not merge across chat turns or conversations. The [memory graph](../../apps/worker/src/bemax/memory-graph/graph.ts) saves canonical nodes in the same D1 batch as the assistant message and receipt. The assistant insert requires a live writing session when one is present, an owned conversation and its originating user message. Node insertion depends on the reply insert succeeding in that batch. This uses the existing tables; no migration is required.

- `memoriesCreated` contains unique durable IDs. `memoryIdMap` maps each temporary candidate to the durable ID, including aliases dropped by consolidation. Both are empty when there are no candidates. The assistant message stores the mapping for replay. Temporary IDs are not lookup keys.
- `GET /api/bemax/memory?id=<canonical-id>` returns the same concise memory fields as search plus `provenance` with the conversation and source message IDs when recorded. Legacy nodes without that evidence return `null` provenance. An unknown ID, temporary ID or foreign owner's record returns 404. The existing owner-scoped search remains available.
- Send an optional `Idempotency-Key` (1–128 ASCII letters, digits, underscores, periods, colons or hyphens) on chat POST. Replay is scoped to authenticated owner and conversation and requires the same trimmed message and web search selection. Changed input or missing saved memory returns 409. A completed retry reloads its saved receipt without inference. The Portal retains the most recent failed submission key while the same conversation view remains open and reuses it when the same payload is resubmitted after a retryable error. It does not persist a retry key across reload; API clients that need this should retain their key.
- A failed or revoked turn may leave the user message for history, without an assistant reply or new nodes. A failed completion batch rolls back its writes. A repeated keyed request may finish an incomplete turn. Overlapping requests can repeat inference before one commits; the database guarantees one committed reply and node set per keyed turn, not one provider call. Requests without a key are distinct turns.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:408ba0104d4bd656a9d63df009e43f52a741261d399b24fd9cd4d1d4a0f10468 -->

This records attribution for newly consolidated user statements. It does not infer legacy attribution, validate the statements as facts, change retrieval eligibility or create graph edges between candidates. Existing scopes, retention and Governor policy still apply.

## Verification and handoff

Base: remote `main` at `d5c5e12fb1031736348625da976db061a51c387e`. [Assessment PR #28](https://github.com/jurreaumax1354/max-portal/pull/28) was open at `06a30cee8e28ab0f4bba04d5d77913bd7195a6d9`; its seven audit documents were consulted from that commit and are not included in this branch.

| Local check | Result |
| --- | --- |
| `npm test` | 543 Portal/Worker tests and 66 MAX-CORE tests passed with remote bindings disabled. |
| `npm run typecheck`, then `npm run typecheck -w @portal/pages` | All workspace checks passed after explicit string annotations for turn IDs; Pages rechecked after the HUD retry change. |
| `NODE_ENV=production npm run build`, then `NODE_ENV=production npm run build -w @portal/pages` | Portal and Marketplace built, with chunk size warnings. Pages rebuilt for the final client inputs. |
| `npm run openapi:lint` and `npm run openapi:test-rules` | 91 governed operations validated, 15 lint warnings, zero errors; authorization metadata fixtures passed. |
| `npm run test:e2e -- tests/playwright/bemax-history.spec.ts` via shared cloud Chromium | 1 passed. Intercepted chat returned a 503, then verified the identical key on resubmission, one visible user message, and reloaded history. |

The [Worker tests](../../apps/worker/test/workers-ai-chat.test.ts) run against local D1 with synthetic inference replies. They check canonical lookup on later requests, owner isolation, stale candidate IDs, duplicate and interleaved requests, conflict and missing-node replay, rollback during insertion and revoked sessions. Reload coverage is a fresh request/repository instance and browser reload; it does not cover hosted restart. No hosted inference or deployment was used.

Publication requires a dedicated P1 branch. The current workspace's only permitted remote branch backs open assessment PR #28. Keep the P1 commit separate and request independent review and standard CI on its own PR against `main`. Review focus: transaction rollback and session fencing, replay integrity and separation between owner and conversation scopes.


<!-- /coderabbit-ai-generated:v1 -->
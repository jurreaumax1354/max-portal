<!-- coderabbit-ai-generated:v1 -->

# MAX-COGNITIVE-RUNTIME-INTEGRATION-002 · Host authorization packet

15 December 2026 UTC · **DRAFT / NO GRANT** · [Tested revision](MAX-COGNITIVE-RUNTIME-INTEGRATION-002.md) · [Role register](MAX-COGNITIVE-RUNTIME-INTEGRATION-002-OWNERSHIP-REGISTER.md) · [Witness procedure](MAX-COGNITIVE-RUNTIME-INTEGRATION-002-INDEPENDENT-RECOVERY-PROTOCOL.md)

## Request fields — all external values outstanding

Record request ID, Governor and project-owner approvals, purpose, data classification, permitted ICV and capability, project/owner/workflow/assignment identities, issuing session reference (never a token), approved revision and image digest, environment/account/region, service principal and audience, transport trust, actual binding names and versions, storage namespace, authorized actions, UTC window/expiry, cost ceiling, stop contact, rollback revision, evidence location and retention/deletion rules. Attach the six accepted nominations and conflict declarations. No credentials in the packet. Missing fields mean hold, not defaults.

Obtain distinct decisions for (1) inspection and scoped read connection, (2) one named synthetic operation and checkpoint write, (3) controlled interruption, restart, cold restore and negative trials, and (4) any later continuation. Approval of one does not imply another. No production, autonomous retry, provider activation, paid work, learning or adoption is included.

## Existing contracts and gaps

| Interface | Implemented / local evidence | External requirement — neither provisioned nor witnessed here |
|---|---|---|
| Worker `gatewayApi` → `gatewayServices(request, env, host?)` | Ordinary path passes no host. `ProjectHost` carries trusted ownerId, sessionId, projectId, icvId, isolated `Kernel` and `ProvenanceRecorder`; `recoveredGatewayServices` invokes the same scoped reads after restore. | No named kernel or recorder environment binding established. Operator supplies actual binding identity, lifecycle and isolation proof. Never derive host or receipt from URL or caller headers. |
| `DB`, `staffIdentity`, `hostAuthority` | Active matching Governor session, project actor and issuing session, workflow correlation, registration, role, default capability and assignment. Pending zero-attempt unassigned membership is inspection only. Mismatches deny scoped reads. | Attest actual D1 identity and namespace, expiry/revocation propagation, owner isolation, no fixture bypass. Check current assignment before execution, even after a successful read. |
| `PROJECT_ICV_EXECUTOR.fetch`, `POST /execute` at the private project service | `project-orchestration.ts` supplies step idempotency key, assignment, workflow, capability and reviewed inputs. `project-icv-gateway.ts` applies operation/lease guards. Local fake inference fails deliberately; uncertain remains fenced. | Attest private binding, allowed service principal, provider policy, limits and failure owner. `PROJECT_ORCHESTRATION_ENABLED`, `PROJECT_ICV_EXECUTOR_ENABLED` and `PROJECT_ICV_EMBEDDED_ENABLED` are configuration switches, not permission or kernel registration. |
| `SyncStorage`, `DurableObjectSync`, `D1SyncStore` | Local D1 scope, snapshot and ordered events; sync and read-back. `recover()` calls sync and can flush pending writes. Use a fresh isolated local journal as in the tests. | Confirm host namespace, immutable custody, retention, backup, restart durability and effective access at the store. Low-level save is trusted host code without session enforcement. No public save or runtime write binding was added. |
| `scopedKernelReads`, `scopedProvenanceReads`, `BemaxOperations.tsx` | Selected ICV status and visible history only. Lifecycle mutation denied. Portal separates registry, unavailable/invalid data, stopped/failed units, pending decisions and unverified replay. | Supply independent receipt, latest verified event, divergence/alert trail and operator disposition alongside existing Governor views. A visible event list may be filtered; it is not a complete replay certificate. |

## Checkpoint and evidence format

`services/api-gateway/src/services/host-checkpoint.ts` uses `key = JSON.stringify([ownerId, projectId, icvId])`; exact UTF-8 bytes of `JSON.stringify({key, snapshot, events})` give a lowercase 64-hex SHA-256 receipt. Address: `kernel:<key>:<receipt>`. The session is rechecked separately, not encoded in the key. This digest is neither a signature nor an execution grant. Retain it outside the writer boundary before interruption. Each event has id, source (ICV), entityId (project), type, timestamp, dependencies, version and payload. Preserve ordered originals separately from redacted diagnostics. No automatic latest selection.

For stateful ICVs the approved reducer must return the complete JSON terminal state from independent inputs. Compare saved and reconstructed state, retaining array order and ignoring object key order. Stateless histories retain event verification only. A comparator must reject divergent inputs or results. Register reducer version, trusted input IDs, expected field schema, result digest and independent witness. A valid hash cannot establish truth of a jointly incorrect journal and snapshot.

## Containment and monitoring

Before connecting, name the operator and alert destination for missing binding, status failure, session loss, project mismatch, stale lease, suspension, pending writes, missing predecessor, modified receipt, terminal mismatch, unexpected dispatch, provider ambiguity and custody loss. Retain UTC timestamps, redacted scope, version, authorization decision, counts before/after, reason, incident reference and signed disposition. Agree retention duration, legal holds, deletion evidence and read ACLs before collection.

On any stop condition, deny further access, keep the affected unit stopped, fence all retries and preserve both variants. Escalate to Governor and project owner. The authorized operator alone may isolate the binding and revert to the approved prior configuration under the rollback grant; verify isolation and unchanged ledgers. Do not overwrite originals, mint a replacement digest, resume or repeat an uncertain operation. Revocation checks govern subsequent boundaries and cannot cancel an already in-flight external action. Require host-side fencing and pure factories before any trial.

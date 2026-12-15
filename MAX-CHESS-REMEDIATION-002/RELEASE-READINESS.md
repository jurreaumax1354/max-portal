<!-- coderabbit-ai-generated:v1 -->

# Release readiness · MAX-CHESS

**BLOCKED — EXTERNAL ACCEPTANCE OR AUTHORIZATION REQUIRED.** PR #59 is on main. Local corrections have not been published. No successful production deployment, human sign-off or release authorization is established.

1. **Maintainer:** review `4bb0def` and its tests, authorize publication separately, and require green hosted workspace, build, runtime and Marketplace checks on the resulting revision. Local builds repaired TS2304; they cannot change the historical failed checks.
2. **Release/Cloudflare owner:** obtain diagnostics for the three failed provider builds and reconcile staging account, binding and permission evidence for code 7403. Confirm target build, routing, guest policy and release provenance before any separately authorized deployment.
3. **Hardware and accessibility QA:** run the guarded WebGL2 case on real hardware. Exercise camera, touch, context restoration and movement. Check physical mobile layouts, spoken output and contrast over gradients. Keep the accessible fallback.
4. **Identity owner:** supply sanctioned actors, fresh guest and lifecycle scope. Verify staff/customer separation and cross-origin sharing independently. No staff identity is inferred from a dev fixture.
5. **DB owner:** attest isolated D1, reconcile baseline and current ledgers, and explicitly authorize the existing migration and guard test before execution. Do not infer staging readiness from hosted tests.
6. **Independent QA and acceptance owner:** review original or replacement account evidence, issue a disposition per gate, and record acceptance in the controlling register only after each criterion is met.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:693a04ed04beaa050376f2ca309779345b288fe8415e779eae408de03c626165 -->

The product is a local chess game and descriptive review workspace. It does not promise engine-ranked play, measured psychological traits, a persistent cross-account archive or proven training effects. Partial features in the matrix describe these limits and remaining verification work.

## Remediation integration verification

| Blocker | Accountable owner and required evidence |
| --- | --- |
| Cloudflare 7403 | Cloudflare account and CI secret owners: verify the intended account, Worker and D1 binding, permission scopes and environment mapping; provide an approved staging run with the authorization failure resolved. |
| Native WebGL2 | Hardware QA: non-skipped native case on an approved physical GPU with driver/browser diagnostics, capture, camera and context recovery evidence. |
| Physical mobile | Device QA: device and browser identity, touch/orientation traces and screenshots on a physical handset. |
| Production staff and guest | Deployment and identity owners: attest intended build and host, authorize two staff actors and a fresh guest, and obtain independently reviewed role, session and origin evidence plus explicit release authorization. |
| Worker/D1 | DB owner and independent QA: attest isolated binding, schema and ledger through 0057 (including the 52-entry baseline and rollback guard), obtain separate migration/test authorization and preserve suite and guard evidence. |
| Historical timeout | Evidence owner supplies original trace and checksums, or independent QA reviews the controlled replacement and acceptance owner records a disposition. |

Archived PR #59 checks and merge CI are included in the package. An authorized publisher should open a fresh remediation PR, capture the new head SHA and CI results, and return its URL. Before any merge, confirm the push-to-main Cloudflare jobs will not trigger unauthorized migrations or deployment.

<!-- /coderabbit-ai-generated:v1 -->

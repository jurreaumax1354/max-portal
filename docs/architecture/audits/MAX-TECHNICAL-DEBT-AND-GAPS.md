<!-- coderabbit-ai-generated:v1 -->

# MAX TECHNICAL DEBT AND GAPS

**WP001 · baseline** `ec1a3eb082491ab10aa0e61cf006e029100747a0`

## Scope

Debt register: source-level discrepancies, operational blockers and decisions that require the Governor.

| Priority / area | Evidence | Impact and disposition |
|---|---|---|
| P0 · release | wrangler.toml enables project flags but disables research; both main manifests have empty cron lists. | BLOCKED scheduled recovery, sports settlement and payment polling by default. Do not simply enable cron: one Portal tick has multiple unrelated effects. MAX-001/002. |
| P0 · commerce | wrangler.marketplace.toml binds SPORTS_API and D1. CUSTOMER_IDENTITY, PAYMENTS and DOWNLOADS expected in code are not declared there. | BLOCKED provider journey from supplied config. Shared default DB increases need for server-side ownership checks. MAX-003. |
| P0 · authority | icvs/index.ts uses simulated signatures; registry JSON describes eight IDs; D1 resolver supports four. | IMPLEMENTED declarations, no common attestation guarantee. Preserve server-side role/session fences and label demonstration distinctly. MAX-002. |
| P1 · memory | routes/bemax-runtime.ts vs bemax/runtime/engine.ts: second extraction before assistant append, fresh IDs, links skipped. | INTEGRATED but possible ID/provenance mismatch. Specify compatibility and validate before repair. MAX-004. |
| P1 · interfaces | apps/pages/src/main.tsx aliases, Sidebar, console domain rail, separate HUD. Header avatar static; DEV login not evidence of role. | INTEGRATED partial shell; ownership/freshness ambiguity. Preserve URL aliases. MAX-005. |
| P1 · core | SportsService.ts returns REQUEST_ONLY; gateway.ts injects a subset of library service contracts. | IMPLEMENTED optional adapters do not imply durable integrations. MAX-006. |
| P2 · cognition | bemax/index.ts preserves competing compatibility exports. Offline training PIPELINE.md explicitly lacks live Worker export. | PLANNED governed learning handoff. Do not delete compatibility code or automatically promote weights. MAX-007/008. |
| P2 · automation | Active .github/workflows versus github/workflows; OpenAPI lint reports unused components. | IMPLEMENTED delivery recipes in second directory do not run as GitHub Actions by location. Inventory active triggers before adopting any deploy job; do not enable releases to satisfy audit. |

## Limits

These findings compare the baseline to the requested responsibility model; no production incident, data disclosure or provider outage was established. The remediation and acceptance gates are in the roadmap. No defect correction, security relaxation, binding, schema or API change is included.

<!-- coderabbit-ai-generated:v1 -->

# MAX-SPORTS · Dependency Graph

```mermaid
flowchart LR
T08 -->|qualified event references| T01
T01 -->|frozen receipts| T02
T01 --> T03
T03 -->|support| T02
T02 --> T04
T03 --> T04
T04 --> T05
T01 -->|timed results| T06
T05 -->|decision archive| T06
T06 -. independent approval required .-> T05
T01 & T02 & T03 & T04 & T05 & T06 & T08 --> T07
T09 <-->|bounded reads and audit| T07
T09 -. authority boundary .-> T01 & T04 & T05 & T08
```

Edges describe logical dependencies, not operational authorization. T01 owns source identity/clock/revision validation; T08 owns ordered state, not source truth. T03 owns common support; T02 consumes structural support and owns scoring. T04 owns assumptions; T05 alone owns forecast disposition. T06 reads immutable outcomes independently; an evaluation report cannot grant approval. T07 projects results, never writes evidence. T09 owns request context and policy; Portal-OS1 retains oversight, Marketplace distribution stays separate. Live and commercial edges remain closed. Integration checks: immutable cutoff → panel and matched support → seeded branch → abstention → exclusion; independent benchmark archive → grades; local navigation → evidence references → saved digest; sequenced events → media review; bounded command → scoped reply or confirmation required. Missing contracts fail closed. See per-track reports for schemas and owners.

Synthetic offline scope only. WP013 missing continuation: NOT ASSESSED. Live forecasting and production release: NO-GO pending separate authorization and validation.

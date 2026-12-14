<!-- coderabbit-ai-generated:v1 -->

# WP018 · DEPENDENCY GRAPH

Each producer owns its schema. Consumers use frozen copies and may withhold, never silently revise a source. All paths here are local synthetic paths.

```mermaid
flowchart LR
 D[01 Archive] --> G[03 Geometry]
 D --> I[02 SICM]
 G --> I
 D --> B[04 Blocks]
 B --> P[05 Shadow candidate]
 D --> E[06 Independent evaluation]
 P -. no eligible forecasts .-> E
 D --> R[08 Event replay]
 D --> T[10 Twin identity]
 T --> B
 B --> V[10 State and renderer]
 R --> V
 A[09 Grants and ICV] --> V
 A --> C[07 Desk and explorer]
 V --> C
 I --> C
 G --> C
 P --> C
 E --> C
 V --> H[Portal local layer]
```

|Boundary|Contract and failure|
|---|---|
|01 → consumers|packet-v1 → cut-v1 via freeze, ordered UTC clocks, namespace, revision and digest. Conflicts reject. Missing cluster IDs block simulation.|
|03 → 02/07|whole-block-v1 → segment-matching-v1; cut digest and omitted packet references. No comparable opportunities: withheld.|
|02 → 07|Sport-specific segment-proxies-v1, six sample sets and panel id; unknown measurements stay null.|
|10 → 04 → 10/05|Catalog identity chooses frozen source, paired-block-v1 binds source, exclusion and seed; empty pool suppresses path.|
|05/06 → 07|mean-block-v1 abstains. rolling-origin-audit-v1 consumes separate synthetic holdout trials, rejects leakage.|
|08 → 10|synthetic-tape-v1 event digest, sequence, reviewed seconds. Gaps halt historical playback.|
|09 → 07/10|Server session, ICV verified fixture and metered D1 grants. No command execution.|
|10 → local Portal|portal-monitor-v1 metadata and spatial-v1 state; deny stale, unmatched or cross-origin access.|

The inherited Desk retains its independent period simulation and named investigations. No operational handoff is implied.
<!-- coderabbit-ai-generated:v1 -->

# WP019 · DEPENDENCY GRAPH

```mermaid
flowchart LR
  D[01 Frozen evidence] --> G[03 Geometry]
  D --> I[02 SICM]
  G --> I
  D --> S[04 Blocks and paths]
  S --> P[05 Candidate and registry]
  D --> A[06 Independent holdout]
  P -. withheld .-> A
  I --> U[07 Investigation]
  G --> U
  S --> U
  P --> U
  A --> U
  D --> R[08 Replay]
  S --> T[10 Twin viewer]
  R --> T
  X[09 Access and audit] --> U
  X --> T
  T --> H[Local Governor consumer]
  U --> T
```

Actual edges matter: the inherited panel checks geometry against the same evidence digest before MG, so geometry is an input to SICM. No SICM coefficient enters the resampler. Separate neutral trials supply the holdout, never the abstaining candidate. The D1 sample journal, signed register, adjudication and coordinate checks are standalone tested entry points, not active supplier pipelines. The viewer consumes authorized frozen state and the inherited mock tape. No real media or Portal deployment.
<!-- coderabbit-ai-generated:v1 -->

# BEEMAX pilot configuration

The YAML files in this directory record the proposed pilot settings and rules. The Worker and workflow engine do not load them, and `research.schema.yaml` is not wired into runtime validation. The schema checks configuration shape; it does not enforce workflow, approval, quota, or recovery rules.

Current runtime behavior is governed by the existing Worker configuration and code:

- Production research mutations require a live Governor session and `RESEARCH_RUNTIME_ENABLED=true`; the checked-in value is `false`. The default execution mode is a demonstration. See [research runtime](../../docs/engineering/RESEARCH_RUNTIME_V1.md) and [source service](../../docs/engineering/RESEARCH_SOURCE_SERVICE.md).
- The embedded reader quota uses `RESEARCH_READER_DAILY_LIMIT`, which is `0` in the checked-in Worker configuration. Its source catalog and allowed domains use separate environment settings. See [curated research service](../../docs/engineering/CURATED_RESEARCH_SERVICE.md).
- The workflow engine uses `draft`, `queued`, `running`, `review`, `completed`, `failed`, `cancelled`, and `archived`. Research startup jobs and executions have their own retry and failure behavior. See [workflow engine](../../runtime/workflow-engine/README.md) and [research startup](../../docs/engineering/RESEARCH_RUNTIME_STARTUP.md).
- Project orchestration has separate execution and Governor review requirements. See [project orchestration](../../docs/engineering/PROJECT_ORCHESTRATION.md).

The pilot's source tiers, approval thresholds, retry schedule, and proposed states therefore do not change the current runtime. Marketplace policy has not been specified here.

<!-- coderabbit-ai-generated:v1 -->

# Module discovery and sports identifier

The canonical sports module identifier for new discovery is `max-sports`. `max-sport` is a compatibility alias. Both resolve to the same declaration through `GET /api/modules/:id` and `GET /api/modules/:id/capabilities`. These authenticated Portal endpoints describe planned capabilities; they do not establish that an executor, provider, or ICV is configured, healthy, authorized, or available.

The version 1 `/api/registries` projection and `/api/router` contract retain `max-sport`, and existing workflow and topology identifiers remain valid. The registry projection also exposes `canonicalId: max-sports` and the alias list. Changing persisted workflow identifiers requires a separate compatibility and migration design.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8d8928859efc4a0aea524642af007d95b2e8ebc73804817f675bed283e0fb544 -->

The sports declaration records its requested capabilities, dependencies, governance and eligible ICVs as architecture metadata. In particular, `market-analysis` and `icv-sports` are planned declarations, not claims of a live market integration or registered ICV. `max-data` is a proposed dependency and is not yet present in the module catalog; dependency references are not proof of availability. An empty capability list means none are declared in this catalog. The existing runtime module registry can resolve explicitly declared aliases and rejects identifier collisions; runtime execution still requires the existing authorization, service, and review boundaries.

<!-- /coderabbit-ai-generated:v1 -->

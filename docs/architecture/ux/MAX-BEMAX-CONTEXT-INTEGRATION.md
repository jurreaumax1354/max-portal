<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f51c8b8a5ea33f0d99bad8fe6e47aacecee4ecd726de4f201bbd1c5ac61c9123 -->

# BE-MAX context integration

## INTEGRATION-002 · explicit capability requests

The companion and expanded intelligence mode use the same [HUD](../../../apps/pages/src/components/bemax/BemaxHud.tsx). A workspace is a viewing context. Selecting MAX-SIM does not choose a game or invoke a service. The existing comparison intent opens a local assumptions lab. In Tools, an explicit **Load latest** submits the entered game ID via [executeTool](../../../apps/pages/src/api/bemax.ts) → `POST /api/bemax/tools/execute` with `{toolId:"max-sim.latest",input:{gameId}}`. The Worker resolves the allowlisted owner adapter and calls `GET /api/max-sim/games/{encodedGameId}/latest` internally. The [role boundary](MAX-CAPABILITY-INTEGRATION-MATRIX.md) is enforced before dispatch; visibility is not permission.

The [tool panel](../../../apps/pages/src/components/bemax/BemaxToolPanel.tsx) now interprets `{success,output:{run,rootNode}}`. It shows no completed record, or the matching game, run ID, creation time and root condition or absence of nodes. Mismatched IDs or missing display evidence fail the lookup. Editing clears the prior record. No chat inference, new run, cross-project grant or server receipt is implied.

For MAX-MEDIA, typed intent opens a confirmation. After creation the [conversation tracker](../../../apps/pages/src/components/bemax/BemaxProjectTracker.tsx) lists linked projects and polls `GET /api/projects/{id}` every five seconds. Refresh errors disable actions; check the read again before acting. The owning Governor's detail supplies step, workflow, assignment, result and optional correlation references. [Step evidence](../../../apps/pages/src/components/ProjectStepEvidence.tsx) is shared with Mission Control on failures and linked results. These references stay in the project views. The current workspace, referenced project, conversation link and reviewed execution remain separate.

## Workspace and chat contract

<!-- /coderabbit-ai-generated:v1 -->

The [workspace resolver](../../../apps/pages/src/routes/workspace-context.ts) matches the role-filtered route, retains a typed URL hint for local display, and accepts an actor-authorized projection from [ProjectPanel](../../../apps/pages/src/pages/mission-control/components/ProjectPanel.tsx). A matching MAX-MEDIA module is required on the media workspace. Only a loaded, current object qualifies. An inaccessible hint is still a reference, never proof of a project or grant. MAX-SIM takes its workspace identity from navigation, with no inherited project. [MainLayout](../../../apps/pages/src/layouts/MainLayout.tsx) maintains one companion through expansion and navigation, keyed by staff actor.

[BemaxHud](../../../apps/pages/src/components/bemax/BemaxHud.tsx) imports `portableContext` and `workspaceMessage` from the existing context module at runtime. The resolver depends on the route table and role type; it imports neither the HUD nor a transport. The data direction is project read → publisher → resolver → HUD. This is a host-local dependency, not a framework or authority dependency for another MAX project.

Consent is a local preference; effective sharing may be private while consent is on. Revocation stops the next message from including the label. It does not alter chat history or an already sent request. A 30-second deadline applies to observed objects and is rechecked when formatting each message. The [chat client](../../../apps/pages/src/api/bemax.ts) continues to send the existing conversation ID, message, and optional search setting. It does not send role, route, URL hint, selected project name/ID, observation or capability grants. Conversation continuity can therefore retain previously sent text, but does not implicitly retain or share a new project's data.

The [module capability catalog](../../../services/api-gateway/src/routes/modules.ts) is declarative. HUD routing and allowlisted tools are code paths; authorization and readiness come from the owning service. Explicit command previews and confirmation stay with the existing Worker paths. No automatic capability execution is triggered by selecting a workspace.

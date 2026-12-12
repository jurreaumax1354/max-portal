<!-- coderabbit-ai-generated:v1 -->

# BE-MAX companion design specification

## Shell lifecycle

MainLayout renders one BemaxHud per staff actor after first exposure. It stays mounted while the centre Outlet changes or the panel is collapsed. The three full intelligence aliases use the same HUD alongside the provider, topology, provenance and Governor command views; switching modes does not open a second conversation. The separate Spatial HUD restores the actor's last selected conversation and draft through existing storage and API contracts. Screen-specific unsaved previews and tool state in Spatial HUD are local to that screen.

The rail is visible by default at 1200 CSS pixels and above. Below that, Ask BE-MAX opens an inline panel above the current workspace. Collapse and Escape return focus to the invoking header control; the panel has no focus trap or overlay. Full intelligence mode keeps the HUD open. Sign-out and session expiry unmount the session shell. Existing tab-draft keys scope draft text and conversation selection to the actor and conversation; the Worker remains the source of saved history.

## What context means

The companion displays the current workspace. Staff can opt to prepend its known label to reasoning chat through the existing `message` field. The initial setting is off. The Worker stores the submitted message with the conversation; with Web search also selected, the submitted question can reach the search service. Only the static workspace label is included. The panel does not transmit URL parameters, current data, resource IDs, access credentials or page contents. Local navigation and approved command parsing always inspect the original prompt; the chat payload stays within the existing 20,000-character limit.

## Permission and action states

- Read Only staff can open workspaces and read their own available history. The companion does not auto-create a conversation or expose the tool execute form for that role. Admin and Operator retain the write access the existing conversational API grants. Existing Governor permission checks remain on governed commands and project review.
- A proposed operation is labeled as awaiting Governor confirmation. Existing confirmation handlers, preview expiry, idempotency and Worker controls still apply. Suggestions and reasoning answers do not approve or execute operations.
- A command response confirms receipt only. An approved item or a completed result is displayed from the existing recorded project, workflow, tool or approval state. Queued work explicitly says it has not started, and a research demonstration retains its demonstration label. Conversation ready refers only to the conversation record, not provider health.
- Conversation list, messages, chat, memory, registry and tools continue through the existing staff client and BEEMAX endpoints. No separate backend, credential store or orchestration policy is introduced.

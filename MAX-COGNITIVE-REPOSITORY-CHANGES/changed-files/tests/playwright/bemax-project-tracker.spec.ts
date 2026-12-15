import { expect, test } from "./fixtures";
import { capabilityTargets } from "../../icvs/project-plan";
import { discoverySections, maxLayerSteps } from "../../icvs/max-layer";

test("works through a MAX-MEDIA discovery in the conversation with explicit Governor approvals", async ({ page, baseURL }) => {
  const idea = "Why do people return to familiar radio programs after relocating?";
  const question = "How does familiar radio sustain a sense of belonging?";
  const projectId = "synthetic-beemax-project";
  const discovery = {
    ...Object.fromEntries(discoverySections.map(([key, label]) => [key, `Synthetic ${label}`])), question,
    handoff: { titles: ["The Sound of Home"], bestFormat: "Documentary", recommendation: "proceed", rationale: "Compare listening diaries.", book: 7, documentary: 8, research: 9, framework: 5 },
  };
  const writes: Array<{ path: string; key: string | undefined }> = [];
  let conversationId = "";
  let stage = -1;
  let canResearch = false;
  let executorWaiting = false;
  const view = () => ({
    id: projectId, correlationId: "trace-media", name: "The Sound of Home", module: "max-media", discovery: { idea, format: "Documentary" }, actor: "dev-bypass", factoryHandoff: null,
    events: [{ id: "event-1", stepId: null, actor: "dev-bypass", correlationId: "trace-media",
      eventType: stage < 0 ? "project_created" : "project_running", createdAt: "2026-01-01T00:00:00Z" }],
    status: stage < 0 ? "queued" : stage < maxLayerSteps.length ? "running" : stage === maxLayerSteps.length ? "review" : "completed",
    steps: maxLayerSteps.map((s, i) => ({
      id: s.key, stepKey: s.key, capability: s.capability, workflowId: `workflow-${s.key}`, name: s.name, icvId: capabilityTargets[s.capability],
      status: i === 0 && executorWaiting ? "pending" : i < stage ? "completed" : i === stage ? "review" : "pending",
      assignmentId: `assignment-${s.key}`, resultId: i <= stage && !executorWaiting ? `result-${s.key}` : null,
      attempts: i === 0 && executorWaiting ? 1 : 0,
      failureCode: i === 0 && executorWaiting ? "EXECUTOR_UNAVAILABLE" : null,
      payload: i <= stage && !executorWaiting ? i === 0 ? { discovery } : { draft: "Synthetic development evidence" } : null,
    })),
    dependencies: maxLayerSteps.flatMap(step => step.dependsOn.map(dependsOn => ({ stepKey: step.key, dependsOn }))),
  });

  await page.route("**/api/registry/icvs/*", route => {
    expect(route.request().method()).toBe("GET");
    const id = new URL(route.request().url()).pathname.split("/").pop();
    const role = Object.keys(capabilityTargets).find(key => capabilityTargets[key as keyof typeof capabilityTargets] === id);
    return route.fulfill({ json: {id,role,status:"active"} });
  });
  await page.route("**/api/projects**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (request.method() === "GET") {
      if (path === "/api/projects") return route.fulfill({ json: {
        items: conversationId && url.searchParams.get("conversationId") === conversationId ? [view()] : [], hasMore: false, nextCursor: null,
      } });
      if (path === `/api/projects/${projectId}`) return route.fulfill({ json: view() });
      return route.continue();
    }
    writes.push({ path, key: request.headers()["idempotency-key"] });
    if (path === "/api/projects") {
      const body = request.postDataJSON();
      expect(body).toMatchObject({ template: "max-layer-discovery-v1", idea, format: "Documentary", conversationId: expect.any(String) });
      conversationId = body.conversationId;
      expect(conversationId).not.toBe("");
      return route.fulfill({ status: 201, json: view() });
    }
    if (path === `/api/projects/${projectId}/start`) {
      expect(stage).toBe(-1);
      stage = 0;
      executorWaiting = true;
      return route.fulfill({ status: 202, json: view() });
    }
    expect(request.postDataJSON()).toMatchObject({ reason: "Synthetic Governor approval", decision: "approved" });
    if (stage === 0 && !canResearch) return route.fulfill({ status: 503, json: { error: "Configure the research source before approving the discovery handoff" } });
    if (stage < maxLayerSteps.length) expect(path).toBe(`/api/projects/${projectId}/steps/${maxLayerSteps[stage].key}/review`);
    else expect(path).toBe(`/api/projects/${projectId}/review`);
    stage++;
    return route.fulfill({ json: view() });
  });

  await page.goto(new URL("/portal/bemax", baseURL).toString());
  const hud = page.getByRole("region", { name: "BEEMAX command surface" });
  await expect(hud.getByText("Conversation ready")).toBeVisible();
  await hud.getByLabel("Ask BEEMAX").fill(`Create MAX-MEDIA discovery: ${idea}`);
  await hud.getByRole("button", { name: "Send", exact: true }).click();
  const confirmation = hud.getByRole("region", { name: "Confirm project" });
  await expect(confirmation.getByText(idea, { exact: true })).toBeVisible();
  expect(writes).toHaveLength(0);
  await confirmation.getByLabel("Preferred format").selectOption("Documentary");
  await confirmation.getByRole("button", { name: "Create project" }).click();
  const tracker = hud.getByRole("region", { name: "MAX-MEDIA projects in this conversation" });
  const start = tracker.getByRole("button", { name: "Start discovery" });
  await expect(start).toBeVisible();
  await tracker.getByText(/BE-MAX proposal/).click();
  await expect(tracker.getByText(/Check the first assignment/)).toBeVisible();
  const proposal = tracker.locator("details").filter({hasText: "BE-MAX proposal"});
  await expect(proposal.locator("button, a, form, input, textarea, select, [role=button]")).toHaveCount(0);
  await proposal.locator("summary").press("Enter");
  expect(writes).toHaveLength(1);
  await start.click();
  await expect(tracker.getByText("Waiting for recovery").first()).toBeVisible();
  await tracker.getByText(/BE-MAX proposal/).click();
  await expect(tracker.getByText(/Reconcile the project evidence/)).toBeVisible();
  await expect(tracker.getByText(/cause is not yet known/)).toBeVisible();
  await tracker.getByText("Step evidence").click();
  await expect(tracker.getByText("Project correlation: trace-media")).toBeVisible();
  await expect(tracker.getByText("Assignment: assignment-discovery")).toBeVisible();
  await expect(tracker.getByText(/Stored result:/)).toHaveCount(0);
  await expect(tracker.getByText(/Attempts: 1/)).toBeVisible();
  await expect(tracker.getByText("EXECUTOR_UNAVAILABLE")).toHaveCount(0);
  await tracker.getByRole("link", { name: "Open project in Mission Control" }).click();
  await expect(page).toHaveURL(/project=synthetic-beemax-project/);
  const projects = page.locator("#projects");
  await expect(projects.getByRole("heading", { name: "The Sound of Home · Waiting for recovery" })).toBeVisible();
  await expect(projects.getByText(/cause is not yet known/)).toBeVisible();
  await projects.getByText("Step evidence").click();
  await expect(projects.getByText("Project correlation: trace-media")).toBeVisible();
  await expect(projects.getByText(/Attempts: 1/)).toBeVisible();
  await expect(projects.getByText("EXECUTOR_UNAVAILABLE")).toHaveCount(0);
  await page.goBack();
  await expect(tracker.getByText("Waiting for recovery").first()).toBeVisible();
  executorWaiting = false;
  await page.reload();
  await expect(tracker.getByText(question, { exact: true })).toBeVisible();
  await page.reload();
  await expect(tracker.getByText(question, { exact: true })).toBeVisible();

  await expect(tracker.getByText(/not verified research findings/)).toBeVisible();
  await tracker.getByText("Step evidence").click();
  await expect(tracker.getByText("Stored result: result-discovery")).toBeVisible();
  const approve = tracker.getByRole("button", { name: "Approve reviewed step" });
  const note = tracker.getByLabel("Review, retry or cancellation note");
  await expect(approve).toBeDisabled();
  await note.fill("Synthetic Governor approval");
  await approve.click();
  await expect(tracker.getByRole("alert").filter({ hasText: "Configure the research source" })).toBeVisible();
  expect(stage).toBe(0);
  canResearch = true;
  await approve.click();
  await expect(tracker.getByText(maxLayerSteps[1].name, { exact: true })).toBeVisible();
  await expect.poll(() => stage).toBe(1);
  expect(writes[2].key).toBeTruthy();
  expect(writes[3].key).toBe(writes[2].key);
  for (let i = 1; i < maxLayerSteps.length; i++) {
    const step = tracker.getByRole("listitem").filter({ hasText: maxLayerSteps[i].name });
    await expect(step.getByRole("button", { name: "Approve reviewed step" })).toBeVisible();
    await note.fill("Synthetic Governor approval");
    await step.getByRole("button", { name: "Approve reviewed step" }).click();
  }
  await note.fill("Synthetic Governor approval");
  await tracker.getByRole("button", { name: "Approve development package" }).click();
  await expect(tracker.getByText("The development package is approved.", { exact: false })).toBeVisible();
  await expect(page).toHaveURL(/\/portal\/bemax$/);
});

test("BE-MAX and Mission Control agree on the same proposal without granting execution", async ({ page, baseURL }) => {
  const actor = "dev-bypass", correlationId = "shared-observation";
  const project = {
    id: "shared-advisory", name: "Inspect source quality", module: "max-media", actor, correlationId, status: "queued",
    factoryHandoff: null, dependencies: [],
    steps: [{ id: "step", name: "Compare references", stepKey: "compare", capability: "research", icvId: "research-icv",
      status: "pending", workflowId: "workflow", assignmentId: "assigned", attempts: 0, resultId: null,
      failureCode: null, summary: null, payload: null }],
    events: [{ id: "observed", actor, correlationId, eventType: "project_created", stepId: null, createdAt: "2026-01-01T00:00:00Z" }],
  };
  const writes: string[] = [];
  let active = true;
  await page.route(/\/api\/(projects|registry\/icvs)(\/|\?|$)/, route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (request.method() !== "GET") {
      writes.push(path);
      return route.fulfill({ status: 403, json: { error: "Read only" } });
    }
    if (path === "/api/registry/icvs/research-icv") return route.fulfill({ json: {
      id: "research-icv", role: "research", status: active ? "active" : "suspended",
    } });
    if (path === "/api/projects") return route.fulfill({ json: { items: [
      { ...project, id: "foreign", actor: "other", name: "Foreign project" }, project,
    ], nextCursor: null, hasMore: false } });
    if (path === `/api/projects/${project.id}`) return route.fulfill({ json: project });
    return route.continue();
  });
  const observe = async (path: string, scope: string) => {
    await page.goto(new URL(path, baseURL).href);
    const proposal = page.locator(scope).locator("details").filter({ hasText: "BE-MAX proposal" });
    await proposal.locator("summary").click();
    await expect(proposal).toContainText(active ? "Assignment assigned" : "not active");
    await expect(proposal).toContainText("project_created · observed");
    await expect(proposal.locator("button, a, input, form, [role=button]")).toHaveCount(0);
    await expect(page.getByText("Foreign project", { exact: false })).toHaveCount(0);
    return proposal.innerText();
  };
  for (active of [true, false]) {
    const conversation = await observe("/portal/bemax", ".bemax-project-run");
    const mission = await observe(`/portal/mission-control?project=${project.id}`, "main");
    expect(mission).toEqual(conversation);
    if (!active) expect(mission).not.toContain("Assignment assigned");
  }
  expect(writes).toEqual([]);
});

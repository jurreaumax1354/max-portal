import { expect, test } from "./fixtures";

test("keeps BEEMAX commands accessible without runtime status inside the HUD", async ({ page, baseURL }) => {
  await page.goto(new URL("/portal/bemax", baseURL).toString());
  const hud = page.getByRole("region", { name: "BEEMAX command surface" });
  await expect(hud.getByRole("region", { name: "Runtime status" })).toHaveCount(0);
  await expect(hud.getByRole("heading", { name: "BEEMAX", exact: true })).toBeVisible();
  await hud.getByLabel("Ask BEEMAX").fill("Open MAX-SPORTS");
  await hud.getByRole("button", { name: "Send" }).click();
  await expect(page).toHaveURL(/\/portal\/domains\/max-sports$/);
  await expect(page.getByRole("heading", { name: "See the play unfold." })).toBeVisible();
});

test("keeps questions in the HUD and handles MAX-MEDIA commands directly", async ({ page, baseURL }) => {
  const prompts: string[] = [];
  await page.route("**/api/bemax/chat", async (route) => {
    prompts.push(route.request().postDataJSON().message);
    await route.fulfill({ json: { response: "Synthetic discovery answer", confidence: 0.5, memoriesUsed: [] } });
  });
  await page.goto(new URL("/portal/bemax", baseURL).toString());
  const hud = page.getByRole("region", { name: "BEEMAX command surface" });
  const response = hud.getByRole("region", { name: "BEEMAX response" });
  const prompt = hud.getByLabel("Ask BEEMAX");
  const send = hud.getByRole("button", { name: "Send", exact: true });
  await expect(hud.getByText("Conversation ready")).toBeVisible();
  await hud.getByRole("button", { name: "Try a MAX-SIM comparison" }).click();
  await expect(hud.getByRole("region", { name: "What-if lab" })).toBeVisible();
  const question = "How do I start a MAX-MEDIA project?";
  await prompt.fill(question);
  await send.click();
  await expect(response.getByText("Synthetic discovery answer")).toBeVisible();
  await expect(hud.getByRole("region", { name: "What-if lab" })).toHaveCount(0);
  await expect(page).toHaveURL(/\/portal\/bemax$/);
  expect(prompts).toEqual([question]);
  await expect(hud.getByRole("link", { name: "Open portfolio" })).toHaveAttribute("href", "/portal/portfolio");
  await expect(hud.getByRole("link", { name: "Open analytics" })).toHaveAttribute("href", "/portal/analytics");
  await expect(hud.getByRole("link", { name: "Open MAX-MEDIA", exact: true })).toHaveAttribute("href", "/portal/mission-control?domain=max-media#projects");
  await prompt.fill("open max media");
  await send.click();
  await expect(page).toHaveURL(/\/portal\/mission-control\?domain=max-media#projects$/);
  await expect(page.getByLabel("Domain")).toHaveValue("max-media");
  expect(prompts).toEqual([question]);
});

test("distinguishes provider read failure and administrative ICV status from live health", async ({ page, baseURL }) => {
  let providerReadFailed = false;
  await page.route("**/api/providers/health", (route) => providerReadFailed
    ? route.fulfill({ status: 503, json: { error: "Synthetic status read failure" } })
    : route.fulfill({ json: { providers: [{ id: "fixture", name: "Fixture provider",
      status: "CONNECTED", reason: "Last operation succeeded.", capabilities: ["reasoning"] }] } }));
  await page.route("**/api/icvs", (route) => route.fulfill({ status: 503, json: { error: "No live adapter" } }));
  await page.route("**/api/registry/icvs?limit=10", (route) => route.fulfill({
    json: { items: [{ id: "fixture-icv", name: "Fixture ICV", status: "active" }] },
  }));
  await page.goto(new URL("/beemax", baseURL).href);
  const operations = page.getByRole("complementary", { name: "Evidence, ICVs and runtime" });
  await expect(operations.getByText("Fixture provider")).toBeVisible();
  await expect(operations.getByText("Live ICV runtime status is unavailable.")).toBeVisible();
  await expect(operations.getByText("Registration status only.", { exact: false })).toBeVisible();
  await expect(operations.getByText("Fixture ICV")).toBeVisible();
  providerReadFailed = true;
  await operations.getByRole("button", { name: "Refresh status" }).click();
  await expect(operations.getByText("Provider status unavailable.", { exact: false })).toBeVisible();
  await expect(operations.getByText("Fixture provider")).toHaveCount(0);
});

test("keeps scoped evidence queries out of command routing and shows exclusions", async ({ page, baseURL }) => {
  await page.route("**/api/bemax/chat", async route => {
    expect(route.request().postDataJSON()).toEqual({ conversationId: expect.any(String), evidence: true,
      message: "run research", projectId: "north" });
    await route.fulfill({ json: { response: "Only retired records.", evidence: [],
      excluded: [{ id: "sample", status: "historical", reason: "Replaced by a correction",
        icvId: "research-icv", assignmentId: "assignment-1", workflowId: "workflow-1", stepId: "step-1", reviewId: "review-1",
        observedAt: "2026-01-01T00:00:00Z", reportedConfidence: "low" }] } });
  });
  await page.goto(new URL("/portal/bemax", baseURL).href);
  const hud = page.getByRole("region", { name: "BEEMAX command surface" });
  await expect(hud.getByText("Conversation ready")).toBeVisible();
  await hud.getByLabel("Ask BEEMAX").fill("Evidence[project:north]: run research");
  await hud.getByRole("button", { name: "Send", exact: true }).click();
  await expect(hud.getByRole("log")).toContainText("ICV research-icv · assignment assignment-1 · workflow workflow-1 · step step-1 · review review-1");
  await expect(hud.getByRole("log")).toContainText("observed 2026-01-01T00:00:00Z · Source confidence: low");
  await expect(hud.getByRole("log")).toContainText("Excluded sample (historical): Replaced by a correction");
});

test("separates unconfigured history from a failed runtime read and validates recovery", async ({page,baseURL})=>{
  let phase=0;
  await page.route("**/api/icvs",route=>{
    expect(route.request().method()).toBe("GET");
    return route.fulfill(phase===0 ? {status:503,json:{error:"Busy"}} : {json:[{id:"live",name:"Host unit",state:phase===1?"active":"RUNNING",updatedAt:1}]});
  });
  await page.route("**/api/provenance",route=>{
    expect(route.request().method()).toBe("GET");
    return route.fulfill({status:503,json:{status:"UNCONFIGURED",error:"Provenance history service is not configured"}});
  });
  await page.goto(new URL("/beemax",baseURL).href);
  const ops=page.getByRole("complementary",{name:"Evidence, ICVs and runtime"});
  await expect(ops.getByText("Host event recorder adapter is not configured.")).toBeVisible();
  await expect(ops.getByText("Service returned 503. Configuration is unknown.")).toBeVisible();
  phase=1;
  await ops.getByRole("button",{name:"Refresh ICV runtime"}).click();
  const error=ops.getByRole("alert").filter({hasText:"Invalid host runtime status"});
  await expect(error).toBeVisible();
  await expect(ops.getByText("Host unit")).toHaveCount(0);
  phase=2;
  await error.getByRole("button",{name:"Retry"}).click();
  await expect(ops.getByText("Host unit")).toBeVisible();
  await expect(ops.getByText(/Execution readiness is unverified/)).toBeVisible();
});

test("keeps Governor queue failures distinct from an empty queue or learning approval", async ({ page, baseURL }) => {
  let available = false;
  await page.route("**/api/approvals", route => {
    expect(route.request().method()).toBe("GET");
    return route.fulfill(available ? { json: [{ status: "pending", risk: "High" }] } : { status: 503, json: {} });
  });
  await page.goto(new URL("/portal/bemax", baseURL).href);
  const decisions = page.getByRole("region", {name: "Governor decisions"});
  await expect(decisions).toContainText("Approval queue unavailable");
  available = true;
  await decisions.getByRole("button", {name: "Refresh requests"}).click();
  await expect(decisions).toContainText("Pending requests: 1 · High risk: 1");
  await expect(decisions).toContainText("does not verify learning approval");
  await decisions.getByText("Cognitive authority and supervision").click();
  await expect(decisions).toContainText("Independent acceptance is unverified");
  await expect(decisions).toContainText("Blocked here");
  await expect(decisions).toContainText("Inactive here");
  await expect(decisions.getByRole("link", {name:"Supervise projects"})).toHaveAttribute("href", "/portal/mission-control#projects");
  await expect(decisions.getByRole("button")).toHaveCount(0);
});

test("host preflight keeps rejected and malformed reads separate from execution evidence", async ({ page, baseURL }) => {
  let denied = true;
  await page.route("**/api/icvs", route => route.fulfill(denied
    ? { status: 403, json: { error: "private-host-error" } }
    : { json: [{ id: "one", name: "Local", state: "RUNNING", updatedAt: 1 }] }));
  await page.route("**/api/provenance", route => route.fulfill({ json: [{ id: "bad", payload: "private-event" }] }));
  await page.goto(new URL("/beemax", baseURL).href);
  const ops = page.getByRole("complementary", { name: "Evidence, ICVs and runtime" });
  const panel = ops.getByRole("region", { name: "Host preflight" });
  await expect(panel).toContainText("Authorization rejected");
  denied = false;
  await ops.getByRole("alert").filter({ hasText: "Authorization rejected" }).getByRole("button").click();
  await expect(panel).toContainText("Provenance unavailable");
  await expect(ops).not.toContainText(/private-host-error|private-event|fully verified/);
});

test("keeps navigation available after conversation initialization fails", async ({ page, baseURL }) => {
  await page.route("**/api/bemax/conversations", route => route.fulfill({ status: 503, json: { error: "Unavailable" } }));
  await page.goto(new URL("/portal/bemax", baseURL).toString());
  const hud = page.getByRole("region", { name: "BEEMAX command surface" });
  await expect(hud.getByText("Conversation unavailable")).toBeVisible();
  const prompt = hud.getByLabel("Ask BEEMAX");
  for (const query of ["HELLO", "WHO IS BEEMAX", "search web", "MAX-MEDIA discovery: Harmony Before The Record"]) {
    await prompt.fill(query);
    await prompt.press("Enter");
    await expect(hud.getByRole("alert").filter({ hasText: "No active conversation" })).toBeVisible();
    await expect(hud.getByRole("region", { name: "Confirm project" })).toHaveCount(0);
  }
  await prompt.fill("open governance");
  await prompt.press("Enter");
  await expect(page).toHaveURL(/\/governance$/);
  await expect(page.getByRole("heading", { name: /Governor console/ })).toBeVisible();
});

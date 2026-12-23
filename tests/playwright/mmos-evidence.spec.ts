import { recordAllocation } from "../../apps/worker/src/payout-assurance";
import {
  commandPath,
  missionControl,
} from "../../apps/worker/src/mission-control";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test, expect } from "./fixtures";
import { protectPortal, sha256 } from "../../apps/worker/src/access";
import { staffAuthApi } from "../../apps/worker/src/routes/staff-auth";
import {
  appendEvidence,
  evidencePath,
  financialEvidence,
  proposalDigest,
} from "../../apps/worker/src/financial-evidence";
import type { Env } from "../../apps/worker/src/types";
import type { Fact } from "../../icvs/mmos/evidence";

// Opt in with the separate lab build. Keep the server handlers in Node, never
// include the database, approval workflow or fixture identities in the UI.
test("read-only financial register uses a staff session and shows correction lineage", async ({
  page,
  baseURL,
}) => {
  test.skip(
    process.env.MMOS_LAB_BUILD !== "1",
    "Requires VITE_MMOS_LOCAL_EVIDENCE=true build",
  );
  const db = new DatabaseSync(":memory:");
  try {
    for (const file of [
      "migrations/0022_security_audit.sql",
      "migrations/0028_staff_sessions.sql",
      "proposals/mmos-v1/0001_evidence.sql",
    ])
      db.exec(readFileSync("apps/worker/d1/" + file, "utf8"));
    db.exec(
      "CREATE TABLE access_audit(id TEXT PRIMARY KEY,actor TEXT,action TEXT,resource TEXT,status INTEGER)",
    );
    const prepare = (sql: string) => {
      const statement = db.prepare(sql);
      const bind = (...values: string[]) => ({
        run: () => ({ success: true, meta: statement.run(...values) }),
        first: () => statement.get(...values),
        all: () => ({ results: statement.all(...values) }),
      });
      return { ...bind(), bind };
    };
    const credential = crypto.randomUUID(),
      reviewer = crypto.randomUUID();
    const env = {
      ENV: "development",
      ENVIRONMENT: "local-evidence",
      STAFF_JWT_SECRET: crypto.randomUUID(),
      GOVERNOR_API_TOKEN: credential,
      STAFF_CREDENTIALS: JSON.stringify([
        {
          id: "finance-review",
          role: "Governor",
          tokenSha256: await sha256(reviewer),
        },
      ]),
      DB: {
        prepare,
        batch: (items: { run: () => unknown }[]) => items.map((i) => i.run()),
      },
    } as unknown as Env;
    const signIn = async (value: string) => {
      const response = await staffAuthApi(
        new Request("https://portal.test/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ credential: value }),
        }),
        env,
      );
      const { accessToken } = (await response!.json()) as {
        accessToken: string;
      };
      return new Request("https://portal.test" + evidencePath, {
        headers: { Authorization: "Bearer " + accessToken },
      });
    };
    const maker = await signIn(credential),
      check = await signIn(reviewer);
    const event = (
      kind: Fact["kind"],
      minor: number,
      reference?: string,
    ): Fact => ({
      kind,
      id: kind,
      minor,
      reference,
      orderId: "lab-01",
      correlation: "fixture",
      source: "receipt-" + kind,
      currency: "USD",
      basis: "synthetic",
      verification: "local",
    });
    await appendEvidence(env, maker, event("capture", 1200));
    await appendEvidence(env, maker, event("fee", 40, "capture"));
    const credit = {
      ...event("adjustment", 10, "fee"),
      reason: "Reviewed fee credit",
    };
    await appendEvidence(env, check, {
      ...event("approval", 0, "adjustment"),
      expires: Date.now() + 60000,
      proposal: await proposalDigest(credit, "governor", 2),
    });
    await appendEvidence(env, maker, credit);
    await appendEvidence(env, maker, {
      ...event("duty", 0, "capture"),
      reason: "Investigate settlement",
    });
    await recordAllocation(env, maker, {
      action: "prepare",
      order: "lab-01",
      expected: 0,
      mode: "fixed",
      shares: [{ beneficiary: "demo", units: 1170 }],
    });
    await recordAllocation(env, check, {
      action: "review",
      order: "lab-01",
      expected: 1,
    });
    const reads: string[] = [];
    await page.route("**/*", async (route) => {
      const r = route.request(),
        path = new URL(r.url()).pathname;
      // Load only the isolated staff build, never the regular deployment assets.
      if (new URL(r.url()).origin !== new URL(baseURL!).origin) return route.abort();
      if (path === "/portal/marketplace" || path.startsWith("/assets/"))
        return route.continue();
      if (!path.startsWith("/api/")) return route.abort();
      const req = new Request("https://portal.test" + path, {
        method: r.method(),
        headers: r.headers(),
        body: r.postData(),
      });
      let response = await staffAuthApi(req, env);
      if (!response) {
        const auth = await protectPortal(req, env);
        if (auth instanceof Response) response = auth;
        else if (path === "/api/session") response = Response.json(auth);
        else if (path === commandPath)
          response = await missionControl(req, env);
        else if (path === evidencePath) {
          reads.push(r.method());
          response = await financialEvidence(req, env);
        }
      }
      if (!response)
        return route.fulfill({
          status: 503,
          json: { error: "Synthetic outage" },
        });
      return route.fulfill({
        status: response.status,
        body: await response.text(),
        contentType: "application/json",
      });
    });
    await page.goto(new URL("/portal/marketplace", baseURL).href);
    await expect(page.getByText("Financial evidence register")).toHaveCount(0);
    await page.getByLabel("Access credential").fill(credential);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    const panel = page
      .locator("section")
      .filter({
        has: page.getByRole("heading", {
          name: "Mission Control",
          exact: true,
        }),
      })
      .last();
    await expect(panel.locator("tbody tr")).toHaveCount(16);
    await expect(panel.getByText("Unknown · no records")).toHaveCount(16);
    await panel.getByText(/Financial oversight ·/).click();
    for (const finding of ["R1", "R2", "R3"])
      await expect(panel.getByText(new RegExp(finding + " ·"))).toBeVisible();
    await panel.getByText("Create a duty").click();
    await panel.locator('select[name="dept"]').selectOption("D09");
    await panel
      .getByLabel("Action description")
      .fill("Trace support escalation");
    await panel.getByLabel("Supporting reference").fill("case:91");
    await panel.getByRole("button", { name: "Record duty" }).click();
    for (const action of ["Start", "Escalate", "Complete", "Close"]) {
      await panel
        .getByLabel("Note or conditions")
        .fill(action + " case exercise");
      await panel.getByLabel("Evidence reference").fill("receipt:" + action);
      await panel.getByRole("button", { name: action, exact: true }).click();
      if (action === "Escalate")
        await expect(panel.getByText(/Escalated to D02/)).toBeVisible();
    }
    await expect(
      panel.getByText(/Trace support escalation · Closed/),
    ).toBeVisible();
    await expect(panel.getByText(/0 open · 1 closed/)).toBeVisible();
    await expect(
      panel.getByText("Customer support: 0 open duties · 0 escalated"),
    ).toBeVisible();
    await panel.getByText("History and conditions (5)").click();
    await expect(panel.getByText(/receipt:Close/)).toBeVisible();
    await panel.locator('select[name="scope"]').selectOption("reserved");
    for (const [name, value] of Object.entries({
      description: "Review pilot",
      risk: "Timing",
      impact: "Order",
      recommendation: "Wait",
    }))
      await panel.locator('input[name="' + name + '"]').fill(value);
    await panel.getByLabel("Supporting reference").fill("brief:2");
    await panel.getByRole("button", { name: "Record duty" }).click();
    await expect(panel.getByText(/1 awaiting decision/)).toBeVisible();
    await expect(panel.getByText(/Decision .* · Submitted/)).toBeVisible();
    await expect(
      panel.getByRole("button", { name: "Approve", exact: true }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: "Inspect financial evidence" })
      .click();
    await expect(page.getByText(/lab-01 · synthetic/)).toBeVisible();
    await expect(page.getByText(/Missing provider settlement/)).toBeVisible();
    await expect(
      page.getByText(/Owner: governor .*synthetic-handoff-v1/),
    ).toBeVisible();
    await page.locator("summary").filter({ hasText: "· adjustment ·" }).click();
    await expect(page.getByText("Linked record: fee")).toBeVisible();
    await expect(page.getByText(/Reviewer: finance-review/)).toBeVisible();
    await expect(page.getByText("Reviewed fee credit")).toBeVisible();
    await expect(page.getByText(/R2 · Read receipt:/)).toBeVisible();
    await expect(
      page.getByText("R1 · Paired recovery", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(/reviewed · finance-review · review · lab-01/),
    ).toBeVisible();
    expect(reads.length).toBeGreaterThan(0);
    expect(reads.every((r) => r === "GET")).toBe(true);
  } finally {
    db.close();
  }
});

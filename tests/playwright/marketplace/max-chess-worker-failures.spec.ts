import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";

type Request = { requestId: number; generation: number; fen: string; depth: number };
type FakeWorker = {
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: (() => void) | null;
  onmessageerror: (() => void) | null;
  terminations: number;
  stopSilently: () => void;
};
type Job = {
  request: Request;
  reply: NonNullable<FakeWorker["onmessage"]>;
  error: NonNullable<FakeWorker["onerror"]>;
  messageerror: NonNullable<FakeWorker["onmessageerror"]>;
  worker: FakeWorker;
};

declare global {
  interface Window {
    failureJobs: Job[];
    failNextPractice?: "constructor" | "post";
  }
}

test.beforeEach(async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    const NativeWorker = window.Worker;
    window.failureJobs = [];
    class ControlledWorker implements FakeWorker {
      onmessage: FakeWorker["onmessage"] = null;
      onerror: FakeWorker["onerror"] = null;
      onmessageerror: FakeWorker["onmessageerror"] = null;
      terminations = 0;
      private running = true;

      constructor() {
        if (window.failNextPractice === "constructor") {
          window.failNextPractice = undefined;
          throw new Error("Controlled worker construction failure");
        }
      }

      postMessage(request: Request) {
        if (!this.running) return;
        const { onmessage, onerror, onmessageerror } = this;
        if (!onmessage || !onerror || !onmessageerror) throw new Error("Worker not listening");
        // Capture callbacks to model events already queued when the app detaches listeners.
        window.failureJobs.push({ request, reply: onmessage, error: onerror, messageerror: onmessageerror, worker: this });
        if (window.failNextPractice === "post") {
          window.failNextPractice = undefined;
          throw new DOMException("Controlled posting failure", "DataCloneError");
        }
      }

      stopSilently() { this.running = false; }
      terminate() { this.terminations++; this.stopSilently(); }
    }
    window.Worker = new Proxy(NativeWorker, {
      construct(Target, [url, options]) {
        return String(url).includes("practice.worker") ? new ControlledWorker() : new Target(url, options);
      },
    });
  });
  page.on("dialog", dialog => dialog.accept());
  await page.clock.install();
  await page.goto(new URL("/max-chess", baseURL).href);
});

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const history = (page: Page) => page.locator(".chess-move-list button");
const draft = (page: Page) => page.evaluate(() => sessionStorage.getItem("max-draft-v1:marketplace-tab:chess-game-pgn"));
const ids = (page: Page) => page.evaluate(() => window.failureJobs.map(job => job.request.requestId));

async function startPractice(page: Page) {
  await button(page, "2D").click();
  await button(page, "Play computer").click();
  await button(page, "e2 white p").click();
  await button(page, "e4 empty").click();
  await page.clock.runFor(360);
}

async function deliver(page: Page, from: number, to = from, san = "e5") {
  await page.evaluate(({ from, to, san }) => {
    const jobs = window.failureJobs;
    jobs[to].reply({ data: { ...jobs[from].request, san } });
  }, { from, to, san });
}

async function expectReleased(page: Page, job: number) {
  expect(await page.evaluate(i => {
    const { worker } = window.failureJobs[i];
    return [worker.terminations, worker.onmessage === null, worker.onerror === null, worker.onmessageerror === null];
  }, job)).toEqual([1, true, true, true]);
}

test("worker transport failures and invalid current replies resolve pending and allow a fresh retry", async ({ page }) => {
  await page.evaluate(() => { window.failNextPractice = "constructor"; });
  await startPractice(page);
  const initialDraft = await draft(page);
  expect(initialDraft).toContain("1. e4");
  expect(await ids(page)).toEqual([]);
  const retry = async () => {
    await expect(history(page)).toHaveCount(1);
    expect(await draft(page)).toBe(initialDraft);
    await expect(button(page, "Retry move")).toBeVisible();
    await button(page, "Retry move").click();
    await page.clock.runFor(360);
  };

  for (const [i, fault] of ["error", "messageerror", "malformed", "missingId", "missingGeneration", "illegal", "null", "post"].entries()) {
    if (fault === "post") await page.evaluate(() => { window.failNextPractice = "post"; });
    await retry();
    await page.evaluate(({ i, fault }) => {
      const job = window.failureJobs[i];
      const { requestId, generation } = job.request;
      switch (fault) {
        case "error": job.error(); break;
        case "messageerror": job.messageerror(); break;
        case "malformed": job.reply({ data: { requestId, generation, san: ["e5"] } }); break;
        case "missingId": job.reply({ data: { generation, san: "e5" } }); break;
        case "missingGeneration": job.reply({ data: { requestId, san: "e5" } }); break;
        case "illegal": job.reply({ data: { requestId, generation, san: "e8" } }); break;
        case "null": job.reply({ data: { requestId, generation, san: null } }); break;
      }
    }, { i, fault });
    await expectReleased(page, i);
  }
  await retry();
  const current = 8;
  expect(new Set(await ids(page)).size).toBe(9);
  await deliver(page, 0);
  await deliver(page, 7, current);
  await page.evaluate(i => window.failureJobs[i].error(), 7);
  expect(await draft(page)).toBe(initialDraft);
  await expect(button(page, "Retry move")).toHaveCount(0);
  await deliver(page, current);
  await deliver(page, current, current, "Nf6");
  await expect(history(page)).toHaveCount(2);
  await expect(button(page, "e5 black p")).toBeVisible();
  await expectReleased(page, current);
});

test("a silently stopped worker times out; mismatched replies cannot replace the retry", async ({ page }) => {
  await startPractice(page);
  const initialDraft = await draft(page);
  await page.evaluate(() => {
    const { request, reply, worker } = window.failureJobs[0];
    reply({ data: { ...request, requestId: request.requestId + 1, san: "e5" } });
    reply({ data: { ...request, generation: request.generation + 1, san: "e5" } });
    worker.stopSilently();
    // No error or reply follows a silent worker shutdown. The browser has no termination event.
  });
  await expect(button(page, "Retry move")).toHaveCount(0);
  await page.clock.fastForward(12_100);
  await expectReleased(page, 0);
  expect(await draft(page)).toBe(initialDraft);
  await button(page, "Retry move").click();
  await page.clock.runFor(360);
  await deliver(page, 0, 1);
  await deliver(page, 0);
  expect(await draft(page)).toBe(initialDraft);
  await deliver(page, 1);
  await expect(history(page)).toHaveCount(2);
  await expectReleased(page, 1);
});

test("Marketplace and Games exits release the Arena even with queued error and success callbacks", async ({ page }) => {
  await startPractice(page);
  const initialDraft = await draft(page);
  await page.getByRole("link", { name: "Marketplace", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("#play")).toHaveCount(0);
  await expectReleased(page, 0);
  await deliver(page, 0);
  await page.evaluate(() => window.failureJobs[0].error());
  expect(await draft(page)).toBe(initialDraft);

  await page.goBack();
  await expect(page).toHaveURL(/\/max-chess$/);
  await expect(page.getByRole("heading", { name: "Thinking…" })).toBeVisible();
  await page.clock.runFor(360);
  await page.evaluate(() => window.failureJobs[1].error());
  await expect(button(page, "Retry move")).toBeVisible();
  await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Games", exact: true }).click();
  await expect(page).toHaveURL(/\/games$/);
  await expect(page.locator("#play")).toHaveCount(0);
  await expectReleased(page, 1);
  await page.goBack();
  await expect(page).toHaveURL(/\/max-chess$/);
  await expect(page.getByRole("heading", { name: "Thinking…" })).toBeVisible();
  await page.clock.runFor(360);
  const requests = await page.evaluate(() => window.failureJobs.map(job => job.request));
  expect(new Set(requests.map(request => request.fen)).size).toBe(1);
  expect(new Set(requests.map(request => request.requestId)).size).toBe(3);
  await deliver(page, 1);
  await deliver(page, 0, 2);
  await deliver(page, 1, 2);
  await expect(button(page, "Retry move")).toHaveCount(0);
  expect(await draft(page)).toBe(initialDraft);
  await deliver(page, 2);
  await expect(history(page)).toHaveCount(2);
  await expectReleased(page, 2);
});

test("route reload recovers the draft and starts a scoped request without inheriting pending state", async ({ page }) => {
  await startPractice(page);
  const initialDraft = await draft(page);
  await page.reload();
  await expect(history(page)).toHaveCount(1);
  await page.clock.runFor(360);
  expect(await ids(page)).toHaveLength(1);
  expect(await draft(page)).toBe(initialDraft);
  await expect(button(page, "Retry move")).toHaveCount(0);
  await deliver(page, 0);
  await expect(history(page)).toHaveCount(2);
  await expectReleased(page, 0);
});

test("leaving before dispatch preserves the draft and re-entry starts one practice request", async ({ page }) => {
  await button(page, "2D").click();
  await button(page, "Play computer").click();
  await button(page, "e2 white p").click();
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 50)));
  await button(page, "e4 empty").dispatchEvent("click");
  await expect(history(page)).toHaveCount(1);
  const initial = await draft(page);
  await expect(page.getByLabel("Practice search")).toBeDisabled();
  await page.getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "Marketplace", exact: true }).dispatchEvent("click");
  await expect(page.locator("#play")).toHaveCount(0);
  await page.clock.runFor(500);
  expect(await ids(page)).toEqual([]);
  expect(await draft(page)).toBe(initial);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Thinking…" })).toBeVisible();
  await page.clock.runFor(360);
  expect(await ids(page)).toHaveLength(1);
  await deliver(page, 0);
  await expect(history(page)).toHaveCount(2);
});

test("practice difficulty stays locked during reply and the next eligible request uses the new setting", async ({ page }) => {
  for (const name of ["2D", "Play computer", "e2 white p", "e4 empty"]) {
    await button(page, name).dispatchEvent("click");
  }
  await expect(history(page)).toHaveCount(1);
  await page.clock.runFor(360);
  const depth = page.getByLabel("Practice search");
  await expect(depth).toBeDisabled();
  const before = await draft(page);
  await button(page, "Undo").click();
  await expect(depth).toBeEnabled();
  await depth.selectOption("1");
  await depth.selectOption("2");
  await depth.selectOption("1");
  await button(page, "Redo").click();
  await page.clock.runFor(360);
  const jobs = await page.evaluate(() => window.failureJobs.map(job => job.request));
  expect(jobs).toHaveLength(2);
  expect(jobs[1]).toMatchObject({ fen: jobs[0].fen, depth: 1 });
  expect(jobs[1].requestId).not.toBe(jobs[0].requestId);
  await deliver(page, 0);
  await deliver(page, 0, 1);
  expect(await draft(page)).toBe(before);
  await deliver(page, 1);
  await deliver(page, 1);
  await expect(history(page)).toHaveCount(2);
});

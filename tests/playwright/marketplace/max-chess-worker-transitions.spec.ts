import { expect, test } from "../fixtures";

type Envelope = { requestId: number; generation: number; fen: string };
type Job = { request: Envelope; callback: (event: { data: unknown }) => void; worker: { stopped: boolean } };
declare global { interface Window { practiceJobs: Job[] } }

test.beforeEach(async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    const Native = window.Worker;
    window.practiceJobs = [];
    window.Worker = class {
      stopped = false;
      onmessage!: Job["callback"];
      constructor(url: string | URL, options?: WorkerOptions) {
        if (!String(url).includes("practice.worker")) return new Native(url, options);
      }
      postMessage(request: Envelope) {
        window.practiceJobs.push({ request, callback: this.onmessage, worker: this });
      }
      terminate() { this.stopped = true; }
    } as unknown as typeof Worker;
  });
  page.on("dialog", dialog => dialog.accept());
  await page.clock.install();
  await page.goto(new URL("/max-chess", baseURL).href);
});

test("restart, study swaps and replay reject prior replies even at identical FEN", async ({ page }) => {
  const b = (name: string) => page.getByRole("button", { name, exact: true });
  const history = page.locator(".chess-move-list button");
  const send = (job: number, via = job, san = "e5") => page.evaluate(([i, j, move]) => {
    const jobs = window.practiceJobs;
    jobs[j as number].callback({ data: { ...jobs[i as number].request, san: move } });
  }, [job, via, san] as const);

  await b("2D").click();
  await b("Play computer").click();
  const play = async () => {
    await b("e2 white p").click();
    await b("e4 empty").click();
    await page.clock.runFor(360);
  };
  await play();
  await b("New game").click();
  await send(0);
  await expect(history).toHaveCount(0);
  await play();

  const anchor = await page.evaluate(() => window.practiceJobs[1].request.fen);
  const loadStudy = async (fen: string) => {
    await page.getByText("Import a game or position", { exact: true }).click();
    await page.getByLabel("Record type").selectOption("FEN");
    await page.getByLabel("Arena record").fill(fen);
    await b("Open study").click();
  };
  await loadStudy(anchor);
  await send(1);
  await expect(history).toHaveCount(0);
  await expect(b("e4 white p")).toBeVisible();
  await loadStudy(anchor); // New study object, same board position.
  await send(0);
  await send(1);
  await expect(history).toHaveCount(0);
  await page.clock.runFor(400);
  expect(await page.evaluate(() => window.practiceJobs.length)).toBe(2);
  await b("Resume original game").click();
  await page.clock.runFor(400);
  await b("Replay from start").click();
  await send(2);
  await expect(history).toHaveCount(1);
  await b("Return to live board").click();
  await page.clock.runFor(400);
  expect(await page.evaluate(() => window.practiceJobs.slice(0, 3).every(job => job.worker.stopped))).toBe(true);
  expect(await page.evaluate(() => new Set(window.practiceJobs.map(job => job.request.fen)).size)).toBe(1);

  // Exercise stale callbacks and also stale wire envelopes delivered to the current callback.
  for (const i of [2, 0, 1]) {
    await send(i);
    await send(i, 3);
  }
  await page.evaluate(() => {
    const job = window.practiceJobs[3];
    job.callback({ data: { ...job.request, generation: job.request.generation - 1, san: "e5" } });
    job.callback({ data: { ...job.request, requestId: job.request.requestId - 1, san: "e5" } });
  });
  await expect(history).toHaveCount(1);
  await send(3);
  await send(3, 3, "Nf6");
  await expect(history).toHaveCount(2);
  await expect(b("e5 black p")).toBeVisible();
});

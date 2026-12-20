import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from "node:worker_threads";
import { readFileSync } from "node:fs";
import { experiment } from "./experiment.mjs";

function schedule(fixture) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), {
      workerData: fixture,
      resourceLimits: { maxOldGenerationSizeMb: 64 },
    });
    let result;
    const timer = setTimeout(() => {
      reject(Error("Experiment deadline"));
      void worker.terminate();
    }, 10000);
    worker.once("message", (value) => {
      result = value;
    });
    worker.once("error", reject);
    worker.once("exit", (code) => {
      clearTimeout(timer);
      if (code !== 0 || !result) reject(Error("Incomplete world"));
      else resolve(result);
    });
  });
}

if (isMainThread) {
  const fixtures = JSON.parse(
    readFileSync(new URL("./fixtures.json", import.meta.url), "utf8"),
  );
  if (fixtures.length !== 2 || new Set(fixtures.map((f) => f.world)).size !== 2)
    throw Error("Expected two distinct worlds");
  const results = await Promise.all(fixtures.map(schedule));
  console.log(JSON.stringify(results, null, 2));
} else parentPort.postMessage(await experiment(workerData));

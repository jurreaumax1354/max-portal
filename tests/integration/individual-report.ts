import { individualReport } from "../../apps/worker/src/icvs/continuity";
import type { Env } from "../../apps/worker/src/types";

export function report(
  env: Env,
  icv = "research-icv",
  token = "synthetic-test-token",
  split = new Date("2000-01-01"),
) {
  return individualReport(
    new Request("https://portal.test/", {
      headers: { Authorization: `Bearer ${token}` },
    }),
    env,
    icv,
    new Date(0),
    split,
    new Date("2100-01-01"),
  );
}

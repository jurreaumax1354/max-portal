import { stableJson } from "../../max-core/state/value.js";
import type { Receipt, ReceiptScope } from "./fixtures.js";

// Independently pinned expected values from the table fixture. Does not call the adapter.
export function verifyFixture(result: Receipt, expected: ReceiptScope) {
  return (
    stableJson(result) ===
    stableJson({
      ...expected,
      kind: "synthetic",
      source: "sample-table@1",
      count: 3,
      total: 10,
    })
  );
}

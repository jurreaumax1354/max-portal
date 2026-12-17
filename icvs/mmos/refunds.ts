// Cumulative provider amounts are snapshots, never additive events.
export function refundPosition(captured: number, refunded: number) {
  if (
    !Number.isSafeInteger(captured) ||
    captured <= 0 ||
    !Number.isSafeInteger(refunded) ||
    refunded < 0 ||
    refunded > captured
  ) {
    throw new Error("Invalid refund balance");
  }
  return Object.freeze({
    captured,
    refunded,
    remaining: captured - refunded,
    status: refunded === captured ? ("refunded" as const) : ("paid" as const),
  });
}

type Attempt = {
  captureId: string;
  requestId: string;
  minor: number;
  state: "pending" | "failed" | "succeeded";
};

// Local one-capture rehearsal only. Failed retries need a new request ID;
// unknown outcomes continue reserving funds until a definitive receipt.
export function reviewRefunds(
  captureId: string,
  captured: number,
  events: readonly Attempt[],
) {
  const requests = new Map<string, Attempt>();
  let reserved = 0,
    refunded = 0;
  const history = [];
  for (const event of events) {
    const { requestId, minor, state } = event;
    const prior = requests.get(requestId);
    if (
      !captureId.trim() ||
      captureId !== event.captureId ||
      !requestId.trim() ||
      !Number.isSafeInteger(minor) ||
      minor <= 0 ||
      !["pending", "failed", "succeeded"].includes(state)
    ) {
      throw new Error("Invalid refund event");
    }
    if (!prior) {
      if (state !== "pending" || minor > captured - refunded - reserved) {
        throw new Error("Unreserved or excessive refund");
      }
      reserved += minor;
    } else {
      if (minor !== prior.minor) throw new Error("Conflicting refund amount");
      if (state === prior.state || state === "pending") continue;
      if (prior.state !== "pending")
        throw new Error("Conflicting terminal receipt");
      reserved -= minor;
      if (state === "succeeded") refunded += minor;
    }
    const receipt = Object.freeze({ ...event });
    requests.set(requestId, receipt);
    history.push(receipt);
  }
  const position = refundPosition(captured, refunded);
  return Object.freeze({
    ...position,
    reserved,
    available: position.remaining - reserved,
    history: Object.freeze(history),
  });
}

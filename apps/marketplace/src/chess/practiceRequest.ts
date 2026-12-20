import { nextPracticeRequestId, readPracticeReply, type PracticeDepth, type PracticeIdentity } from "./practice";

type Context = { generation: number; fen: string; depth: PracticeDepth };
type Request = Readonly<Context & PracticeIdentity>;
type WorkerPort = Pick<Worker, "onmessage" | "onmessageerror" | "onerror" | "postMessage" | "terminate">;
type Phase = "PREPARED" | "DISPATCHED" | "RESPONSE_RECEIVED" | "VALIDATED";
type Terminal = "ACCEPTED" | "CANCELLED" | "FAILED" | "REJECTED_STALE" | "REJECTED_INVALID";
type Options = {
  snapshot: Context;
  currentContext: () => Context | null;
  createWorker: () => WorkerPort;
  legalMove: (san: string) => boolean;
  accept: (san: string) => void;
  recover: () => void;
  retry: boolean;
};

/** Owns one request, its queued dispatch and its resources. */
export function preparePracticeRequest(options: Options): (reason?: "difficulty" | "arena-context") => void {
  const request: Request = Object.freeze({ ...options.snapshot, requestId: nextPracticeRequestId() });
  let phase: Phase | Terminal = "PREPARED";
  let worker: WorkerPort | undefined;
  const diagnose = (event: Phase | Terminal | "RELEASED", reason?: string) => {
    if (import.meta.env.DEV) console.debug("[chess practice]", request.requestId, event, reason);
  };
  const finish = (terminal: Terminal, reason?: string) => {
    if (phase !== "PREPARED" && phase !== "DISPATCHED" && phase !== "RESPONSE_RECEIVED" && phase !== "VALIDATED") return;
    phase = terminal;
    clearTimeout(dispatch);
    clearTimeout(deadline);
    diagnose(terminal, reason);
    if (worker) {
      worker.onmessage = worker.onmessageerror = worker.onerror = null;
      const released = worker;
      worker = undefined;
      released.terminate();
    }
    diagnose("RELEASED");
  };
  const current = () => {
    const context = options.currentContext();
    return context?.generation === request.generation && context.fen === request.fen && context.depth === request.depth;
  };
  const fail = (terminal: "FAILED" | "REJECTED_INVALID", reason: string) => {
    if (phase !== "PREPARED" && phase !== "DISPATCHED" && phase !== "RESPONSE_RECEIVED") return;
    if (!current()) return finish("REJECTED_STALE", "context");
    finish(terminal, reason);
    options.recover();
  };
  const receive = (data: unknown) => {
    if (phase !== "DISPATCHED") return;
    if (!current()) return finish("REJECTED_STALE", "context");
    const reply = readPracticeReply(data, request);
    if (reply.kind === "stale") {
      // Ignore foreign envelopes without ending the current request.
      diagnose("REJECTED_STALE", "identity");
      return;
    }
    phase = "RESPONSE_RECEIVED";
    diagnose(phase);
    if (reply.kind !== "current" || reply.san === null || !options.legalMove(reply.san)) {
      return fail("REJECTED_INVALID", "payload-or-move");
    }
    phase = "VALIDATED";
    diagnose(phase);
    finish("ACCEPTED");
    options.accept(reply.san);
  };
  const dispatch = setTimeout(() => {
    if (phase !== "PREPARED") return;
    if (!current()) return finish("REJECTED_STALE", "context");
    try {
      worker = options.createWorker();
      worker.onmessage = ({ data }) => receive(data);
      worker.onerror = () => fail("FAILED", "worker-error");
      worker.onmessageerror = () => fail("FAILED", "message-error");
      phase = "DISPATCHED";
      diagnose(phase);
      worker.postMessage(request);
    } catch {
      fail("FAILED", "create-or-send");
    }
  }, 320);
  const deadline = setTimeout(() => fail("FAILED", "deadline"), 12000);
  diagnose("PREPARED", options.retry ? "retry" : undefined);
  return (reason = "arena-context") => finish("CANCELLED", reason);
}

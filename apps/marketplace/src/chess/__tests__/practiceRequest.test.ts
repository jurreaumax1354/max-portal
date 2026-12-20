import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { preparePracticeRequest } from "../practiceRequest";
import type { PracticeDepth } from "../practice";

type Wire = { requestId: number; generation: number; fen: string; depth: PracticeDepth };
function fixture() {
  let context: { generation: number; fen: string; depth: PracticeDepth } | null =
    { generation: 1, fen: "position", depth: 2 };
  let saved = "1. e4";
  const workers: ReturnType<typeof createWorker>[] = [];
  const recover = vi.fn();
  function createWorker() {
    return {
      onmessage: null as Worker["onmessage"],
      onmessageerror: null as Worker["onmessageerror"],
      onerror: null as Worker["onerror"],
      terminate: vi.fn(),
      postMessage: vi.fn<(wire: Wire) => void>(),
    };
  }
  return {
    workers, recover, saved: () => saved,
    difficulty(depth: PracticeDepth) { context = { ...context!, depth }; },
    exit() { context = null; },
    start: () => preparePracticeRequest({
      snapshot: context!, currentContext: () => context, createWorker: () => {
        const worker = createWorker();
        workers.push(worker);
        return worker;
      },
      legalMove: san => san === "e5", accept: san => { saved += " " + san; }, recover, retry: false,
    }),
  };
}

describe("practice request lifecycle", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

  it("does not create a worker when a cancelled dispatch callback is already queued", () => {
    const timers = vi.spyOn(globalThis, "setTimeout");
    const f = fixture();
    const cancel = f.start();
    const queued = timers.mock.calls.find(([, delay]) => delay === 320)![0] as () => void;
    f.exit();
    cancel();
    cancel();
    queued();
    vi.runAllTimers();
    expect(f.workers).toHaveLength(0);
    expect(f.saved()).toBe("1. e4");
    expect(f.recover).not.toHaveBeenCalled();
  });

  it("creates only the final worker after rapid difficulty changes before dispatch", () => {
    const f = fixture();
    const first = f.start();
    f.difficulty(1);
    // Obsolete context is checked even if effect cleanup arrives after this callback.
    vi.advanceTimersByTime(320);
    first("difficulty");
    const middle = f.start();
    f.difficulty(2);
    middle("difficulty");
    const latest = f.start();
    vi.advanceTimersByTime(320);
    expect(f.workers).toHaveLength(1);
    expect(f.workers[0].postMessage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ depth: 2 }));
    latest();
  });

  it("rejects a queued same-position reply when difficulty changes before cleanup", () => {
    const f = fixture();
    const cancel = f.start();
    vi.advanceTimersByTime(320);
    const old = f.workers[0];
    const wire = old.postMessage.mock.calls[0][0];
    const reply = old.onmessage!.bind(old as unknown as Worker);
    const error = old.onerror!.bind(old as unknown as Worker);
    f.difficulty(1);
    reply({ data: { ...wire, san: "e5" } } as MessageEvent);
    cancel("difficulty");
    error({} as ErrorEvent);
    expect(f.saved()).toBe("1. e4");
    expect(f.recover).not.toHaveBeenCalled();
    expect(old.terminate).toHaveBeenCalledTimes(1);

    f.start();
    vi.advanceTimersByTime(320);
    const next = f.workers[1];
    const nextWire = next.postMessage.mock.calls[0][0];
    expect(nextWire).toMatchObject({ generation: wire.generation, fen: wire.fen, depth: 1 });
    expect(nextWire.requestId).not.toBe(wire.requestId);
    const current = next.onmessage!.bind(next as unknown as Worker);
    reply({ data: null } as MessageEvent);
    current({ data: { ...wire, san: ["bad"] } } as MessageEvent);
    expect(f.saved()).toBe("1. e4");
    current({ data: { ...nextWire, san: "e5" } } as MessageEvent);
    current({ data: { ...nextWire, san: "e5" } } as MessageEvent);
    expect(f.saved()).toBe("1. e4 e5");
    expect(next.terminate).toHaveBeenCalledTimes(1);
    expect(f.recover).not.toHaveBeenCalled();
  });
});

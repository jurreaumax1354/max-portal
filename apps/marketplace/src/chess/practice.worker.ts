import { selectDoctrineMove } from "./maxChessDoctrine";
import { hasPracticeIdentity, isPracticeDepth, type PracticeIdentity } from "./practice";

self.onmessage = ({ data }: MessageEvent<unknown>) => {
  if (!hasPracticeIdentity(data)) return;
  const { requestId, generation, fen, depth } = data as PracticeIdentity & { fen?: unknown; depth?: unknown };
  const san = typeof fen === "string" && isPracticeDepth(depth) ? selectDoctrineMove(fen, depth) : null;
  self.postMessage({ requestId, generation, san });
};

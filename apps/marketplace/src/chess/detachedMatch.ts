import { Chess, type Move } from "chess.js";
import type { MatchSnapshot } from "./localMatchAuthority";
import { ending } from "./match";
import { replayFacts } from "./recordedMoveTotals";

const source = "max-chess/local-authority/v1";
const classification = "synthetic-unofficial";
const method = "max-chess/replay-totals/v1";

async function digest(text: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

// Trusted producer only. The snapshot contract has no match creation or completion times.
export async function detachMatch(snapshot: MatchSnapshot) {
  const text = JSON.stringify({ source, classification, recordedAt: new Date().toISOString(), snapshot });
  return Object.freeze({ text, digest: await digest(text) });
}

function requireValid(valid: unknown): asserts valid {
  if (!valid) throw new Error("REJECTED: inconsistent synthetic match evidence");
}

function freeze<T>(value: T): T {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

// Reconstruct each transition, including automatic endings that depend on prior positions.
function reconstruct(match: MatchSnapshot) {
  const board = new Chess();
  const moves: Move[] = [];
  const ids = new Set<string>();
  const { seats, history } = match;
  requireValid(typeof match.matchId === "string" && match.matchId.trim() &&
    typeof seats.w === "string" && seats.w.trim() && typeof seats.b === "string" &&
    seats.b.trim() && seats.w !== seats.b && board.fen() === match.initialFen &&
    Array.isArray(history) && history.length <= 300 && match.version === history.length + 1);
  for (const move of history) {
    requireValid(!ending(board) && move.side === board.turn() && seats[board.turn()] === move.playerId &&
      move.ply === moves.length + 1 && move.version === move.ply + 1 &&
      typeof move.commandId === "string" && move.commandId.trim() && !ids.has(move.commandId) &&
      typeof move.san === "string");
    const applied = board.move(move.san, { strict: true });
    requireValid(applied.san === move.san && applied.after === move.fen);
    moves.push(applied);
    ids.add(move.commandId);
  }
  const outcome = ending(board) ?? null;
  requireValid(board.fen() === match.fen && match.turn === (outcome ? null : board.turn()) &&
    match.status === (outcome ? "completed" : "active") &&
    JSON.stringify(match.outcome) === JSON.stringify(outcome));
  return moves;
}

function derive(snapshot: MatchSnapshot, moves: Move[], recordId: string, through: number) {
  requireValid(Number.isSafeInteger(through) && through >= 0 && through <= moves.length);
  const events = moves.slice(0, through).map((move, i) => ({
    ply: i + 1, color: move.color, capturedPiece: move.captured,
    promotion: move.promotion, check: /[+#]$/.test(move.san),
  }));
  return freeze({
    id: crypto.randomUUID(), createdAt: new Date().toISOString(), method, classification,
    recordId, matchId: snapshot.matchId, version: snapshot.version, through,
    kind: "DERIVED_ANALYSIS" as const, deterministic: true, independentlyVerified: false,
    totals: replayFacts(events, through),
  });
}

type Analysis = ReturnType<typeof derive>;

// The expected digest must arrive from the trusted producer, never from the input document.
export async function verifyMatch(text: string, expectedDigest: string) {
  if (!expectedDigest || !text) throw new Error("UNVERIFIED: missing source or digest");
  requireValid(await digest(text) === expectedDigest);
  let record;
  let moves: Move[];
  try {
    record = JSON.parse(text) as { source: string; classification: string; recordedAt: string; snapshot: MatchSnapshot };
    requireValid(record.source === source && record.classification === classification &&
      new Date(record.recordedAt).toISOString() === record.recordedAt);
    moves = reconstruct(record.snapshot);
  } catch {
    throw new Error("REJECTED: invalid source or move history");
  }
  const { snapshot, recordedAt } = freeze(record);
  const issued = new Set<Analysis>();
  return Object.freeze({
    status: "VERIFIED_SOURCE" as const, recordId: expectedDigest, source, classification, recordedAt, snapshot,
    analyse(through = moves.length) {
      const analysis = derive(snapshot, moves, expectedDigest, through);
      issued.add(analysis);
      return analysis;
    },
    // Local issuance only: copied, relabelled or imported analyses cannot be attached.
    accepts(analysis: Analysis) {
      return issued.has(analysis) && analysis.method === method && analysis.recordId === expectedDigest &&
        analysis.matchId === snapshot.matchId && analysis.classification === classification;
    },
  });
}

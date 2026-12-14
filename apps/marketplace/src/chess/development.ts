import { Chess, type Color, type Move } from "chess.js";
import { originsOf, roleMap } from "./careers";
import { buildEvents } from "./events";
import { archetypes } from "./archetypes";
import { evaluateDoctrineTelemetry } from "./maxChessDoctrine";

export const version = "development/2";
export type RecordSource = {
  id: string;
  number: number;
  side: Color;
  startFen: string;
  pgn?: string;
  moves: { san: string; color: Color; number: number }[];
};
const value = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const round = (n: number) => Number(n.toFixed(2));
const tags = (pgn = "") => {
  const headers = new Map<string, string>();
  for (const line of pgn.trimStart().split(/\r?\n/)) {
    const tag = line.trim().match(/^\[(\w+)\s+"(.*)"\]$/);
    if (!tag) break;
    headers.set(tag[1], tag[2]);
  }
  return headers;
};

// Rebuild from the review's canonical SAN, including older snapshots without source PGN.
export function analyze(record: RecordSource) {
  const { side, startFen, id, number } = record;
  const board = new Chess(startFen);
  const origins = originsOf(board);
  const initial = roleMap(board, origins);
  const own = side === "w" ? "white" : "black";
  const sign = side === "w" ? 1 : -1;
  let prior = evaluateDoctrineTelemetry(startFen);
  const lastRoles = new Map<string, string[]>();
  const moves = record.moves.map((entry) => {
    const move = board.move(entry.san, { strict: true });
    const { before, color, san } = move;
    if (entry.color !== color || entry.number !== Number(before.split(" ")[5]) || san !== entry.san)
      throw Error("Record mismatch");
    return move;
  });
  const events = buildEvents(moves, id).map((event, index) => {
    const move = moves[index];
    const { lineage, captured, rook, changes, color, after } = event;
    const { roles, targets } = changes.find((change) => change.origin === lineage)!.next!;
    const next = evaluateDoctrineTelemetry(after);
    const pressure = round(sign * (next.pressureScore - prior.pressureScore));
    const danger = prior.kingRingDanger[own];
    const relief = danger - next.kingRingDanger[own];
    const mover = color === "w" ? "white" : "black";
    const moverRelief = prior.kingRingDanger[mover] - next.kingRingDanger[mover];
    const whiteDelta = round(next.pressureScore - prior.pressureScore);
    prior = next;
    const supported = event.defenders.length > 0;
    const exposed = !supported && event.challengers.length > 0;
    const forcing = !!captured || event.check;
    const balance = sign * event.material;
    const previous = lastRoles.get(lineage);
    lastRoles.set(lineage, roles);
    return {
      version,
      game: id,
      number,
      ply: event.ply,
      fullmove: record.moves[index].number,
      evidence: event,
      move,
      lineage,
      rook,
      captured,
      pressure,
      danger,
      relief,
      balance,
      forcing,
      supported,
      exposed,
      roles,
      previous,
      targets,
      changes,
      moverRelief,
      whiteDelta,
      score: next.pressureScore,
      repeated: !!previous,
    };
  });
  if (!events.length) throw Error("No moves");
  const turns = events.filter((e) => e.move.color === side);
  const headers = tags(record.pgn);
  const result = headers.get("Result") ?? record.pgn?.trim().match(/(?:^|\s)(1-0|0-1|1\/2-1\/2)$/)?.[1];
  const outcome =
    result === "1/2-1/2"
      ? "Draw"
      : result === "1-0" || result === "0-1"
        ? result === (side === "w" ? "1-0" : "0-1")
          ? "Win"
          : "Loss"
        : "Unknown";
  return {
    id,
    number,
    side,
    moves,
    initial,
    events,
    turns,
    outcome,
    opponent: headers.get(side === "w" ? "Black" : "White") || "Unknown",
    reversals: events.filter((e, i) => i > 0 && events[i - 1].whiteDelta * e.whiteDelta < 0),
    volatility: round(events.reduce((sum, e) => sum + Math.abs(e.pressure), 0) / events.length),
    pivot: events.reduce((a, b) => (Math.abs(a.pressure) >= Math.abs(b.pressure) ? a : b)),
  };
}
export type Analysis = ReturnType<typeof analyze>;
export type Frame = Analysis["events"][number];

type Rule = { label: string; method: string; hit: (e: Frame) => boolean; eligible?: (e: Frame) => boolean };
const rank = (m: Move) => (m.color === "w" ? Number(m.to[1]) : 9 - Number(m.to[1]));
const diagonal = ({ from, to }: Move) =>
  Math.abs(from.charCodeAt(0) - to.charCodeAt(0)) === Math.abs(Number(from[1]) - Number(to[1]));
const lens = (index: number, method: string, hit: Rule["hit"]): Rule => ({
  label: archetypes[index][0],
  method,
  hit,
});
export const lenses = [
  lens(0, "Capture on d4, d5, e4 or e5", (e) => !!e.captured && /^[de][45]$/.test(e.move.to)),
  lens(1, "Same knight moves again", (e) => e.move.piece === "n" && e.repeated),
  lens(
    2,
    "Rook on the same file as another friendly rook",
    (e) =>
      e.move.piece === "r" &&
      new Chess(e.move.after)
        .findPiece({ type: "r", color: e.move.color })
        .some((s) => s !== e.move.to && s[0] === e.move.to[0]),
  ),
  lens(
    3,
    "Diagonal travel of at least three ranks",
    (e) => diagonal(e.move) && Math.abs(Number(e.move.to[1]) - Number(e.move.from[1])) >= 3,
  ),
  lens(
    4,
    "Supported pawn advance on a, b, g or h",
    (e) => e.move.piece === "p" && e.supported && /^[abgh]/.test(e.move.to),
  ),
  lens(
    5,
    "Knight enters the opposing half and attacks a piece",
    (e) => e.move.piece === "n" && rank(e.move) >= 5 && e.roles.includes("Attacker"),
  ),
  lens(6, "Supported quiet diagonal move", (e) => !e.forcing && diagonal(e.move) && e.supported),
  lens(7, "Danger around own king falls", (e) => e.moverRelief > 0),
  lens(8, "Pawn capture changes file", (e) => e.move.piece === "p" && !!e.captured),
  lens(
    9,
    "Quiet one-file lateral shift",
    (e) =>
      !e.forcing &&
      e.move.from[1] === e.move.to[1] &&
      Math.abs(e.move.from.charCodeAt(0) - e.move.to.charCodeAt(0)) === 1,
  ),
  lens(10, "Moved piece joins an attack on an enemy piece", (e) => e.roles.includes("Coordinator")),
  lens(
    11,
    "Queen or rook increases net pressure with check",
    (e) =>
      /[qr]/.test(e.move.piece) &&
      (e.move.color === "w" ? e.whiteDelta : -e.whiteDelta) > 0 &&
      /[+#]$/.test(e.move.san),
  ),
];
export const signatures: Rule[] = [
  { label: "Forcing", method: "Capture or check versus quiet move", hit: (e) => e.forcing },
  { label: "Activity", method: "Same lineage moves again", hit: (e) => e.repeated },
  {
    label: "Space",
    method: "Pawn reaches opposing half",
    hit: (e) => e.move.piece === "p" && rank(e.move) >= 5,
  },
  {
    label: "Pressure",
    method: "Weighted net attack score rises for reviewed side",
    hit: (e) => e.pressure > 0,
  },
  {
    label: "Pressure response",
    method: "Opponent attacks around own king fall from nonzero",
    eligible: (e) => e.danger > 0,
    hit: (e) => e.relief > 0,
  },
  { label: "Exposure", method: "Arrival square attacked and undefended", hit: (e) => e.exposed },
  { label: "Exchange", method: "Recorded capture", hit: (e) => !!e.captured },
  {
    label: "Recovery",
    method: "Material deficit erased on this turn (1/3/3/5/9)",
    eligible: (e) => materialBefore(e) < 0,
    hit: (e) => e.balance >= 0,
  },
  {
    label: "Conversion",
    method: "Checkmate while ahead before moving",
    eligible: (e) => materialBefore(e) > 0,
    hit: (e) => e.move.san.endsWith("#"),
  },
  {
    label: "Role change",
    method: "Observed role set differs from this piece’s previous move",
    eligible: (e) => e.repeated,
    hit: (e) => e.roles.join() !== e.previous?.join(),
  },
];
function materialBefore(e: Frame) {
  return (
    e.balance -
    (e.move.captured ? value[e.move.captured] : 0) -
    (e.move.promotion ? value[e.move.promotion] - 1 : 0)
  );
}
export const roles: Rule[] = ["Attacker", "Protector", "Coordinator", "Blocker"].map((label, i) => ({
  label,
  method: [
    "Attacks an enemy piece",
    "Covers a friendly piece",
    "Shares an enemy target",
    "Pawn directly faces an opposing pawn",
  ][i],
  hit: (e) => e.roles.includes(label),
}));

export function historyFor(games: Analysis[], rule: Rule, piece = "") {
  const rows = games.map((game) => {
    const eligible = game.turns.filter(
      (e) => (!piece || e.move.piece === piece) && (!rule.eligible || rule.eligible(e)),
    );
    const support: Frame[] = [],
      counter: Frame[] = [];
    for (const turn of eligible) (rule.hit(turn) ? support : counter).push(turn);
    return {
      game,
      support,
      counter,
      rate: eligible.length ? support.length / eligible.length : null,
      sufficient: eligible.length >= 3,
    };
  });
  const usable = rows.filter((row) => row.sufficient);
  const present = usable.map((row) => row.support.length > 0);
  const count = present.filter(Boolean).length;
  const split = Math.floor(present.length / 2);
  const early = present.slice(0, split),
    late = present.slice(split);
  const state =
    present.length < 3
      ? "Insufficient evidence"
      : count === 0
        ? "Not observed in qualifying games"
        : count === present.length
          ? "Recurring throughout"
          : !early.some(Boolean) && late.every(Boolean) && late.length >= 2
            ? "Emerging"
            : early.every(Boolean) && early.length >= 2 && !late.some(Boolean)
              ? "Declining"
              : count === 1
                ? "Isolated"
                : "Mixed · context may matter";
  return {
    version,
    piece,
    type: rule.label,
    method: rule.method,
    rows,
    state,
    count,
    sample: present.length,
    contradictory: count > 0 && count < present.length,
  };
}

export function compare(a: Analysis, b: Analysis) {
  const key = (e: Frame) => e.move.before.split(" ").slice(0, 4).join(" ");
  const positions = new Map(b.turns.map((e) => [key(e), e]));
  const same = a.turns.flatMap((e) => {
    const match = positions.get(key(e));
    return match ? [[e, match] as const] : [];
  });
  const danger = new Map(b.turns.filter((e) => e.danger > 0).map((e) => [e.danger, e]));
  const responses = a.turns.flatMap((e) => {
    const match = danger.get(e.danger);
    return match ? [[e, match] as const] : [];
  });
  return { same, responses };
}

/** Compare like-for-like opportunities, retaining source frames even when evidence is sparse. */
export function developmentWindows(history: ReturnType<typeof historyFor>) {
  const qualifying = history.rows.filter((row) => row.sufficient);
  const split = Math.floor(qualifying.length / 2);
  function window(rows: typeof qualifying) {
    const support = rows.flatMap((row) => row.support);
    const counter = rows.flatMap((row) => row.counter);
    const opportunities = support.length + counter.length;
    return {
      games: rows.map((row) => row.game.number),
      support,
      counter,
      opportunities,
      rate: opportunities ? support.length / opportunities : null,
    };
  }
  const early = window(qualifying.slice(0, split));
  const late = window(qualifying.slice(split));
  const change =
    qualifying.length >= 3 && early.rate !== null && late.rate !== null
      ? Math.round((late.rate - early.rate) * 100)
      : null;
  return { early, late, change };
}

/** Partition a reviewed side's turns so overlapping hypotheses never double-count a move. */
export function lensOverlap(events: Frame[], side: Color, first: number, second: number) {
  const result = {
    both: [] as Frame[],
    firstOnly: [] as Frame[],
    secondOnly: [] as Frame[],
    neither: [] as Frame[],
  };
  for (const frame of events) {
    if (frame.move.color !== side) continue;
    const a = lenses[first].hit(frame),
      b = lenses[second].hit(frame);
    result[a ? (b ? "both" : "firstOnly") : b ? "secondOnly" : "neither"].push(frame);
  }
  return result;
}

/** Compare a legal one-ply alternative at a recorded decision without touching replay or draft state. */
export function practiceMove(frame: Frame, san: string) {
  const board = new Chess(frame.move.before);
  const move = board.move(san, { strict: true });
  const telemetry = evaluateDoctrineTelemetry(move.after);
  const sign = move.color === "w" ? 1 : -1;
  const own = move.color === "w" ? "white" : "black";
  return {
    san: move.san,
    after: move.after,
    pressure: round(sign * (telemetry.pressureScore - evaluateDoctrineTelemetry(move.before).pressureScore)),
    danger: telemetry.kingRingDanger[own],
    replies: board.moves().length,
  };
}

import type { Color, Move } from "chess.js";
import { analyze, lenses, type Analysis, type Frame } from "./development";

// Use the same checked SAN reconstruction as a customer review, without creating a draft.
export function matchEvidence(moves: Move[], source: string) {
  return analyze({
    id: source,
    number: 1,
    startFen: moves[0].before,
    side: "w",
    moves: moves.map((m) => ({ san: m.san, number: Number(m.before.split(" ")[5]), color: m.color })),
  });
}

export function careerOf(game: Analysis, origin: string) {
  const initial = game.initial.get(origin)!;
  const events = game.events.flatMap((frame) => {
    const change = frame.changes.find((c) => c.origin === origin);
    if (!change) return [];
    const { prior, next } = change;
    const gained = next?.roles.filter((r) => !prior.roles.includes(r)) ?? [];
    const lost = prior.roles.filter((r) => !next?.roles.includes(r));
    const fact = !next
      ? "Captured"
      : frame.rook === origin
        ? "Castled rook"
        : frame.lineage !== origin
          ? "Stationary"
          : frame.move.promotion
            ? `Promoted to ${frame.move.promotion.toUpperCase()}`
            : "Moved";
    return [{ frame, fact, prior, next, gained, lost }];
  });
  // Count positions, including the origin at ply zero. A capture ends the run
  // before the capturing position; moving without changing roles continues it.
  let since = 0;
  let roles = initial.roles;
  const spans: { start: number; end: number; roles: string[] }[] = [];
  for (const event of events) {
    if (event.next && !event.gained.length && !event.lost.length) continue;
    if (roles.length) spans.push({ start: since, end: event.frame.ply - 1, roles });
    since = event.frame.ply;
    roles = event.next?.roles ?? [];
  }
  if (roles.length) spans.push({ start: since, end: game.events.length, roles });
  const longest = spans.sort((a, b) => b.end - b.start - (a.end - a.start))[0];
  return { initial, events, longest };
}

// Equal, non-overlapping windows count the moving side's own opportunities.
export function lensStory(events: Frame[], side: Color, index: number) {
  const turns = events.filter((e) => e.move.color === side);
  const rule = lenses[index];
  const support = turns.filter(rule.hit);
  const counter = turns.filter((e) => !rule.hit(e));
  const size = Math.floor(turns.length / 2);
  const early = turns.slice(0, size).filter(rule.hit).length;
  const late = turns.slice(turns.length - size).filter(rule.hit).length;
  const trend =
    size < 3
      ? "Insufficient turns"
      : early < late
        ? "More frequent later"
        : early > late
          ? "Less frequent later"
          : early
            ? "Equal counts"
            : "Absent in both windows";
  return { rule, support, counter, size, early, late, trend };
}

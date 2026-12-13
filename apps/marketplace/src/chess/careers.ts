import { Chess, type Move, type Square } from "chess.js";

// An origin identifies one piece only within its source record, even after promotion.
export function originsOf(board: Chess) {
  const origins = new Map<Square, string>();
  for (const p of board.board().flat()) if (p) origins.set(p.square, `${p.color}${p.type}@${p.square}`);
  return origins;
}

export function advanceOrigins(origins: Map<Square, string>, move: Move) {
  const { from, to } = move;
  const lineage = origins.get(from)!;
  const taken = move.isEnPassant() ? (`${to[0]}${from[1]}` as Square) : to;
  const captured = origins.get(taken);
  origins.delete(taken);
  origins.delete(from);
  origins.set(to, lineage);
  let rook: string | undefined;
  if (move.isKingsideCastle() || move.isQueensideCastle()) {
    const short = move.isKingsideCastle();
    const corner = `${short ? "h" : "a"}${from[1]}` as Square;
    rook = origins.get(corner)!;
    origins.delete(corner);
    origins.set(`${short ? "f" : "d"}${from[1]}` as Square, rook);
  }
  return { lineage, captured, rook };
}

type Sample = { square: Square; roles: string[]; targets: Square[] };
// Geometric coverage, including pinned pieces. Each role is a hypothesis, not a legal move or intent.
export function roleMap(board: Chess, origins: Map<Square, string>) {
  const samples = new Map<string, Sample>();
  const pieces = board
    .board()
    .flat()
    .filter((p) => p !== null);
  for (const { square } of pieces) samples.set(origins.get(square)!, { square, roles: [], targets: [] });
  for (const target of pieces) {
    for (const side of ["w", "b"] as const) {
      const attackers = board.attackers(target.square, side);
      for (const square of attackers) {
        const sample = samples.get(origins.get(square)!)!;
        sample.targets.push(target.square);
        const role = target.color === side ? "Protector" : "Attacker";
        if (!sample.roles.includes(role)) sample.roles.push(role);
        if (role === "Attacker" && attackers.length > 1 && !sample.roles.includes("Coordinator"))
          sample.roles.push("Coordinator");
      }
    }
    if (target.type === "p") {
      const ahead = board.get(
        `${target.square[0]}${Number(target.square[1]) + (target.color === "w" ? 1 : -1)}` as Square,
      );
      if (ahead?.type === "p" && ahead.color !== target.color)
        samples.get(origins.get(target.square)!)!.roles.push("Blocker");
    }
  }
  for (const sample of samples.values()) sample.roles.sort();
  return samples;
}

export function roleChanges(before: Map<string, Sample>, after: Map<string, Sample>) {
  return Array.from(before, ([origin, prior]) => ({ origin, prior, next: after.get(origin) })).filter(
    ({ prior, next }) => !next || prior.square !== next.square || prior.roles.join() !== next.roles.join(),
  );
}

// The HUD knows only this validated transition. Never infer earlier lineage from a shared position.
export function localRoles(move: Move) {
  const board = new Chess(move.before);
  const origins = originsOf(board);
  const prior = roleMap(board, origins);
  const { lineage } = advanceOrigins(origins, move);
  const next = roleMap(new Chess(move.after), origins);
  return { before: prior.get(lineage)!, after: next.get(lineage)! };
}

export const describeRoles = (roles: string[]) => roles.join(" + ") || "No observed role";

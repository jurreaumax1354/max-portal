import type { MatchSnapshot, MoveCommand } from "./localMatchAuthority";

// Read-only reconciliation of a queued command with a fresh authority snapshot.
// Absence from history is not evidence that a request was delivered or rejected.
export function commandReceipt(snapshot: MatchSnapshot, command: MoveCommand) {
  if (command.matchId !== snapshot.matchId) return "wrong-match";
  const accepted = snapshot.history.find(move => move.commandId === command.commandId);
  if (!accepted) return "unconfirmed";
  // Compare the canonical SAN as well as the key: a reused ID must not confirm another move.
  return accepted.playerId === command.playerId && accepted.version === command.expectedVersion + 1 &&
    accepted.san === command.san ? "accepted" : "conflict";
}

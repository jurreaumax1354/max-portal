import { Chess, type Color } from "chess.js";
import { ending } from "./match";

/** The bootstrap owns these in-process handles. A player ID alone grants no access. */
export type SyntheticPlayer = Readonly<{ playerId: string }>;

export type MoveCommand = Readonly<{
  commandId: string;
  matchId: string;
  playerId: string;
  expectedVersion: number;
  san: string;
}>;

export type MatchMove = Readonly<{
  ply: number;
  version: number;
  commandId: string;
  playerId: string;
  side: Color;
  san: string;
  fen: string;
}>;

export type MatchSnapshot = Readonly<{
  matchId: string;
  status: "waiting" | "active" | "completed";
  version: number;
  seats: Readonly<{ w: string; b: string | null }>;
  initialFen: string;
  fen: string;
  turn: Color | null;
  history: readonly MatchMove[];
  outcome: Readonly<{ result: string; reason: string }> | null;
}>;

type Rejection = "unknown-match" | "unknown-player" | "invalid-assignment" | "match-full" |
  "not-ready" | "not-connected" | "invalid-command" | "duplicate-command" |
  "stale-version" | "out-of-turn" | "illegal-move" | "match-completed";
type Result<T> = { ok: true; value: T } | { ok: false; code: Rejection };
const reject = (code: Rejection): Result<never> => ({ ok: false, code });

export interface LocalMatchAuthority {
  create(player: SyntheticPlayer): Result<MatchSnapshot>;
  join(matchId: string, player: SyntheticPlayer): Result<MatchSnapshot>;
  disconnect(matchId: string, player: SyntheticPlayer): Result<MatchSnapshot>;
  reconnect(matchId: string, player: SyntheticPlayer): Result<MatchSnapshot>;
  move(player: SyntheticPlayer, command: MoveCommand): Result<MatchSnapshot>;
}

type Match = {
  id: string;
  board: Chess;
  initialFen: string;
  white: string;
  black: string | null;
  connected: Set<string>;
  version: number;
  history: MatchMove[];
  outcome: MatchSnapshot["outcome"];
};

let matchSequence = 0;

function snapshot(match: Match): Result<MatchSnapshot> {
  const status = match.outcome ? "completed" : match.black === null ? "waiting" : "active";
  return {
    ok: true,
    value: {
      matchId: match.id, status, version: match.version,
      seats: { w: match.white, b: match.black },
      initialFen: match.initialFen, fen: match.board.fen(),
      turn: status === "active" ? match.board.turn() : null,
      history: match.history.map(move => ({ ...move })),
      outcome: match.outcome && { ...match.outcome },
    },
  };
}

/** Build one disposable authority and issue handles to a trusted synthetic harness. */
export function createLocalMatchAuthority(playerIds: readonly string[]): {
  authority: LocalMatchAuthority;
  players: ReadonlyMap<string, SyntheticPlayer>;
} {
  const players = new Map<string, SyntheticPlayer>();
  const identities = new WeakMap<SyntheticPlayer, string>();
  for (const id of playerIds) {
    if (typeof id !== "string" || !id.trim() || players.has(id)) throw new Error("Invalid synthetic roster.");
    const player = Object.freeze({ playerId: id });
    identities.set(player, id);
    players.set(id, player);
  }
  const matches = new Map<string, Match>();
  const acceptedCommands = new Set<string>();
  const seat = (match: Match, id: string): Color | null =>
    match.white === id ? "w" : match.black === id ? "b" : null;

  function connect(matchId: string, player: SyntheticPlayer, connected: boolean): Result<MatchSnapshot> {
    const match = matches.get(matchId);
    if (!match) return reject("unknown-match");
    const id = identities.get(player);
    if (id === undefined) return reject("unknown-player");
    if (!seat(match, id)) return reject("invalid-assignment");
    if (connected) match.connected.add(id);
    else match.connected.delete(id);
    return snapshot(match);
  }

  const authority: LocalMatchAuthority = {
    create(player) {
      const id = identities.get(player);
      if (id === undefined) return reject("unknown-player");
      const board = new Chess();
      const match: Match = {
        id: `local-match-${++matchSequence}`, board, initialFen: board.fen(),
        white: id, black: null, connected: new Set([id]), version: 0, history: [], outcome: null,
      };
      matches.set(match.id, match);
      return snapshot(match);
    },
    join(matchId, player) {
      const match = matches.get(matchId);
      if (!match) return reject("unknown-match");
      const id = identities.get(player);
      if (id === undefined) return reject("unknown-player");
      if (seat(match, id)) return reject("invalid-assignment");
      if (match.black !== null) return reject("match-full");
      match.black = id;
      match.connected.add(id);
      match.version++;
      return snapshot(match);
    },
    disconnect: (matchId, player) => connect(matchId, player, false),
    reconnect: (matchId, player) => connect(matchId, player, true),
    move(player, command) {
      if (!command || typeof command.commandId !== "string" || !command.commandId.trim() ||
          typeof command.matchId !== "string" || typeof command.playerId !== "string" ||
          !Number.isSafeInteger(command.expectedVersion) || command.expectedVersion < 0 ||
          typeof command.san !== "string" || !command.san.trim()) return reject("invalid-command");
      const match = matches.get(command.matchId);
      if (!match) return reject("unknown-match");
      const id = identities.get(player);
      if (id === undefined) return reject("unknown-player");
      const side = seat(match, id);
      if (!side || id !== command.playerId) return reject("invalid-assignment");
      if (acceptedCommands.has(command.commandId)) return reject("duplicate-command");
      if (match.outcome) return reject("match-completed");
      if (match.black === null) return reject("not-ready");
      if (!match.connected.has(id)) return reject("not-connected");
      if (command.expectedVersion !== match.version) return reject("stale-version");
      if (side !== match.board.turn()) return reject("out-of-turn");
      let applied;
      try {
        applied = match.board.move(command.san, { strict: true });
      } catch {
        return reject("illegal-move");
      }
      match.version++;
      match.history.push({
        ply: match.history.length + 1, version: match.version, commandId: command.commandId,
        playerId: id, side, san: applied.san, fen: applied.after,
      });
      acceptedCommands.add(command.commandId);
      match.outcome = ending(match.board) ?? null;
      return snapshot(match);
    },
  };
  return { authority, players };
}

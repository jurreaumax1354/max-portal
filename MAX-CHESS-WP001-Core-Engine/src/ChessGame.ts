import { Chess, validateFen } from "chess.js";
import type {
  GameResult,
  GameSnapshot,
  MoveInput,
  MoveRecord,
  ReplayFrame,
  GameStatus
} from "./types.js";

export class ChessDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ChessDomainError";
  }
}

/**
 * MAX-CHESS domain boundary.
 *
 * chess.js supplies the established rules implementation. MAX owns the
 * application-facing game lifecycle, evidence-friendly move records,
 * serialization boundary, and integration contract.
 */
export class ChessGame {
  private readonly chess: Chess;
  private readonly initialFen: string;

  constructor(fen?: string) {
    if (fen !== undefined) {
      const validation = validateFen(fen);
      if (!validation.ok) {
        throw new ChessDomainError(`Invalid FEN: ${validation.error}`);
      }
      this.chess = new Chess(fen);
      this.initialFen = fen;
    } else {
      this.chess = new Chess();
      this.initialFen = this.chess.fen();
    }
  }

  static fromPgn(pgn: string): ChessGame {
    const game = new ChessGame();
    try {
      game.chess.loadPgn(pgn);
    } catch (error) {
      throw new ChessDomainError(
        `Unable to import PGN: ${error instanceof Error ? error.message : String(error)}`
      );
    }
    return game;
  }

  fen(): string {
    return this.chess.fen();
  }

  pgn(): string {
    return this.chess.pgn();
  }

  legalMoves(square?: string): MoveRecord[] {
    const moves = square
      ? this.chess.moves({ square: square as never, verbose: true })
      : this.chess.moves({ verbose: true });

    return moves.map((move) => ({
      color: move.color,
      from: move.from,
      to: move.to,
      piece: move.piece,
      san: move.san,
      lan: move.lan,
      flags: move.flags,
      before: move.before,
      after: move.after,
      ...(move.captured ? { captured: move.captured } : {}),
      ...(move.promotion ? { promotion: move.promotion } : {})
    }));
  }

  play(input: MoveInput): MoveRecord {
    try {
      const move = this.chess.move({
        from: input.from,
        to: input.to,
        ...(input.promotion ? { promotion: input.promotion } : {})
      });

      return {
        color: move.color,
        from: move.from,
        to: move.to,
        piece: move.piece,
        san: move.san,
        lan: move.lan,
        flags: move.flags,
        before: move.before,
        after: move.after,
        ...(move.captured ? { captured: move.captured } : {}),
        ...(move.promotion ? { promotion: move.promotion } : {})
      };
    } catch (error) {
      throw new ChessDomainError(
        `Illegal move ${input.from}-${input.to}: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  undo(): MoveRecord | null {
    const move = this.chess.undo();
    if (!move) return null;

    return {
      color: move.color,
      from: move.from,
      to: move.to,
      piece: move.piece,
      san: move.san,
      lan: move.lan,
      flags: move.flags,
      before: move.before,
      after: move.after,
      ...(move.captured ? { captured: move.captured } : {}),
      ...(move.promotion ? { promotion: move.promotion } : {})
    };
  }

  status(): GameStatus {
    if (this.chess.isCheckmate()) return "checkmate";
    if (this.chess.isStalemate()) return "stalemate";
    if (this.chess.isDraw()) return "draw";
    if (this.chess.isCheck()) return "check";
    return "active";
  }

  result(): GameResult {
    if (this.chess.isCheckmate()) {
      return this.chess.turn() === "w" ? "0-1" : "1-0";
    }
    if (this.chess.isDraw()) return "1/2-1/2";
    return "*";
  }

  snapshot(): GameSnapshot {
    return {
      fen: this.fen(),
      pgn: this.pgn(),
      turn: this.chess.turn(),
      status: this.status(),
      result: this.result(),
      check: this.chess.isCheck(),
      moveCount: this.chess.history().length,
      history: this.history()
    };
  }

  history(): MoveRecord[] {
    const verbose = this.chess.history({ verbose: true });
    return verbose.map((move) => ({
      color: move.color,
      from: move.from,
      to: move.to,
      piece: move.piece,
      san: move.san,
      lan: move.lan,
      flags: move.flags,
      before: move.before,
      after: move.after,
      ...(move.captured ? { captured: move.captured } : {}),
      ...(move.promotion ? { promotion: move.promotion } : {})
    }));
  }

  replay(): ReplayFrame[] {
    const replay = new Chess(this.initialFen);
    const frames: ReplayFrame[] = [];
    const moves = this.history();

    moves.forEach((record, index) => {
      const move = replay.move({
        from: record.from,
        to: record.to,
        ...(record.promotion ? { promotion: record.promotion } : {})
      });

      const resultingFen = replay.fen();
      if (resultingFen !== record.after) {
        throw new ChessDomainError(
          `Replay integrity failure at ply ${index + 1}: expected ${record.after}, got ${resultingFen}`
        );
      }

      frames.push({
        ply: index + 1,
        move: record,
        fen: resultingFen
      });
    });

    return frames;
  }

  static validateFen(fen: string): { ok: boolean; error?: string } {
    const result = validateFen(fen);
    return result.ok ? { ok: true } : { ok: false, error: result.error };
  }
}

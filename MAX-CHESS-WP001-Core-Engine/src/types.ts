export type Color = "w" | "b";
export type PieceType = "k" | "q" | "r" | "b" | "n" | "p";
export type PromotionPiece = "q" | "r" | "b" | "n";
export type GameResult = "1-0" | "0-1" | "1/2-1/2" | "*";
export type GameStatus =
  | "active"
  | "check"
  | "checkmate"
  | "stalemate"
  | "draw";

export interface MoveInput {
  from: string;
  to: string;
  promotion?: PromotionPiece;
}

export interface MoveRecord {
  color: Color;
  from: string;
  to: string;
  piece: PieceType;
  san: string;
  lan: string;
  flags: string;
  before: string;
  after: string;
  captured?: PieceType;
  promotion?: PromotionPiece;
}

export interface GameSnapshot {
  fen: string;
  pgn: string;
  turn: Color;
  status: GameStatus;
  result: GameResult;
  check: boolean;
  moveCount: number;
  history: MoveRecord[];
}

export interface ReplayFrame {
  ply: number;
  move: MoveRecord;
  fen: string;
}

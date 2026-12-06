import type { Chess as ChessJsGame } from "chess.js";
import { Chess as Chess960Engine } from "chess.mjs";
import { Chess960 } from "chess.mjs/src/Chess960.js";

/** Keep Chess.js 1.x types at the UI boundary while using the Chess960-capable rules engine. */
export function createChess(fen?: string, chess960 = false): ChessJsGame {
  const game = fen
    ? new Chess960Engine(fen, { chess960 })
    : new Chess960Engine({ chess960 });
  return game as unknown as ChessJsGame;
}

export function generateChess960Fen(): string {
  return Chess960.generateStartPosition();
}

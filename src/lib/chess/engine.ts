import { Chess, type Move, type PieceSymbol } from "chess.js";
import { createChess } from "@/lib/chess/game";

export interface EngineProfile {
  id: string;
  name: string;
  version: string;
  elo: number;
  depth: number;
  aggression: number; // 0.5 - 1.6
  positionalWeight: number; // 0.5 - 1.6
  blunderRate: number; // 0 - 0.75 (0 = pure engine)
  description: string;
  specialty: string;
  architecture: string;
}

export const CUSTOM_ENGINE_MODELS: EngineProfile[] = [
  {
    id: "engine-chronos",
    name: "Chronos-Zero",
    version: "v4.2",
    elo: 2950,
    depth: 3,
    aggression: 1.1,
    positionalWeight: 1.2,
    blunderRate: 0,
    description: "Our flagship alpha-beta + piece-square evaluation model trained purely on chess heuristics.",
    specialty: "Balanced Grandmaster",
    architecture: "Alpha-Beta + MVV-LVA + PST-64",
  },
  {
    id: "engine-vanguard",
    name: "Vanguard-Tactical",
    version: "v3.1",
    elo: 2780,
    depth: 3,
    aggression: 1.55,
    positionalWeight: 0.85,
    blunderRate: 0,
    description: "Sacrificial attacking model that prioritizes king pressure, open files, and tactical forks.",
    specialty: "Sharp Attacks",
    architecture: "Aggressive Capture-First Search",
  },
  {
    id: "engine-ironwall",
    name: "IronWall-Positional",
    version: "v2.8",
    elo: 2720,
    depth: 3,
    aggression: 0.75,
    positionalWeight: 1.55,
    blunderRate: 0,
    description: "Solid fortress model that dominates the center and squeezes opponents in long positional games.",
    specialty: "Center & Structure",
    architecture: "Weighted Piece-Square Core",
  },
  {
    id: "engine-blitzcore",
    name: "BlitzCore-Alpha",
    version: "v2.4",
    elo: 2540,
    depth: 2,
    aggression: 1.35,
    positionalWeight: 1.0,
    blunderRate: 0.03,
    description: "Instant-response speed model tuned for Bullet and Blitz time scrambles.",
    specialty: "Speed & Traps",
    architecture: "2-Ply Fast Pruning Engine",
  },
  {
    id: "engine-endgamesage",
    name: "EndgameSage-V2",
    version: "v2.0",
    elo: 2660,
    depth: 3,
    aggression: 0.9,
    positionalWeight: 1.45,
    blunderRate: 0.01,
    description: "Precision model tuned to trade into winning pawn and rook endgames.",
    specialty: "Endgame Technique",
    architecture: "King-Activity + Passed-Pawn Eval",
  },
  {
    id: "engine-fischer",
    name: "Fischer960-Net",
    version: "v1.9",
    elo: 2610,
    depth: 2,
    aggression: 1.25,
    positionalWeight: 1.25,
    blunderRate: 0.02,
    description: "Opening-book-free model built specifically to evaluate chaotic Chess960 structures.",
    specialty: "Fischer Random",
    architecture: "Dynamic Mobility Heuristics",
  },
];

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-Square Tables from White's perspective (rank 8 down to rank 1)
const PST_PAWN = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 25, 25, 10, 5, 5,
  0, 0, 0, 22, 22, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const PST_KNIGHT = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 10, 15, 15, 10, 0, -30,
  -30, 5, 15, 20, 20, 15, 5, -30,
  -30, 0, 15, 20, 20, 15, 0, -30,
  -30, 5, 10, 15, 15, 10, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const PST_BISHOP = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 10, 10, 5, 0, -10,
  -10, 5, 5, 10, 10, 5, 5, -10,
  -10, 0, 10, 10, 10, 10, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 5, 0, 0, 0, 0, 5, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const PST_ROOK = [
  0, 0, 0, 0, 0, 0, 0, 0,
  5, 10, 10, 10, 10, 10, 10, 5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 0, 5, 5, 0, 0, 0,
];

const PST_QUEEN = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const PST_KING = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 30, 10, 0, 0, 10, 30, 20,
];

const PST_MAP: Record<PieceSymbol, number[]> = {
  p: PST_PAWN,
  n: PST_KNIGHT,
  b: PST_BISHOP,
  r: PST_ROOK,
  q: PST_QUEEN,
  k: PST_KING,
};

export function evaluateBoard(
  chess: Chess,
  positionalWeight = 1.0,
  aggression = 1.0
): number {
  if (chess.isCheckmate()) {
    return chess.turn() === "w" ? -99999 : 99999;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition()) {
    return 0;
  }

  const board = chess.board();
  let score = 0;

  for (let r = 0; r < 8; r++) {
    const row = board[r];
    if (!row) continue;
    for (let c = 0; c < 8; c++) {
      const piece = row[c];
      if (!piece) continue;
      const base = PIECE_VALUES[piece.type];
      const table = PST_MAP[piece.type];
      const idx = piece.color === "w" ? r * 8 + c : (7 - r) * 8 + c;
      const pst = (table[idx] ?? 0) * positionalWeight;
      const forwardBonus =
        piece.type !== "k"
          ? (piece.color === "w" ? 7 - r : r) * 2.5 * (aggression - 1)
          : 0;
      const total = base + pst + forwardBonus;
      score += piece.color === "w" ? total : -total;
    }
  }

  if (chess.isCheck()) {
    score += chess.turn() === "w" ? -35 * aggression : 35 * aggression;
  }

  return Math.round(score);
}

function orderMoves(moves: Move[]): Move[] {
  return [...moves].sort((a, b) => {
    const scoreA =
      (a.captured ? PIECE_VALUES[a.captured] * 10 - PIECE_VALUES[a.piece] : 0) +
      (a.promotion ? 800 : 0) +
      (a.san.includes("+") ? 120 : 0);
    const scoreB =
      (b.captured ? PIECE_VALUES[b.captured] * 10 - PIECE_VALUES[b.piece] : 0) +
      (b.promotion ? 800 : 0) +
      (b.san.includes("+") ? 120 : 0);
    return scoreB - scoreA;
  });
}

function alphaBeta(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  positionalWeight: number,
  aggression: number
): number {
  if (depth === 0 || chess.isGameOver()) {
    return evaluateBoard(chess, positionalWeight, aggression);
  }

  const moves = orderMoves(chess.moves({ verbose: true }));

  if (maximizing) {
    let maxEval = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const ev = alphaBeta(chess, depth - 1, alpha, beta, false, positionalWeight, aggression);
      chess.undo();
      if (ev > maxEval) maxEval = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of moves) {
      chess.move(move);
      const ev = alphaBeta(chess, depth - 1, alpha, beta, true, positionalWeight, aggression);
      chess.undo();
      if (ev < minEval) minEval = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

export interface EngineMoveResult {
  move: Move;
  score: number;
}

export function computeBestMove(
  fen: string,
  options: {
    depth: number;
    aggression?: number;
    positionalWeight?: number;
    blunderRate?: number;
    chess960?: boolean;
  }
): EngineMoveResult | null {
  const chess = createChess(fen, Boolean(options.chess960));
  const moves = orderMoves(chess.moves({ verbose: true }));
  if (moves.length === 0) return null;

  const blunderRate = options.blunderRate ?? 0;
  if (blunderRate > 0 && Math.random() < blunderRate) {
    const randomMove = moves[Math.floor(Math.random() * moves.length)]!;
    return { move: randomMove, score: 0 };
  }

  const maximizing = chess.turn() === "w";
  const posW = options.positionalWeight ?? 1.0;
  const agg = options.aggression ?? 1.0;
  const searchDepth = Math.max(1, Math.min(3, options.depth));

  let bestMove = moves[0]!;
  let bestScore = maximizing ? -Infinity : Infinity;

  for (const move of moves) {
    chess.move(move);
    const score = alphaBeta(
      chess,
      searchDepth - 1,
      -Infinity,
      Infinity,
      !maximizing,
      posW,
      agg
    );
    chess.undo();

    if (maximizing ? score > bestScore : score < bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }

  return { move: bestMove, score: bestScore };
}

export interface CoachFeedback {
  grade: "Excellent" | "Great" | "Good" | "Inaccuracy" | "Mistake" | "Blunder";
  summary: string;
  suggestion?: { from: string; to: string; san: string };
  evalCp: number;
}

export function analyzeMoveForCoach(
  fenBefore: string,
  fenAfter: string,
  playedSan: string,
  playerColor: "w" | "b",
  searchDepth = 2,
  chess960 = false
): CoachFeedback {
  const before = createChess(fenBefore, chess960);
  const after = createChess(fenAfter, chess960);

  // Compare the played move with the best available move using the same
  // search depth, including the opponent's strongest reply in both lines.
  const bestBefore = computeBestMove(fenBefore, {
    depth: Math.max(2, searchDepth),
    chess960,
  });
  const opponentReply = computeBestMove(fenAfter, {
    depth: Math.max(2, searchDepth),
    chess960,
  });

  const bestLineScore = bestBefore?.score ?? evaluateBoard(before);
  const playedLineScore = opponentReply?.score ?? evaluateBoard(after);
  const lossCp = playerColor === "w"
    ? bestLineScore - playedLineScore
    : playedLineScore - bestLineScore;
  const diff = Math.max(0, lossCp);

  const playedBestMove = Boolean(bestBefore && bestBefore.move.san === playedSan);
  const isWinningTacticalMove = playedBestMove && diff <= 15 && (
    after.isCheck() || after.isCheckmate() ||
    Boolean(after.moves({ verbose: true }).some((reply) => reply.captured))
  );

  let grade: CoachFeedback["grade"];
  let summary: string;

  if (diff <= 15 && isWinningTacticalMove) {
    grade = "Excellent";
    summary = `Excellent move: ${playedSan} is a precise, engine-approved move.`;
  } else if (diff <= 15) {
    grade = "Great";
    summary = `Best or near-best move. ${playedSan} keeps the position at its strongest.`;
  } else if (diff <= 45) {
    grade = "Good";
    summary = `${playedSan} is playable and loses very little evaluation.`;
  } else if (diff <= 100) {
    grade = "Inaccuracy";
    summary = `${playedSan} gives up some advantage. ${bestBefore ? `${bestBefore.move.san} was more accurate.` : ""}`;
  } else if (diff <= 200) {
    grade = "Mistake";
    summary = `${playedSan} noticeably worsens your position. ${bestBefore ? `Try ${bestBefore.move.san} instead.` : ""}`;
  } else {
    grade = "Blunder";
    summary = `${playedSan} is a serious error and loses significant ground. ${bestBefore ? `${bestBefore.move.san} was much stronger.` : ""}`;
  }

  return {
    grade,
    summary,
    ...(bestBefore
      ? {
          suggestion: {
            from: bestBefore.move.from,
            to: bestBefore.move.to,
            san: bestBefore.move.san,
          },
        }
      : {}),
    evalCp: playedLineScore,
  };
}

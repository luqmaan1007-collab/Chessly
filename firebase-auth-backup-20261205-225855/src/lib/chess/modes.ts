export type GameModeId =
  | "bullet"
  | "blitz"
  | "rapid"
  | "classical"
  | "fischer960"
  | "threecheck"
  | "koth";

export interface TimeControlPreset {
  id: string;
  label: string;
  mode: GameModeId;
  baseMs: number;
  incrementMs: number;
}

export interface GameModeConfig {
  id: GameModeId;
  name: string;
  shortName: string;
  description: string;
  eloCategory: "elo_bullet" | "elo_blitz" | "elo_rapid" | "elo_classical" | "elo_fischer";
  presets: TimeControlPreset[];
}

export const GAME_MODES: GameModeConfig[] = [
  {
    id: "bullet",
    name: "Bullet",
    shortName: "Bullet",
    description: "Ultra-fast intuition chess under 3 minutes.",
    eloCategory: "elo_bullet",
    presets: [
      { id: "1+0", label: "1 min", mode: "bullet", baseMs: 60_000, incrementMs: 0 },
      { id: "1+1", label: "1 | 1", mode: "bullet", baseMs: 60_000, incrementMs: 1_000 },
      { id: "2+1", label: "2 | 1", mode: "bullet", baseMs: 120_000, incrementMs: 1_000 },
    ],
  },
  {
    id: "blitz",
    name: "Blitz",
    shortName: "Blitz",
    description: "Fast-paced tactical battles with 3 to 5 minutes.",
    eloCategory: "elo_blitz",
    presets: [
      { id: "3+0", label: "3 min", mode: "blitz", baseMs: 180_000, incrementMs: 0 },
      { id: "3+2", label: "3 | 2", mode: "blitz", baseMs: 180_000, incrementMs: 2_000 },
      { id: "5+0", label: "5 min", mode: "blitz", baseMs: 300_000, incrementMs: 0 },
      { id: "5+3", label: "5 | 3", mode: "blitz", baseMs: 300_000, incrementMs: 3_000 },
    ],
  },
  {
    id: "rapid",
    name: "Rapid",
    shortName: "Rapid",
    description: "Balanced time to calculate tactics and endgames.",
    eloCategory: "elo_rapid",
    presets: [
      { id: "10+0", label: "10 min", mode: "rapid", baseMs: 600_000, incrementMs: 0 },
      { id: "10+5", label: "10 | 5", mode: "rapid", baseMs: 600_000, incrementMs: 5_000 },
      { id: "15+10", label: "15 | 10", mode: "rapid", baseMs: 900_000, incrementMs: 10_000 },
    ],
  },
  {
    id: "classical",
    name: "Classical",
    shortName: "Classical",
    description: "Deep strategic chess with 30 minutes per side.",
    eloCategory: "elo_classical",
    presets: [
      { id: "30+0", label: "30 min", mode: "classical", baseMs: 1_800_000, incrementMs: 0 },
      { id: "30+20", label: "30 | 20", mode: "classical", baseMs: 1_800_000, incrementMs: 20_000 },
    ],
  },
  {
    id: "fischer960",
    name: "Fischer Random (960)",
    shortName: "Chess960",
    description: "Randomized back-rank pieces — pure chess, zero opening memorization.",
    eloCategory: "elo_fischer",
    presets: [
      { id: "960-3+2", label: "3 | 2", mode: "fischer960", baseMs: 180_000, incrementMs: 2_000 },
      { id: "960-5+0", label: "5 min", mode: "fischer960", baseMs: 300_000, incrementMs: 0 },
      { id: "960-10+0", label: "10 min", mode: "fischer960", baseMs: 600_000, incrementMs: 0 },
    ],
  },
  {
    id: "threecheck",
    name: "Three-Check",
    shortName: "3-Check",
    description: "Deliver 3 checks to the enemy king to win immediately.",
    eloCategory: "elo_fischer",
    presets: [
      { id: "3c-3+0", label: "3 min", mode: "threecheck", baseMs: 180_000, incrementMs: 0 },
      { id: "3c-5+0", label: "5 min", mode: "threecheck", baseMs: 300_000, incrementMs: 0 },
    ],
  },
  {
    id: "koth",
    name: "King of the Hill",
    shortName: "KOTH",
    description: "March your king to the center squares (d4, e4, d5, e5) to claim victory.",
    eloCategory: "elo_fischer",
    presets: [
      { id: "koth-3+2", label: "3 | 2", mode: "koth", baseMs: 180_000, incrementMs: 2_000 },
      { id: "koth-5+0", label: "5 min", mode: "koth", baseMs: 300_000, incrementMs: 0 },
    ],
  },
];

export const KOTH_CENTER_SQUARES = new Set(["d4", "e4", "d5", "e5"]);

export function getGameMode(id: GameModeId): GameModeConfig {
  return GAME_MODES.find((m) => m.id === id) ?? GAME_MODES[1]!;
}

/**
 * Generates a valid Fischer Random (Chess960) starting FEN:
 * - Bishops on opposite-colored squares
 * - King strictly between the two rooks
 */
export function generateFischerRandomFen(): string {
  const backRank: string[] = Array(8).fill("");
  const lightSquares = [1, 3, 5, 7];
  const darkSquares = [0, 2, 4, 6];

  const b1 = lightSquares[Math.floor(Math.random() * lightSquares.length)]!;
  const b2 = darkSquares[Math.floor(Math.random() * darkSquares.length)]!;
  backRank[b1] = "b";
  backRank[b2] = "b";

  const emptyIndices = () => backRank.map((v, i) => (v === "" ? i : -1)).filter((i) => i !== -1);

  const qPool = emptyIndices();
  backRank[qPool[Math.floor(Math.random() * qPool.length)]!] = "q";

  const n1Pool = emptyIndices();
  backRank[n1Pool[Math.floor(Math.random() * n1Pool.length)]!] = "n";

  const n2Pool = emptyIndices();
  backRank[n2Pool[Math.floor(Math.random() * n2Pool.length)]!] = "n";

  const remaining = emptyIndices();
  backRank[remaining[0]!] = "r";
  backRank[remaining[1]!] = "k";
  backRank[remaining[2]!] = "r";

  const blackRank = backRank.join("");
  const whiteRank = blackRank.toUpperCase();
  return `${blackRank}/pppppppp/8/8/8/8/PPPPPPPP/${whiteRank} w - - 0 1`;
}

export function getInitialFenForMode(mode: GameModeId): string {
  if (mode === "fischer960") {
    return generateFischerRandomFen();
  }
  return "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
}

export function calculateEloDelta(
  playerElo: number,
  opponentElo: number,
  score: 1 | 0.5 | 0,
  kFactor = 32
): number {
  const expected = 1 / (1 + Math.pow(10, (opponentElo - playerElo) / 400));
  return Math.round(kFactor * (score - expected));
}

export function formatClock(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms));
  const totalSec = Math.floor(clamped / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (clamped < 10_000) {
    const tenths = Math.floor((clamped % 1000) / 100);
    return `0:${secs.toString().padStart(2, "0")}.${tenths}`;
  }
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
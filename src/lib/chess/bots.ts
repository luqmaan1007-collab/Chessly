export type BotTier =
  | "Beginner"
  | "Casual"
  | "Club"
  | "Advanced"
  | "Master"
  | "Grandmaster"
  | "Engine";

export interface ChessBot {
  id: string;
  name: string;
  elo: number;
  tier: BotTier;
  country: string;
  style: string;
  bio: string;
  depth: number;
  aggression: number;
  positionalWeight: number;
  blunderRate: number;
  accentHue: number;
}

const TIER_SEED: Array<{
  tier: BotTier;
  baseElo: number;
  step: number;
  depth: number;
  blunderBase: number;
  names: Array<[string, string, string, string]>; // [name, country, style, bio]
}> = [
  {
    tier: "Beginner",
    baseElo: 250,
    step: 25,
    depth: 1,
    blunderBase: 0.72,
    names: [
      ["Martin", "US", "Friendly", "Just learned how the knight hops and loves casual games."],
      ["Milo", "GB", "Curious", "Pushes pawns early and enjoys trading pieces."],
      ["Nora", "CA", "Relaxed", "Plays for fun and occasionally leaves a bishop undefended."],
      ["Toby", "AU", "Bold", "Loves moving the queen out on move two."],
      ["Lina", "DE", "Patient", "Takes time to develop pieces one by one."],
      ["Samir", "IN", "Playful", "Always looking for a sneaky check."],
      ["Chloe", "FR", "Creative", "Tries unusual flank openings every game."],
      ["Diego", "ES", "Eager", "Rushes pawns down the kingside."],
      ["Yuki", "JP", "Calm", "Prefers quiet moves and safe castles."],
      ["Amina", "EG", "Cheerful", "Enjoys long games with lots of trades."],
      ["Lucas", "BR", "Attacking", "Charges forward with every piece available."],
      ["Hana", "KR", "Methodical", "Still practicing basic checkmate patterns."],
      ["Owen", "GB", "Steady", "Focuses on protecting the king first."],
      ["Zara", "ZA", "Fearless", "Never turns down a piece capture."],
      ["Mateo", "AR", "Adventurous", "Loves knight forks when he spots them."],
    ],
  },
  {
    tier: "Casual",
    baseElo: 650,
    step: 25,
    depth: 1,
    blunderBase: 0.52,
    names: [
      ["Jimmy", "US", "Coffeehouse", "Plays quick café chess with sudden attacks."],
      ["Elena", "IT", "Classical", "Opens with e4 and aims for quick development."],
      ["Bram", "NL", "Solid", "Builds sturdy pawn chains in the center."],
      ["Sora", "JP", "Tactical", "Spots simple one-move forks and pins."],
      ["Kofi", "NG", "Energetic", "Loves open diagonals for both bishops."],
      ["freya", "NO", "Balanced", "Mixes solid defense with occasional gambits."],
      ["Ravi", "IN", "Sharp", "Enjoys tactical skirmishes in the middlegame."],
      ["Camille", "FR", "Graceful", "Aims for clean bishop pair endgames."],
      ["Tomas", "PL", "Direct", "Attacks the f7 square whenever possible."],
      ["Mei", "CN", "Cautious", "Defends carefully before counterattacking."],
      ["Dante", "MX", "Aggressive", "Sacrifices pawns for open files."],
      ["Nadia", "UA", "Resourceful", "Finds clever escapes when under pressure."],
      ["Kieran", "GB", "Practical", "Trades down when ahead in material."],
      ["Linh", "VN", "Nimble", "Uses knights to jump into outpost squares."],
      ["Marco", "ES", "Dynamic", "Keeps tension in the center as long as possible."],
    ],
  },
  {
    tier: "Club",
    baseElo: 1050,
    step: 25,
    depth: 1,
    blunderBase: 0.34,
    names: [
      ["Nelson", "US", "Queen-Heavy", "Relentlessly hunts weak squares with the queen."],
      ["Aarav", "IN", "Tactical", "Calculates two-move combinations cleanly."],
      ["Clara", "DE", "Positional", "Controls open files with doubled rooks."],
      ["Sven", "SE", "Solid", "Hard to crack in closed pawn structures."],
      ["Isabel", "ES", "Dynamic", "Plays active piece-play and sharp gambits."],
      ["Tariq", "TR", "Counterpuncher", "Invites attacks and strikes back in the center."],
      ["Min-Jun", "KR", "Disciplined", "Rarely drops a piece for free."],
      ["Bianca", "IT", "Creative", "Loves fianchettoed bishops and flank breaks."],
      ["Henrik", "NO", "Endgame", "Grinds small pawn advantages patiently."],
      ["Ananya", "IN", "Aggressive", "Launches kingside pawn storms."],
      ["Gael", "FR", "Flexible", "Adapts smoothly to any opening setup."],
      ["Piotr", "PL", "Sturdy", "Prefers d4 openings and solid structures."],
      ["Tessa", "NL", "Tactical", "Looks for discovered attacks and skewers."],
      ["Rafael", "BR", "Flair", "Enjoys dazzling sacrifices in open positions."],
      ["Yuna", "JP", "Precise", "Keeps every piece defended and coordinated."],
    ],
  },
  {
    tier: "Advanced",
    baseElo: 1450,
    step: 25,
    depth: 2,
    blunderBase: 0.2,
    names: [
      ["Antonio", "IT", "Classical", "Strong club tactician with clean calculation."],
      ["Wally", "US", "Pragmatic", "Punishes premature attacks ruthlessly."],
      ["Meera", "IN", "Positional", "Masters weak-square exploitation."],
      ["Lukas", "DE", "Structured", "Builds unstoppable queenside majorities."],
      ["Amelie", "FR", "Sharp", "Thrives in opposite-side castling battles."],
      ["Oskar", "SE", "Clinical", "Converts extra pawns with clean technique."],
      ["Farid", "AZ", "Tactical", "Spots hidden back-rank tactics immediately."],
      ["Levon", "AM", "Creative", "Finds unconventional rook lifts and maneuvers."],
      ["Hao", "CN", "Calculated", "Patiently prepares central breaks."],
      ["Sofia", "AR", "Aggressive", "Never hesitates to open lines against the king."],
      ["Rohan", "IN", "Dynamic", "Excels in imbalanced Sicilian-style structures."],
      ["Klara", "PL", "Solid", "Neutralizes attacks and takes over the endgame."],
      ["Jonas", "NO", "Universal", "Comfortable in both sharp and quiet positions."],
      ["Noor", "EG", "Resourceful", "Generates counterplay from difficult positions."],
      ["Caleb", "CA", "Direct", "Maintains relentless initiative."],
    ],
  },
  {
    tier: "Master",
    baseElo: 1850,
    step: 25,
    depth: 2,
    blunderBase: 0.1,
    names: [
      ["Isabel-FM", "ES", "FIDE Master", "Surgical middlegame planner with sharp tactics."],
      ["Viktor-IM", "UA", "Intl Master", "Deep positional understanding and rook endgames."],
      ["Arjun-FM", "IN", "FIDE Master", "Relentless attacker with concrete calculation."],
      ["Maren-WIM", "NO", "WIM", "Steely defender who punishes overextension."],
      ["Jules-IM", "FR", "Intl Master", "Elegant piece coordination and prophylaxis."],
      ["Kazuo-FM", "JP", "FIDE Master", "Hyper-accurate in tactical complications."],
      ["Daria-WGM", "PL", "WGM", "Dynamic counterattacker with sharp preparation."],
      ["Emre-IM", "TR", "Intl Master", "Dominates open files and dark-square complexes."],
      ["Nodir-IM", "UZ", "Intl Master", "Fearless in time trouble and sharp endgames."],
      ["Tarek-FM", "EG", "FIDE Master", "Strong central control and kingside initiatives."],
      ["Sienna-WIM", "AU", "WIM", "Clean technique in minor-piece endgames."],
      ["Matteo-IM", "IT", "Intl Master", "Creative exchange sacrifices for initiative."],
      ["Bastian-FM", "DE", "FIDE Master", "Rock-solid repertoire with zero weak squares."],
      ["Jin-IM", "KR", "Intl Master", "Fast, concrete, and ruthless in blitz."],
      ["Gabriel-IM", "BR", "Intl Master", "Aggressive tactical wizard."],
    ],
  },
  {
    tier: "Grandmaster",
    baseElo: 2250,
    step: 30,
    depth: 2,
    blunderBase: 0.04,
    names: [
      ["GM Magnus-V", "NO", "Universal", "Squeezes wins from microscopic endgame edges."],
      ["GM Hikaru-B", "US", "Speed Demon", "Lightning-fast intuition and tactical traps."],
      ["GM Pragga-X", "IN", "Prodigy", "Ice-cold calculation under heavy pressure."],
      ["GM Alireza-F", "FR", "Dynamic", "Explosive attacking instincts in any structure."],
      ["GM Fabiano-C", "US", "Classical", "Deep strategic preparation and concrete lines."],
      ["GM Ding-L", "CN", "Solid", "Unshakeable defense and surgical counterattacks."],
      ["GM Anish-G", "NL", "Positional", "Ironclad structure and razor-sharp precision."],
      ["GM Gukesh-D", "IN", "Calculator", "Relentless forward calculation and nerve."],
      ["GM Nodirbek-A", "UZ", "Fighter", "Thrives in chaotic, double-edged battles."],
      ["GM Wesley-S", "US", "Universal", "Ultra-clean, error-free positional chess."],
      ["GM Jan-K", "PL", "Tactical", "Fearless in sharp tactical melees."],
      ["GM Shakh-M", "AZ", "Creative", "Unpredictable flank attacks and sacrifices."],
      ["GM Vincent-K", "DE", "Methodical", "Modern, deeply structured grandmaster play."],
      ["GM Arjun-E", "IN", "Relentless", "Turns every game into a tactical firefight."],
      ["GM Levon-A", "AM", "Artistic", "Inventive piece play and endgame artistry."],
    ],
  },
  {
    tier: "Engine",
    baseElo: 2750,
    step: 30,
    depth: 3,
    blunderBase: 0,
    names: [
      ["Komodo-Lite", "US", "Positional AI", "Balanced evaluation with deep pruning."],
      ["Leela-Pulse", "GB", "Neural Style", "Long-term spatial pressure and piece activity."],
      ["Stock-Core", "NO", "Pure Tactics", "Zero-mercy alpha-beta tactical calculation."],
      ["Torch-V1", "US", "Aggressive AI", "Relentless king-hunt heuristics."],
      ["Dragon-Zero", "CN", "Fortress AI", "Impenetrable defensive structure."],
      ["Ethereal-X", "DE", "Precision AI", "Clean move ordering and endgame conversion."],
      ["Rubi-Net", "FR", "Dynamic AI", "Punishes every single tempo loss."],
      ["Berserk-AI", "PL", "Attacking AI", "Maximizes piece mobility and open lines."],
      ["Koivisto-M", "SE", "Strategic AI", "Dominates central squares from move one."],
      ["Caissa-Prime", "IN", "Universal AI", "Complete mastery of all phases."],
      ["Igel-Core", "NL", "Tactical AI", "Pinpoint capture-first search."],
      ["Seer-Net", "JP", "Positional AI", "Quiet, suffocating positional squeeze."],
      ["Clover-V4", "CA", "Speed AI", "Instant tactical refutations."],
      ["Obsidian-9", "AU", "Grandmaster AI", "Tournament-grade evaluation core."],
      ["Apex-Omega", "US", "Final Boss", "Maximum depth, zero blunders, pure chess."],
    ],
  },
];

export const ALL_BOTS: ChessBot[] = TIER_SEED.flatMap((group, gIdx) =>
  group.names.map(([rawName, country, style, bio], idx) => {
    const name = rawName.charAt(0).toUpperCase() + rawName.slice(1);
    const elo = group.baseElo + idx * group.step;
    const progress = idx / Math.max(1, group.names.length - 1);
    const blunderRate = Math.max(0, Number((group.blunderBase * (1 - progress * 0.35)).toFixed(2)));
    const aggression =
      style.toLowerCase().includes("attack") || style.toLowerCase().includes("aggress") || style.toLowerCase().includes("sharp")
        ? 1.4
        : style.toLowerCase().includes("solid") || style.toLowerCase().includes("pos")
          ? 0.85
          : 1.05;
    const positionalWeight =
      style.toLowerCase().includes("pos") || style.toLowerCase().includes("endgame") || style.toLowerCase().includes("solid")
        ? 1.35
        : 1.0;

    return {
      id: `bot-${group.tier.toLowerCase()}-${idx + 1}`,
      name,
      elo,
      tier: group.tier,
      country,
      style,
      bio,
      depth: group.depth,
      aggression,
      positionalWeight,
      blunderRate,
      accentHue: (gIdx * 52 + idx * 17) % 360,
    };
  })
);

export const BOT_TIERS: BotTier[] = [
  "Beginner",
  "Casual",
  "Club",
  "Advanced",
  "Master",
  "Grandmaster",
  "Engine",
];
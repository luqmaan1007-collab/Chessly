export interface ChessCoach {
  id: string;
  name: string;
  title: string;
  elo: number;
  country: string;
  specialty: string;
  bio: string;
  depth: number;
  blunderRate: number;
  greeting: string;
  lessons: Array<{
    title: string;
    tip: string;
    fen: string;
  }>;
}

export const CHESS_COACHES: ChessCoach[] = [
  {
    id: "coach-elena",
    name: "Coach Elena",
    title: "WGM • Opening Mentor",
    elo: 1350,
    country: "ES",
    specialty: "Opening Principles",
    bio: "Teaches center control, rapid development, and safe castling with friendly live move feedback.",
    depth: 1,
    blunderRate: 0.25,
    greeting: "Let's focus on controlling the center, developing knights before bishops, and castling early!",
    lessons: [
      {
        title: "Control the Center",
        tip: "Start with e4 or d4 to claim central space and open lines for your bishops and queen.",
        fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
      },
      {
        title: "Develop & Castle",
        tip: "Bring knights and bishops toward the center before move 8, then tuck your king safely away.",
        fen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQ1RK1 b kq - 5 4",
      },
    ],
  },
  {
    id: "coach-marcus",
    name: "Coach Marcus",
    title: "IM • Tactical Vision",
    elo: 1750,
    country: "US",
    specialty: "Forks, Pins & Skewers",
    bio: "Sharpens your tactical eye by highlighting forcing moves, checks, captures, and threats.",
    depth: 2,
    blunderRate: 0.14,
    greeting: "Before every move, scan for Checks, Captures, and Threats — I'll alert you if you miss a tactic!",
    lessons: [
      {
        title: "The Royal Fork",
        tip: "Knights excel at attacking two valuable pieces at once. Look for undefended pieces on the same color.",
        fen: "r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4",
      },
      {
        title: "Pinning to the King",
        tip: "A bishop or rook pin freezes a defender in place — pile up pressure on the pinned piece!",
        fen: "rnbqk2r/ppp2ppp/3p1n2/2b1p1B1/4P3/2NP4/PPP2PPP/R2QKBNR b KQkq - 2 5",
      },
    ],
  },
  {
    id: "coach-priya",
    name: "Coach Priya",
    title: "GM • Positional Mastery",
    elo: 2100,
    country: "IN",
    specialty: "Pawn Structure & Outposts",
    bio: "Guides you through improving your worst-placed piece, weak squares, and long-term plans.",
    depth: 2,
    blunderRate: 0.08,
    greeting: "Ask yourself: which of my pieces is doing the least work? Let's improve it together.",
    lessons: [
      {
        title: "Knight Outposts",
        tip: "Plant a knight on a central square that enemy pawns can never attack — it becomes stronger than a rook.",
        fen: "r2q1rk1/pp2bppp/2n1pn2/3p4/3P1B2/2N1PN2/PP2BPPP/R2Q1RK1 w - - 0 10",
      },
    ],
  },
  {
    id: "coach-viktor",
    name: "Coach Viktor",
    title: "GM • Endgame Specialist",
    elo: 2300,
    country: "UA",
    specialty: "King Activity & Passed Pawns",
    bio: "Turns messy endgames into effortless wins with active kings and unstoppable passed pawns.",
    depth: 2,
    blunderRate: 0.04,
    greeting: "In the endgame, your king is a fighting piece! Activate it toward the center immediately.",
    lessons: [
      {
        title: "Activate Your King",
        tip: "Once queens are off the board, march your king to the center to support your passed pawns.",
        fen: "8/5pk1/4p1p1/3pP3/3P4/5K2/6PP/8 w - - 0 35",
      },
    ],
  },
  {
    id: "coach-sofia",
    name: "Coach Sofia",
    title: "IM • Blitz & Bullet Coach",
    elo: 1950,
    country: "AR",
    specialty: "Time Management & Intuition",
    bio: "Trains fast pattern recognition and clean practical decisions under low clock pressure.",
    depth: 2,
    blunderRate: 0.1,
    greeting: "Play practical moves, keep your clock healthy, and put pressure on your opponent's time!",
    lessons: [
      {
        title: "Keep It Simple Under Time Pressure",
        tip: "When low on time, avoid messy complications — make solid developing moves and keep your king safe.",
        fen: "r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 6",
      },
    ],
  },
  {
    id: "coach-kenji",
    name: "Coach Kenji",
    title: "FM • Fischer Random Guide",
    elo: 1850,
    country: "JP",
    specialty: "Chess960 & Creative Play",
    bio: "Helps you navigate randomized Chess960 starting setups without relying on memorized openings.",
    depth: 2,
    blunderRate: 0.12,
    greeting: "In Fischer Random, look for undefended pawns on move 1 and free your trapped corner pieces!",
    lessons: [
      {
        title: "Spot Weak Pawns on Move 1",
        tip: "Every Chess960 setup leaves at least one pawn lightly defended — check your pawns before pushing!",
        fen: "bbqnnrkr/pppppppp/8/8/8/8/PPPPPPPP/BBQNNRKR w - - 0 1",
      },
    ],
  },
];
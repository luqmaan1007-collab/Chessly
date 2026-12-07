import { ArrowLeft, BookOpen, Bot, Crown, GraduationCap, ShieldCheck, Swords, Trophy, Users, Volume2, Wifi, WifiOff } from "lucide-react";

const sections = [
  { icon: Swords, title: "Play chess", items: [
    ["Start a game", "Open Play, choose a bot or online multiplayer, select a time control, then start the match."],
    ["Move pieces", "Tap a piece and tap its destination, or drag it to a square. Legal moves are highlighted."],
    ["Game controls", "Use Hint for an engine suggestion, Premove in online games to queue a move, and Resign to concede."],
    ["Review a game", "When a game ends, open Game review and step through the moves to inspect move grades and explanations."],
    ["Board arrows", "Right-click and drag on desktop, or long-press and drag on touch, to draw a thick green analysis arrow. Tap a square to mark it."],
  ]},
  { icon: Bot, title: "Bots and chess modes", items: [
    ["Bots", "Choose an opponent in Bots. Bot games run locally and can be played without an internet connection once the app is installed."],
    ["Axiom", "Axiom is the special 1-Elo challenge opponent. Its displayed rating is a themed challenge label, not a guarantee of engine strength."],
    ["Time controls", "Choose from the available Bullet, Blitz, Rapid, Classical and other listed presets before starting."],
    ["Fischer Random", "Fischer Random (Chess960) changes the starting back-rank arrangement while keeping the normal rules of chess."],
  ]},
  { icon: Users, title: "Online play and friends", items: [
    ["Multiplayer", "Sign in with Google, open Multiplayer, then join a waiting game or create a room and share its room code."],
    ["Friends", "Use Friends to manage your Chessly connections and find people to play."],
    ["Spectating", "Open an available tournament match to watch its board and result."],
    ["Connection", "Online games require internet access. If the connection drops, reconnect before assuming the latest move was saved."],
  ]},
  { icon: Crown, title: "Tournaments", items: [
    ["Host", "Open Tournaments, create an event, choose its game mode, time control, player limit and joining setting."],
    ["Join", "Join an open event or enter its code if the host restricted access."],
    ["Start early", "The host can start once at least two players have joined. The roster does not need to reach its player limit."],
    ["Rounds", "Tournament games use a single-elimination bracket. A player who receives a bye advances automatically."],
    ["Results", "Players open their assigned match room. The host records a result if it is not finalized automatically."],
  ]},
  { icon: Trophy, title: "Ratings and profiles", items: [
    ["Ratings", "Your profile shows separate ratings for supported time controls and variants. Rated online results can change your rating."],
    ["Leaderboard", "Open Rankings to compare registered players by Bullet, Blitz, Rapid, Classical or Fischer rating."],
    ["Profile", "Edit your player name, avatar, country and bio from your profile or account controls."],
    ["Badges", "Eligible accounts may display Grandmaster or staff badges when the relevant account permissions and rating conditions are met."],
  ]},
  { icon: GraduationCap, title: "Learning and improvement", items: [
    ["Lessons", "Open Learn to follow the learning path. Read the instruction, use the hint if needed, and make the requested move on the board."],
    ["Coaches", "Open Coaches to explore coaching opponents and practice against different playing styles."],
    ["Hints", "Hints show a suggested move during supported games. Some events may disable hints."],
    ["Move feedback", "When available, move labels such as Good, Great, Inaccuracy or Mistake help you review decisions. They are engine estimates, not official tournament judgments."],
  ]},
  { icon: ShieldCheck, title: "Safety and moderation", items: [
    ["Report a player", "Use the report controls on a player or match when you encounter cheating, harassment or inappropriate behavior."],
    ["Moderation", "Reports are reviewed through Chessly's moderation tools. Do not share passwords or private account details in reports."],
    ["Account access", "Online features require a registered account. Guest progress is temporary and may be lost when the guest session ends."],
  ]},
  { icon: WifiOff, title: "Offline use", items: [
    ["What works offline", "Local bot games, the chessboard, move rules and locally available learning content do not need a live opponent."],
    ["What needs internet", "Sign-in, online multiplayer, friends, tournaments, global rankings, report submission and cloud profile sync need a connection."],
    ["Android WebView", "The installed app can use its bundled web assets. Keep the app updated to receive new lessons, puzzles and fixes."],
  ]},
  { icon: Volume2, title: "Settings and troubleshooting", items: [
    ["Sound and theme", "Use the sound toggle during a game and the theme control in the top bar to switch appearance."],
    ["A match will not connect", "Check your internet connection, sign-in status and whether the room is still waiting for an opponent."],
    ["Tournament errors", "Update the app, retry the action, and share the exact error text with Chessly support if it continues."],
    ["Progress", "Lessons and preferences may be stored locally on the device; clearing app data or changing devices can remove local-only progress."],
  ]},
];

export function HelpPage({ onBack }: { onBack: () => void }) {
  return <div className="mx-auto max-w-4xl space-y-5">
    <button onClick={onBack} className="inline-flex items-center gap-2 text-sm font-bold text-muted-foreground"><ArrowLeft size={18}/> Back</button>
    <header className="rounded-3xl border border-primary/25 bg-gradient-to-br from-primary/15 via-card to-card p-6">
      <div className="flex items-center gap-3"><BookOpen className="h-9 w-9 text-primary"/><div><p className="text-xs font-black uppercase tracking-[.2em] text-primary">Chessly guide</p><h1 className="text-3xl font-black">Help & How to Play</h1></div></div>
      <p className="mt-3 max-w-2xl text-sm text-muted-foreground">A guide to Chessly's games, learning tools, tournaments, profiles, safety controls and offline features. Choose a section below to learn how it works.</p>
    </header>
    <div className="grid gap-3 sm:grid-cols-2">
      {sections.map((section) => <section key={section.title} className="rounded-2xl border border-border bg-card p-4">
        <div className="mb-3 flex items-center gap-2"><section.icon className="h-5 w-5 text-primary"/><h2 className="text-lg font-black">{section.title}</h2></div>
        <div className="space-y-3">{section.items.map(([title, description]) => <article key={title}><h3 className="text-sm font-bold">{title}</h3><p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p></article>)}</div>
      </section>)}
    </div>
    <p className="rounded-xl border border-border bg-secondary/60 p-4 text-xs leading-relaxed text-muted-foreground"><Wifi className="mr-1 inline h-4 w-4"/> Feature availability can vary by app version and connection. Online services are not available offline.</p>
  </div>;
}

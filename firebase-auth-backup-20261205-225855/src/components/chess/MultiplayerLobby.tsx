import { useEffect, useState } from "react";
import { Users, Plus, LogIn, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { GAME_MODES, getInitialFenForMode, type GameModeId } from "@/lib/chess/modes";
import { getCountryFlag } from "@/lib/chess/countries";

export interface MultiplayerGameRow {
  id: string;
  room_code: string;
  mode: string;
  time_control: string;
  status: string;
  white_player_id: string | null;
  white_name: string;
  white_elo: number;
  white_country: string;
  black_player_id: string | null;
  black_name: string;
  black_elo: number;
  black_country: string;
  initial_fen: string;
  current_fen: string;
  moves: unknown;
  white_time_ms: number;
  black_time_ms: number;
  white_checks: number;
  black_checks: number;
  winner: string | null;
  result_reason: string | null;
}

interface MultiplayerLobbyProps {
  onEnterRoom: (game: MultiplayerGameRow, myColor: "w" | "b") => void;
}

function makeRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)] ?? "A";
  }
  return out;
}

export function MultiplayerLobby({ onEnterRoom }: MultiplayerLobbyProps) {
  const { user, profile } = useAuth();
  const [mode, setMode] = useState<GameModeId>("blitz");
  const [joinCode, setJoinCode] = useState("");
  const [openGames, setOpenGames] = useState<MultiplayerGameRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);

  const fetchOpenGames = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("multiplayer_games")
      .select("*")
      .eq("status", "waiting")
      .order("created_at", { ascending: false })
      .limit(12);
    setLoading(false);
    if (!error && data) {
      setOpenGames(data as MultiplayerGameRow[]);
    }
  };

  useEffect(() => {
    void fetchOpenGames();
    const channel = supabase.channel("multiplayer-lobby-feed").on("postgres_changes", { event: "*", schema: "public", table: "multiplayer_games" }, () => { void fetchOpenGames(); }).subscribe();
    const poll = window.setInterval(() => { void fetchOpenGames(); }, 5000);
    return () => { window.clearInterval(poll); void supabase.removeChannel(channel); };
  }, []);

  const handleQuickPlay = async () => {
    setSearching(true);
    await fetchOpenGames();
    const { data } = await supabase.from("multiplayer_games").select("*").eq("status", "waiting").neq("white_player_id", user?.id ?? "").order("created_at", { ascending: true }).limit(1).maybeSingle();
    if (data) {
      await handleJoinGame(data as MultiplayerGameRow);
      setSearching(false);
      return;
    }
    await handleCreateRoom();
    setSearching(false);
  };

  const handleCreateRoom = async () => {
    if (!user || user.is_anonymous) { toast.error("A registered account is required for secure online multiplayer."); return; }
    const modeCfg = GAME_MODES.find((m) => m.id === mode) ?? GAME_MODES[1]!;
    const preset = modeCfg.presets[0]!;
    const initialFen = getInitialFenForMode(mode);
    const roomCode = makeRoomCode();
    const playerElo = profile[modeCfg.eloCategory];

    const { data, error } = await supabase
      .from("multiplayer_games")
      .insert({
        room_code: roomCode,
        mode,
        time_control: preset.id,
        status: "waiting",
        white_player_id: user?.id ?? null,
        white_name: profile.display_name,
        white_elo: playerElo,
        white_country: profile.country,
        initial_fen: initialFen,
        current_fen: initialFen,
        white_time_ms: preset.baseMs,
        black_time_ms: preset.baseMs,
      })
      .select("*")
      .single();

    if (error || !data) {
      toast.error(error?.message ?? "Could not create room.");
      return;
    }
    toast.success(`Room ${roomCode} created! Share the code with a friend.`);
    onEnterRoom(data as MultiplayerGameRow, "w");
  };

  const handleJoinGame = async (game: MultiplayerGameRow) => {
    if (!user || user.is_anonymous) { toast.error("A registered account is required for secure online multiplayer."); return; }
    if (game.white_player_id === user.id) { toast.error("You cannot join your own room."); return; }
    const modeCfg = GAME_MODES.find((m) => m.id === game.mode) ?? GAME_MODES[1]!;
    const playerElo = profile[modeCfg.eloCategory];

    const { data, error } = await supabase
      .from("multiplayer_games")
      .update({
        status: "active",
        black_player_id: user?.id ?? null,
        black_name: profile.display_name,
        black_elo: playerElo,
        black_country: profile.country,
      })
      .eq("id", game.id)
      .eq("status", "waiting")
      .is("black_player_id", null)
      .select("*")
      .single();

    if (error || !data) {
      toast.error(error?.message ?? "Could not join room.");
      return;
    }
    toast.success(`Joined ${game.white_name}'s room!`);
    onEnterRoom(data as MultiplayerGameRow, "b");
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (!code) {
      toast.error("Enter a room code.");
      return;
    }
    const { data, error } = await supabase
      .from("multiplayer_games")
      .select("*")
      .eq("room_code", code)
      .maybeSingle();

    if (error || !data) {
      toast.error("Room not found.");
      return;
    }
    await handleJoinGame(data as MultiplayerGameRow);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-xs font-bold uppercase tracking-[.2em] text-primary">Automatic matchmaking</p><h2 className="mt-1 font-display text-2xl font-bold">Play someone online</h2><p className="mt-1 text-sm text-muted-foreground">We'll match you with an open game, or create a waiting room until another player arrives.</p></div>
          <button type="button" disabled={searching} onClick={handleQuickPlay} className="rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-60">{searching ? "Finding a player…" : "Play"}</button>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Plus className="h-5 w-5 text-primary" />
            <h2 className="font-display text-xl font-bold text-foreground">Create Live Match</h2>
          </div>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as GameModeId)}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
          >
            {GAME_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} — {m.presets[0]?.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleCreateRoom}
            className="w-full rounded-lg bg-primary py-2.5 text-sm font-bold text-primary-foreground hover:opacity-95"
          >
            Create Room & Play as White
          </button>
        </div>

        <form
          onSubmit={handleJoinByCode}
          className="rounded-xl border border-border bg-card p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <LogIn className="h-5 w-5 text-primary" />
            <h2 className="font-display text-xl font-bold text-foreground">Join by Room Code</h2>
          </div>
          <input
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="e.g. A7K9P2"
            maxLength={8}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm uppercase tracking-widest text-foreground focus:border-primary focus:outline-none"
          />
          <button
            type="submit"
            className="w-full rounded-lg border border-primary bg-primary/15 py-2.5 text-sm font-bold text-primary hover:bg-primary hover:text-primary-foreground transition-colors"
          >
            Join Room as Black
          </button>
        </form>
      </div>

      <div className="rounded-xl border border-border bg-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-bold text-foreground flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" /> Open Multiplayer Rooms
          </h3>
          <button
            type="button"
            onClick={fetchOpenGames}
            className="inline-flex items-center gap-1 rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-accent"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>

        {openGames.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No open rooms right now. Create one above and share your room code!
          </p>
        ) : (
          <div className="divide-y divide-border">
            {openGames.map((g) => (
              <div key={g.id} className="flex items-center justify-between py-3 gap-3">
                <div>
                  <div className="text-sm font-bold text-foreground">
                    {g.white_name} {getCountryFlag(g.white_country)}{" "}
                    <span className="font-mono text-xs text-primary">({g.white_elo})</span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {g.mode.toUpperCase()} • {g.time_control} • Code:{" "}
                    <span className="font-mono font-bold text-foreground">{g.room_code}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleJoinGame(g)}
                  className="rounded-lg bg-primary px-3.5 py-1.5 text-xs font-bold text-primary-foreground hover:opacity-95"
                >
                  Join
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
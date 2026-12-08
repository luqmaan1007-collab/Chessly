import { useEffect, useMemo, useState } from "react";
import {
  addDoc, collection, doc, getDocs, onSnapshot, orderBy, query, runTransaction, serverTimestamp,
  setDoc, updateDoc, where, type Timestamp,
} from "firebase/firestore";
import { Eye, Plus, Search, Swords, Trophy, Trash2, Medal, Award } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/integrations/firebase/client";
import { GAME_MODES, getInitialFenForMode, type GameModeId } from "@/lib/chess/modes";
import type { MultiplayerGameRow } from "@/components/chess/MultiplayerLobby";
import type { UserProfile } from "@/hooks/useAuth";
import { deleteHostedTournament } from "@/lib/chess/tournaments";

type Tournament = {
  id: string; title: string; hostId: string; hostName: string; mode: GameModeId;
  timeControl: string; playerLimit: number; status: "registration" | "active" | "finished";
  currentRound: number; rounds: Match[][]; championId?: string; championName?: string; hintsDisabled?: boolean;
  createdAt?: Timestamp; openJoin?: boolean; joinCode?: string;
};
type Player = { id: string; name: string; avatarUrl?: string | null; status: "active" | "eliminated" | "winner"; wins: number; losses: number; joinedAt?: Timestamp };
type Match = { id: string; playerA: string; playerAName: string; playerB: string | null; playerBName: string; winnerId: string | null; status: "pending" | "completed"; gameId?: string; roomCode?: string };

function getFinalPlacements(tournament: Tournament, roster: Player[]) {
  const totalRounds = tournament.rounds.length;
  // Include every player who actually appeared in the tournament bracket,
  // even if they were eliminated in the first round or never reached the final.
  const participatedIds = new Set<string>();
  for (const round of tournament.rounds) {
    for (const match of round) {
      if (match.playerA) participatedIds.add(match.playerA);
      if (match.playerB) participatedIds.add(match.playerB);
    }
  }
  if (tournament.championId) participatedIds.add(tournament.championId);

  return roster
    .filter(player => participatedIds.has(player.id))
    .map(player => {
      if (player.id === tournament.championId) return { ...player, place: 1 };
      let eliminationRound = -1;
      tournament.rounds.forEach((round, roundIndex) => {
        round.forEach(match => {
          if (match.winnerId && match.winnerId !== player.id &&
              (match.playerA === player.id || match.playerB === player.id)) {
            eliminationRound = Math.max(eliminationRound, roundIndex);
          }
        });
      });
      // In a knockout bracket, players knocked out in the same round share
      // the corresponding finishing place (e.g. both semi-final losers are 3rd).
      const place = eliminationRound >= 0
        ? (2 ** (totalRounds - eliminationRound - 1)) + 1
        : totalRounds ? (2 ** totalRounds) + 1 : roster.length;
      return { ...player, place };
    })
    .sort((a, b) => a.place - b.place || b.wins - a.wins || a.name.localeCompare(b.name));
}


export function TournamentPanel({ userId, profile, signedIn, onEnterRoom, onWatchMatch, isAdmin = false, isOwner = false, adminMode = false }: { userId: string; profile: UserProfile; signedIn: boolean; onEnterRoom: (game: MultiplayerGameRow, color: "w" | "b") => void; onWatchMatch: (game: MultiplayerGameRow) => void; isAdmin?: boolean; isOwner?: boolean; adminMode?: boolean }) {
  const [items, setItems] = useState<Tournament[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [selected, setSelected] = useState<Tournament | null>(null);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<GameModeId>("blitz");
  const [timeControl, setTimeControl] = useState("5+0");
  const [playerLimit, setPlayerLimit] = useState(8);
  const [hintsDisabled, setHintsDisabled] = useState(false);
  const [openJoin, setOpenJoin] = useState(true);
  const [joinCode, setJoinCode] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => {
    // Firestore tournament reads require a real Firebase-authenticated account.
    // Guests have a local profile only, so do not issue a request that rules reject.
    if (!signedIn) {
      setItems([]);
      setSelected(null);
      return;
    }
    return onSnapshot(query(collection(db, "tournaments"), orderBy("createdAt", "desc")), snap => {
      setItems(snap.docs.map(d => ({ id: d.id, ...d.data() } as Tournament)));
    }, error => toast.error("Could not load tournaments: " + error.message));
  }, [signedIn]);

  useEffect(() => {
    if (!signedIn || !selected) { setPlayers([]); return; }
    return onSnapshot(query(collection(db, "tournaments", selected.id, "players"), orderBy("joinedAt", "asc")), snap => {
      setPlayers(snap.docs.map(d => ({ id: d.id, ...d.data() } as Player)));
    }, error => toast.error("Could not load tournament players: " + error.message));
  }, [selected?.id, signedIn]);

  const mine = useMemo(() => players.find(p => p.id === userId), [players, userId]);
  useEffect(() => { if (selected) { const fresh = items.find(item => item.id === selected.id); if (fresh) setSelected(fresh); } }, [items]);
  const presets = GAME_MODES.find(m => m.id === mode)?.presets ?? [];
  const selectedPreset = presets.find(p => p.id === timeControl) ?? presets[0];
  const filteredItems = items.filter(t => t.title.toLowerCase().includes(searchQuery.trim().toLowerCase()));
  const makeTournamentCode = () => Math.random().toString(36).slice(2, 8).toUpperCase();

  async function createTournament() {
    if (!signedIn) { toast.error("Sign in with Google to host a tournament."); return; }
    if (!title.trim()) { toast.error("Give your tournament a name."); return; }
    setBusy(true);
    try {
      const tournamentCode = makeTournamentCode();
      const ref = await addDoc(collection(db, "tournaments"), {
        title: title.trim().slice(0, 48), hostId: userId, hostName: profile.display_name,
        mode, timeControl: selectedPreset?.id ?? timeControl, playerLimit,
        status: "registration", currentRound: 0, rounds: [], hintsDisabled, openJoin, joinCode: tournamentCode, createdAt: serverTimestamp(),
      });
      await setDoc(doc(db, "tournaments", ref.id, "players", userId), {
        name: profile.display_name, avatarUrl: profile.avatar_url, status: "active", wins: 0, losses: 0, joinedAt: serverTimestamp(),
      });
      setTitle(""); setShowCreate(false);
      toast.success("Tournament created. Share it so players can join.");
      setSelected({ id: ref.id, title: title.trim(), hostId: userId, hostName: profile.display_name, mode, timeControl: selectedPreset?.id ?? timeControl, playerLimit, status: "registration", currentRound: 0, rounds: [], hintsDisabled, openJoin, joinCode: tournamentCode });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not create tournament."); }
    finally { setBusy(false); }
  }

  async function joinTournament(t: Tournament, verifiedByCode = false) {
    if (!signedIn) { toast.error("Sign in with Google to join tournaments."); return; }
    if (t.status !== "registration") { toast.error("This tournament is no longer accepting players."); return; }
    if (t.openJoin === false && !verifiedByCode) { toast.error("Enter this tournament code to join."); return; }
    setBusy(true);
    try {
      const playerRef = doc(db, "tournaments", t.id, "players", userId);
      await runTransaction(db, async transaction => {
        const tournamentRef = doc(db, "tournaments", t.id);
        const freshTournament = await transaction.get(tournamentRef);
        const existingPlayer = await transaction.get(playerRef);
        if (!freshTournament.exists()) throw new Error("Tournament not found.");
        if (existingPlayer.exists()) return;
        const fresh = freshTournament.data() as Tournament;
        if (fresh.status !== "registration") throw new Error("Registration has closed.");
        if (fresh.openJoin === false && !verifiedByCode) throw new Error("A tournament code is required.");
        const roster = await getDocs(collection(db, "tournaments", t.id, "players"));
        if (roster.size >= fresh.playerLimit) throw new Error("This tournament is full.");
        transaction.set(playerRef, { name: profile.display_name, avatarUrl: profile.avatar_url, status: "active", wins: 0, losses: 0, joinedAt: serverTimestamp() });
      });
      setSelected(t); toast.success("You joined the tournament.");
      setJoinCode("");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not join tournament."); }
    finally { setBusy(false); }
  }

  async function joinByTournamentCode(e: React.FormEvent) {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (!code) { toast.error("Enter a tournament code."); return; }
    const tournament = items.find(t => t.joinCode?.toUpperCase() === code);
    if (!tournament) { toast.error("No tournament found for that code."); return; }
    await joinTournament(tournament, true);
  }

  async function startTournament(t: Tournament) {
    if (t.hostId !== userId && !isAdmin) return;
    setBusy(true);
    try {
      const tournamentRef = doc(db, "tournaments", t.id);
      // The Web SDK transaction API only supports DocumentReference reads.
      // Load the player collection with getDocs, then transactionally verify
      // the tournament is still accepting its first start.
      const rosterSnap = await getDocs(
        query(collection(db, "tournaments", t.id, "players"), orderBy("joinedAt", "asc")),
      );
      await runTransaction(db, async transaction => {
        const tournamentSnap = await transaction.get(tournamentRef);
        if (!tournamentSnap.exists()) throw new Error("Tournament not found.");
        const freshTournament = tournamentSnap.data() as Tournament;
        if (freshTournament.hostId !== userId) throw new Error("Only the tournament host can start it.");
        if (freshTournament.status !== "registration") throw new Error("This tournament has already started.");
        const entrants = rosterSnap.docs.map(item => ({
          id: item.id,
          ...(item.data() as Omit<Player, "id">),
        })) as Player[];
        if (entrants.length < 2) throw new Error("At least two players must join before starting.");
        if (entrants.length > freshTournament.playerLimit) throw new Error("The tournament has more players than its limit.");

        const shuffled = [...entrants].sort(() => Math.random() - 0.5);
        const matches: Match[] = [];
        for (let i = 0; i < shuffled.length; i += 2) {
          const a = shuffled[i]!;
          const b = shuffled[i + 1];
          matches.push({
            id: crypto.randomUUID(),
            playerA: a.id,
            playerAName: a.name,
            playerB: b?.id ?? null,
            playerBName: b?.name ?? "BYE",
            winnerId: b ? null : a.id,
            status: b ? "pending" : "completed",
          });
        }

        transaction.update(tournamentRef, {
          status: "active",
          currentRound: 1,
          rounds: [matches],
          startedAt: serverTimestamp(),
          startedWithPlayers: entrants.length,
        });
        if (shuffled.length % 2 === 1) {
          const byePlayer = shuffled[shuffled.length - 1]!;
          transaction.set(
            doc(db, "tournaments", t.id, "players", byePlayer.id),
            { wins: (byePlayer.wins || 0) + 1, status: "active" },
            { merge: true },
          );
        }
      });
      toast.success("Tournament started with the players who joined. Unfilled places are not required.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not start tournament.");
    } finally { setBusy(false); }
  }

  async function openMatch(t: Tournament, match: Match) {
    if (!signedIn || !match.playerB || (userId !== match.playerA && userId !== match.playerB)) return;
    setBusy(true);
    try {
      const roomCode = match.roomCode ?? ("T" + t.id.replace(/[^a-z0-9]/gi, "").slice(0, 4) + match.id.replace(/[^a-z0-9]/gi, "").slice(0, 8)).toUpperCase();
      const modeCfg = GAME_MODES.find(m => m.id === t.mode) ?? GAME_MODES[1]!;
      const preset = modeCfg.presets.find(p => p.id === t.timeControl) ?? modeCfg.presets[0]!;
      const initialFen = getInitialFenForMode(t.mode);
      const gameRef = doc(db, "multiplayer_games", "tournament-" + match.id);
      const joined = await runTransaction(db, async transaction => {
        const fresh = await transaction.get(gameRef);
        if (!fresh.exists()) {
          const created = {
            room_code: roomCode, tournament_id: t.id, tournament_match_id: match.id,
            mode: t.mode, time_control: preset.id, status: "waiting",
            white_player_id: userId, white_name: profile.display_name,
            white_elo: profile[modeCfg.eloCategory], white_country: profile.country,
            black_player_id: null, black_name: "", black_elo: 100, black_country: "",
            initial_fen: initialFen, current_fen: initialFen, moves: [],
            white_time_ms: preset.baseMs, black_time_ms: preset.baseMs,
            white_checks: 0, black_checks: 0, hints_disabled: Boolean(t.hintsDisabled),
            winner: null, result_reason: null,
            created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
          };
          transaction.set(gameRef, created);
          return { game: { ...created, id: gameRef.id } as MultiplayerGameRow, color: "w" as const };
        }

        const current = fresh.data() as MultiplayerGameRow & { tournament_id?: string; tournament_match_id?: string };
        if (current.tournament_id !== t.id || current.tournament_match_id !== match.id) {
          throw new Error("This room belongs to a different tournament pairing.");
        }
        if (current.white_player_id === userId) {
          return { game: { ...current, id: gameRef.id }, color: "w" as const };
        }
        if (current.black_player_id === userId) {
          return { game: { ...current, id: gameRef.id }, color: "b" as const };
        }
        if (current.status !== "waiting" || current.black_player_id) {
          throw new Error("The match has already started or the room is full.");
        }
        const patch = {
          status: "active",
          black_player_id: userId,
          black_name: profile.display_name,
          black_elo: profile[modeCfg.eloCategory],
          black_country: profile.country,
          updated_at: new Date().toISOString(),
        };
        transaction.update(gameRef, patch);
        return { game: { ...current, ...patch, id: gameRef.id } as MultiplayerGameRow, color: "b" as const };
      });
      onEnterRoom(joined.game, joined.color);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not open tournament match.");
    } finally { setBusy(false); }
  }

  async function watchMatch(t: Tournament, match: Match) {
    if (!signedIn || !match.playerB) return;
    setBusy(true);
    try {
      const roomCode = match.roomCode ?? ("T" + t.id.replace(/[^a-z0-9]/gi,"").slice(0,4) + match.id.replace(/[^a-z0-9]/gi,"").slice(0,8)).toUpperCase();
      const result = await getDocs(query(collection(db,"multiplayer_games"),where("room_code","==",roomCode)));
      if (result.empty) { toast.info("This match has not been opened by its players yet."); return; }
      const snap = result.docs[0]!;
      const game = { ...snap.data(), id: snap.id } as MultiplayerGameRow;
      if (game.status === "waiting") toast.info("The match room is open, but the second player has not joined yet.");
      onWatchMatch(game);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not watch this match."); }
    finally { setBusy(false); }
  }

  async function deleteTournament(t: Tournament) {
    if (t.hostId !== userId && !isAdmin) return;
    if (!window.confirm('Delete "' + t.title + '" and all its tournament data?')) return;
    setBusy(true);
    try {
      await deleteHostedTournament(t.id);
      setItems(current => current.filter(item => item.id !== t.id));
      setSelected(current => current?.id === t.id ? null : current);
      toast.success("Tournament deleted.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete tournament.");
    } finally { setBusy(false); }
  }

  async function reportWinner(t: Tournament, match: Match, winnerId: string) {
    if (t.hostId !== userId || !winnerId || match.status === "completed") return;
    setBusy(true);
    try {
      const rounds = t.rounds.map(round => round.map(m => m.id === match.id ? { ...m, winnerId, status: "completed" as const } : m));
      const losers = [match.playerA, match.playerB].filter((id): id is string => Boolean(id && id !== winnerId));
      await Promise.all([
        ...losers.map(id => updateDoc(doc(db, "tournaments", t.id, "players", id), { status: "eliminated", losses: (players.find(p => p.id === id)?.losses ?? 0) + 1 })),
        updateDoc(doc(db, "tournaments", t.id, "players", winnerId), { wins: (players.find(p => p.id === winnerId)?.wins ?? 0) + 1 }),
      ]);
      const current = rounds[t.currentRound - 1] ?? [];
      if (current.every(m => m.status === "completed")) {
        const advancing = current.map(m => m.winnerId).filter((id): id is string => Boolean(id));
        if (advancing.length === 1) {
          const champ = players.find(p => p.id === advancing[0]);
          await updateDoc(doc(db, "tournaments", t.id), { rounds, status: "finished", championId: advancing[0], championName: champ?.name ?? "Champion" });
          await updateDoc(doc(db, "tournaments", t.id, "players", advancing[0]!), { status: "winner" });
        } else {
          const next: Match[] = [];
          for (let i = 0; i < advancing.length; i += 2) {
            const a = players.find(p => p.id === advancing[i])!;
            const b = players.find(p => p.id === advancing[i + 1]);
            next.push({ id: crypto.randomUUID(), playerA: a.id, playerAName: a.name, playerB: b?.id ?? null, playerBName: b?.name ?? "BYE", winnerId: b ? null : a.id, status: b ? "pending" : "completed" });
          }
          rounds.push(next);
          await updateDoc(doc(db, "tournaments", t.id), { rounds, currentRound: t.currentRound + 1 });
        }
      } else {
        await updateDoc(doc(db, "tournaments", t.id), { rounds });
      }
      toast.success("Match result recorded.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not record result."); }
    finally { setBusy(false); }
  }

  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-primary">{adminMode ? "Moderation tools" : "Chessly competitions"}</p><h1 className="text-3xl font-black">{adminMode ? "Tournament management" : "Tournaments"}</h1><p className="text-sm text-muted-foreground">{adminMode ? (isOwner ? "Owner controls: inspect and remove any tournament." : "Administrator controls: inspect and remove any tournament.") : "Single-elimination brackets and live match management."}</p></div>{!adminMode && <button onClick={() => setShowCreate(v => !v)} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-3 font-bold text-primary-foreground"><Plus size={18}/> Host tournament</button>}</div>
    {!signedIn && <p className="rounded-xl border border-primary/30 bg-primary/10 p-3 text-sm">Sign in with Google to host or join tournaments.</p>}
    {!adminMode && showCreate && <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <h2 className="text-xl font-black">Create a tournament</h2>
      <input value={title} onChange={e => setTitle(e.target.value)} maxLength={48} placeholder="Tournament name" className="w-full rounded-xl border border-border bg-background px-3 py-3"/>
      <div className="grid grid-cols-2 gap-3"><label className="text-sm font-semibold">Game mode<select value={mode} onChange={e => { const next=e.target.value as GameModeId; setMode(next); setTimeControl(GAME_MODES.find(m=>m.id===next)?.presets[0]?.id ?? "5+0"); }} className="mt-1 w-full rounded-lg border border-border bg-background p-2">{GAME_MODES.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label><label className="text-sm font-semibold">Time control<select value={selectedPreset?.id ?? timeControl} onChange={e=>setTimeControl(e.target.value)} className="mt-1 w-full rounded-lg border border-border bg-background p-2">{presets.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select></label></div>
      <label className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm font-semibold"><input type="checkbox" checked={hintsDisabled} onChange={e=>setHintsDisabled(e.target.checked)} className="h-4 w-4 accent-primary"/> Disable hints for all tournament matches</label>
      <label className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm font-semibold"><input type="checkbox" checked={openJoin} onChange={e=>setOpenJoin(e.target.checked)} className="h-4 w-4 accent-primary"/> Allow anyone to join with one tap (open join)</label>
      <p className="text-xs text-muted-foreground">{openJoin ? "Players can tap Join directly. The tournament code is also available to share." : "Code-only: players must enter the tournament code."}</p>
      <label className="block text-sm font-semibold">Player limit<select value={playerLimit} onChange={e=>setPlayerLimit(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-border bg-background p-2">{[4,8,16,32,64].map(n=><option key={n} value={n}>{n} players</option>)}</select></label>
      <div className="flex gap-2"><button disabled={busy} onClick={()=>void createTournament()} className="flex-1 rounded-xl bg-primary py-3 font-bold text-primary-foreground disabled:opacity-50">{busy?"Creating…":"Create tournament"}</button><button onClick={()=>setShowCreate(false)} className="rounded-xl border border-border px-4">Cancel</button></div>
    </section>}
    {selected && <section className="space-y-4 rounded-2xl border border-primary/30 bg-card p-4">
      <div className="flex items-start justify-between gap-2"><div><p className="text-xs font-bold uppercase tracking-widest text-primary">{selected.status} · {selected.mode}</p><h2 className="text-2xl font-black">{selected.title}</h2><p className="text-xs text-muted-foreground">Hosted by {selected.hostName} · {selected.timeControl} · {players.length}/{selected.playerLimit} players</p></div><button onClick={()=>setSelected(null)} className="text-sm font-bold text-muted-foreground">Close</button></div>
      {selected.hostId===userId && <label className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm font-semibold"><input type="checkbox" checked={Boolean(selected.hintsDisabled)} disabled={busy} onChange={e=>{const value=e.target.checked;setBusy(true);void updateDoc(doc(db,"tournaments",selected.id),{hintsDisabled:value}).then(()=>{setSelected(current=>current?{...current,hintsDisabled:value}:current);toast.success(value?"Hints disabled for tournament matches.":"Hints enabled for tournament matches.");}).catch(error=>toast.error(error instanceof Error?error.message:"Could not update hint setting.")).finally(()=>setBusy(false));}} className="h-4 w-4 accent-primary"/> Disable hints in tournament games</label>}
      <p className="text-xs font-semibold text-muted-foreground">{selected.openJoin === false ? "CODE ONLY JOINING" : "OPEN JOINING"}</p>
      {selected.hostId===userId && <div className="rounded-xl border border-border bg-background p-3"><p className="text-xs text-muted-foreground">Tournament invite code</p><p className="font-mono text-xl font-black tracking-[.2em]">{selected.joinCode ?? "Legacy tournament — open join"}</p></div>}
      {selected.status==="registration" && <div className="flex flex-wrap gap-2">{!mine && selected.openJoin !== false && <button disabled={busy||players.length>=selected.playerLimit} onClick={()=>void joinTournament(selected)} className="rounded-xl bg-primary px-4 py-2 font-bold text-primary-foreground disabled:opacity-50">Join tournament</button>}{selected.hostId===userId && <div className="flex flex-col gap-1"><button disabled={busy||players.length<2} onClick={()=>void startTournament(selected)} className="rounded-xl border border-primary px-4 py-2 font-bold text-primary disabled:opacity-50">{busy?"Starting…":`Start now (${players.length} joined)`}</button><span className="text-xs text-muted-foreground">Starts with 2 or more players — you do not need to fill all {selected.playerLimit} spots.</span></div>}</div>}
      {selected.status!=="registration" && <div className="space-y-3"><h3 className="font-black">Bracket</h3>{selected.rounds.map((round,i)=><div key={i} className="space-y-2"><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Round {i+1}</p>{round.map(match=><div key={match.id} className="rounded-xl border border-border bg-background p-3"><div className="flex items-center justify-between gap-2 text-sm"><span className={match.winnerId===match.playerA?"font-black text-primary":"font-semibold"}>{match.playerAName}</span><span className="text-xs text-muted-foreground">VS</span><span className={match.winnerId===match.playerB?"font-black text-primary":"font-semibold"}>{match.playerBName}</span></div>{match.status==="pending" && match.playerB && (userId===match.playerA||userId===match.playerB) && <button disabled={busy} onClick={()=>void openMatch(selected,match)} className="mt-2 w-full rounded-lg border border-primary px-3 py-2 text-xs font-bold text-primary">Open / join match room</button>}{match.playerB && <button disabled={busy} onClick={()=>void watchMatch(selected,match)} className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-bold"><Eye size={14}/> Watch live game</button>}{match.status==="pending" && selected.hostId===userId && <div className="mt-2 flex gap-2"><button disabled={busy} onClick={()=>void reportWinner(selected,match,match.playerA)} className="flex-1 rounded-lg bg-primary/15 p-2 text-xs font-bold">Winner: {match.playerAName}</button>{match.playerB && <button disabled={busy} onClick={()=>void reportWinner(selected,match,match.playerB!)} className="flex-1 rounded-lg bg-primary/15 p-2 text-xs font-bold">Winner: {match.playerBName}</button>}</div>}{match.status==="completed"&&<p className="mt-2 text-xs font-bold text-primary">Winner: {match.winnerId===match.playerA?match.playerAName:match.playerBName}</p>}</div>)}</div>)}</div>}
      {(selected.hostId===userId || isAdmin) && <div className="flex justify-end"><button disabled={busy} onClick={()=>void deleteTournament(selected)} className="inline-flex items-center gap-2 rounded-lg border border-destructive/40 px-3 py-2 text-xs font-bold text-destructive disabled:opacity-50"><Trash2 size={14}/> Delete tournament</button></div>}
      {selected.championName && <div className="rounded-xl bg-primary/10 p-4 text-center"><Trophy className="mx-auto h-8 w-8 text-primary"/><p className="mt-2 text-xs font-bold uppercase tracking-widest">Tournament champion</p><p className="text-2xl font-black">{selected.championName}</p></div>}
      <div><h3 className="mb-2 flex items-center gap-2 font-black"><Trophy size={18}/> {selected.status === "finished" ? "Final leaderboard" : "Player standings"}</h3>{selected.status === "finished" && <p className="mb-3 text-xs text-muted-foreground">Final tournament placements — visible to everyone viewing this tournament.</p>}<div className="space-y-2">{(selected.status === "finished" ? getFinalPlacements(selected, players) : [...players].sort((a,b)=>b.wins-a.wins||a.losses-b.losses)).map((p,index)=>{const place=selected.status === "finished" ? getFinalPlacements(selected, players)[index]?.place : index+1;return <div key={p.id} className="flex items-center gap-3 rounded-lg bg-background p-2"><div className={`grid h-9 w-9 shrink-0 place-items-center rounded-full font-black ${place===1?"bg-amber-400/20 text-amber-500":place===2?"bg-slate-400/20 text-slate-500":place===3?"bg-orange-400/20 text-orange-600":"bg-secondary"}`}>{place===1?<Trophy className="h-4 w-4"/>:place===2?<Medal className="h-4 w-4"/>:place===3?<Award className="h-4 w-4"/>:place}</div><div className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary font-bold">{p.avatarUrl?<img src={p.avatarUrl} alt="" className="h-full w-full object-cover"/>:p.name.slice(0,1).toUpperCase()}</div><span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.name}{p.id===userId?" (You)":""}</span><span className="text-xs text-muted-foreground">{p.wins}W · {p.losses}L</span>{selected.status==="finished" && <span className="text-xs font-bold text-primary">{place===1?"Champion":`#${place}`}</span>}</div>})}</div></div>
    </section>}
    {!adminMode && <form onSubmit={joinByTournamentCode} className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-3 sm:flex-row"><input value={joinCode} onChange={e=>setJoinCode(e.target.value.toUpperCase())} maxLength={8} placeholder="Enter tournament code" className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-3 font-mono uppercase tracking-widest"/><button type="submit" disabled={busy} className="rounded-xl bg-primary px-4 py-3 font-bold text-primary-foreground disabled:opacity-50">Join by code</button></form>}
    <div className="space-y-3"><label className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><input value={searchQuery} onChange={e=>setSearchQuery(e.target.value)} placeholder="Search tournaments by name..." className="w-full rounded-xl border border-border bg-card py-3 pl-10 pr-3"/></label>{filteredItems.map(t=><div key={t.id} className="flex items-stretch gap-2 rounded-2xl border border-border bg-card p-2"><button type="button" onClick={()=>setSelected(t)} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-2 text-left transition hover:bg-secondary/50"><div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Trophy/></div><div className="min-w-0 flex-1"><div className="font-black">{t.title}</div><p className="text-xs text-muted-foreground">{t.mode} · {t.timeControl} · {t.playerLimit} max · by {t.hostName} · {t.openJoin === false ? "Code only" : "Open join"}</p></div><span className="rounded-full bg-secondary px-3 py-1 text-xs font-bold">{t.status}</span></button>{(t.hostId===userId || isAdmin) && <button type="button" disabled={busy} onClick={()=>void deleteTournament(t)} aria-label={"Remove "+t.title} title="Remove tournament" className="grid w-11 shrink-0 place-items-center rounded-xl border border-destructive/30 text-destructive hover:bg-destructive/10 disabled:opacity-50"><Trash2 size={17}/></button>}</div>)}{filteredItems.length===0&&<div className="rounded-2xl border border-dashed border-border p-8 text-center"><Swords className="mx-auto h-8 w-8 text-muted-foreground"/><p className="mt-2 font-bold">{items.length===0 ? "No tournaments yet" : "No matching tournaments"}</p><p className="text-sm text-muted-foreground">{items.length===0 ? "Host the first Chessly knockout tournament." : "Try another tournament name or join with its code."}</p></div>}</div>
  </div>;
}

import { useEffect, useMemo, useState } from "react";
import {
  addDoc, collection, doc, getDocs, onSnapshot, query, runTransaction,
  setDoc, updateDoc, where,
} from "firebase/firestore";
import { toast } from "sonner";
import { Check, Clock3, Gamepad2, Search, UserPlus, Users, X } from "lucide-react";
import { db } from "@/integrations/firebase/client";
import { useAuth } from "@/hooks/useAuth";
import { GAME_MODES, getInitialFenForMode, type GameModeId } from "@/lib/chess/modes";
import type { MultiplayerGameRow } from "@/components/chess/MultiplayerLobby";

type Friend = { id: string; display_name: string; avatar_url?: string | null; country?: string };
type FriendRequest = { id: string; from_uid: string; to_uid: string; from_name: string; to_name: string; status: string };
type InviteRow = MultiplayerGameRow & { invited_player_id: string };

interface FriendsPanelProps {
  onEnterRoom: (game: MultiplayerGameRow, color: "w" | "b") => void;
}

const friendKey = (a: string, b: string) => [a, b].sort().join("_");

export function FriendsPanel({ onEnterRoom }: FriendsPanelProps) {
  const { user, profile } = useAuth();
  const [searchName, setSearchName] = useState("");
  const [searching, setSearching] = useState(false);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [incoming, setIncoming] = useState<FriendRequest[]>([]);
  const [outgoing, setOutgoing] = useState<FriendRequest[]>([]);
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [mode, setMode] = useState<GameModeId>("blitz");
  const [timeControl, setTimeControl] = useState("5+0");
  const [busy, setBusy] = useState("");

  const selectedMode = useMemo(() => GAME_MODES.find((item) => item.id === mode) ?? GAME_MODES[1]!, [mode]);

  useEffect(() => {
    if (!user || user.isAnonymous) return;
    const unsubFriends = onSnapshot(
      query(collection(db, "friends"), where("members", "array-contains", user.uid)),
      async (snapshot) => {
        const ids = snapshot.docs.map((item) => {
          const members = item.data()["members"] as string[];
          return members.find((id) => id !== user.uid) ?? "";
        }).filter(Boolean);
        if (!ids.length) { setFriends([]); return; }
        const profiles = await Promise.all(ids.map(async (id) => {
          const result = await getDocs(query(collection(db, "profiles"), where("__name__", "==", id)));
          if (result.empty) return null;
          const data = result.docs[0]!.data();
          return { id, display_name: String(data["display_name"] ?? "Chess Player"), avatar_url: data["avatar_url"] as string | null, country: String(data["country"] ?? "SE") };
        }));
        setFriends(profiles.filter((item): item is Friend => item !== null));
      },
      (error) => toast.error(`Friends could not load: ${error.message}`),
    );
    const unsubIncoming = onSnapshot(query(collection(db, "friend_requests"), where("to_uid", "==", user.uid), where("status", "==", "pending")), (snapshot) => {
      setIncoming(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as FriendRequest)));
    }, (error) => toast.error(`Friend requests failed: ${error.message}`));
    const unsubOutgoing = onSnapshot(query(collection(db, "friend_requests"), where("from_uid", "==", user.uid), where("status", "==", "pending")), (snapshot) => {
      setOutgoing(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as FriendRequest)));
    });
    const unsubInvites = onSnapshot(query(collection(db, "multiplayer_games"), where("invited_player_id", "==", user.uid), where("status", "==", "waiting")), (snapshot) => {
      setInvites(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as InviteRow)));
    }, (error) => toast.error(`Game invitations failed: ${error.message}`));
    return () => { unsubFriends(); unsubIncoming(); unsubOutgoing(); unsubInvites(); };
  }, [user?.uid]);

  const addFriend = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || user.isAnonymous) { toast.error("Sign in with email to add friends."); return; }
    const name = searchName.trim();
    if (!name) return;
    setSearching(true);
    try {
      const result = await getDocs(query(collection(db, "profiles"), where("display_name", "==", name)));
      const match = result.docs.find((item) => item.id !== user.uid);
      if (!match) { toast.error("Player not found. Check the exact display name."); return; }
      const existing = await getDocs(query(collection(db, "friends"), where("members", "array-contains", user.uid)));
      if (existing.docs.some((item) => (item.data()["members"] as string[]).includes(match.id))) {
        toast.info("You are already friends.");
        return;
      }
      const duplicate = await getDocs(query(collection(db, "friend_requests"), where("from_uid", "==", user.uid), where("to_uid", "==", match.id), where("status", "==", "pending")));
      if (!duplicate.empty) { toast.info("Friend request already sent."); return; }
      await addDoc(collection(db, "friend_requests"), {
        from_uid: user.uid, to_uid: match.id, from_name: profile.display_name,
        to_name: String(match.data()["display_name"] ?? name), status: "pending",
        created_at: new Date().toISOString(),
      });
      setSearchName("");
      toast.success("Friend request sent.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not send friend request."); }
    finally { setSearching(false); }
  };

  const acceptRequest = async (request: FriendRequest) => {
    if (!user) return;
    setBusy(request.id);
    try {
      const batchFriendId = friendKey(request.from_uid, request.to_uid);
      await setDoc(doc(db, "friends", batchFriendId), {
        members: [request.from_uid, request.to_uid].sort(),
        created_at: new Date().toISOString(),
        request_id: request.id,
      });
      await updateDoc(doc(db, "friend_requests", request.id), { status: "accepted" });
      toast.success(`You and ${request.from_name} are now friends.`);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not accept request."); }
    finally { setBusy(""); }
  };

  const createInvite = async (friend: Friend) => {
    if (!user || user.isAnonymous) return;
    const preset = selectedMode.presets.find((item) => item.id === timeControl) ?? selectedMode.presets[0]!;
    setBusy(friend.id);
    const initialFen = getInitialFenForMode(mode);
    const roomCode = Math.random().toString(36).slice(2, 8).toUpperCase();
    try {
      const created = await addDoc(collection(db, "multiplayer_games"), {
        room_code: roomCode, mode, time_control: preset.id, status: "waiting",
        white_player_id: user.uid, white_name: profile.display_name,
        white_elo: profile[selectedMode.eloCategory], white_country: profile.country,
        black_player_id: null, black_name: "", black_elo: 100, black_country: "",
        invited_player_id: friend.id, invited_player_name: friend.display_name,
        initial_fen: initialFen, current_fen: initialFen, moves: [],
        white_time_ms: preset.baseMs, black_time_ms: preset.baseMs,
        white_checks: 0, black_checks: 0, winner: null, result_reason: null,
        created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      });
      const game = {
        id: created.id, room_code: roomCode, mode, time_control: preset.id, status: "waiting",
        white_player_id: user.uid, white_name: profile.display_name,
        white_elo: profile[selectedMode.eloCategory], white_country: profile.country,
        black_player_id: null, black_name: "", black_elo: 100, black_country: "",
        initial_fen: initialFen, current_fen: initialFen, moves: [],
        white_time_ms: preset.baseMs, black_time_ms: preset.baseMs,
        white_checks: 0, black_checks: 0, winner: null, result_reason: null,
      } as MultiplayerGameRow;
      toast.success(`Game invitation sent to ${friend.display_name}.`);
      onEnterRoom(game, "w");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not send game invitation."); }
    finally { setBusy(""); }
  };

  const acceptInvite = async (game: InviteRow) => {
    if (!user) return;
    setBusy(game.id);
    try {
      const ref = doc(db, "multiplayer_games", game.id);
      const joined = await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists()) throw new Error("This invitation is no longer available.");
        const current = snapshot.data() as InviteRow;
        if (current.status !== "waiting" || current.invited_player_id !== user.uid || current.black_player_id) {
          throw new Error("This invitation has already been accepted.");
        }
        const patch = {
          status: "active", black_player_id: user.uid, black_name: profile.display_name,
          black_elo: profile[(GAME_MODES.find((item) => item.id === current.mode) ?? GAME_MODES[1]!).eloCategory],
          black_country: profile.country, updated_at: new Date().toISOString(),
        };
        transaction.update(ref, patch);
        return { ...current, ...patch, id: snapshot.id } as MultiplayerGameRow;
      });
      onEnterRoom(joined, "b");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not join this invitation."); }
    finally { setBusy(""); }
  };

  if (!user || user.isAnonymous) return <div className="rounded-2xl border border-border bg-card p-6"><h2 className="text-xl font-black">Sign in to use Friends</h2><p className="mt-2 text-sm text-muted-foreground">Friend lists and invitations are available to registered players.</p></div>;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div><p className="text-xs font-bold uppercase tracking-widest text-primary">Your chess circle</p><h1 className="text-3xl font-black">Friends</h1><p className="text-sm text-muted-foreground">Add players by their exact Chessly display name, then challenge them.</p></div>
      <form onSubmit={addFriend} className="flex gap-2 rounded-2xl border border-border bg-card p-3">
        <input value={searchName} onChange={(event) => setSearchName(event.target.value)} placeholder="Search exact player name" className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-3 text-sm"/>
        <button disabled={searching || !searchName.trim()} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground disabled:opacity-50"><UserPlus size={17}/>{searching ? "Searching" : "Add"}</button>
      </form>
      {incoming.length > 0 && <section className="rounded-2xl border border-border bg-card p-4"><h2 className="mb-3 flex items-center gap-2 font-black"><Users size={18}/> Friend requests</h2>{incoming.map((request) => <div key={request.id} className="flex items-center justify-between gap-3 border-t border-border py-3"><span className="font-semibold">{request.from_name}</span><button disabled={busy===request.id} onClick={() => void acceptRequest(request)} className="rounded-lg bg-primary px-3 py-2 text-xs font-bold text-primary-foreground"><Check size={14} className="mr-1 inline"/>Accept</button></div>)}</section>}
      {outgoing.length > 0 && <p className="text-xs text-muted-foreground">Pending requests: {outgoing.map((item) => item.to_name).join(", ")}</p>}
      {invites.length > 0 && <section className="rounded-2xl border border-primary/40 bg-primary/5 p-4"><h2 className="mb-3 flex items-center gap-2 font-black"><Gamepad2 size={18}/> Game invitations</h2>{invites.map((game) => <div key={game.id} className="flex items-center justify-between gap-3 border-t border-border py-3"><div><b>{game.white_name}</b><p className="text-xs text-muted-foreground">{game.mode.toUpperCase()} · {game.time_control}</p></div><button disabled={busy===game.id} onClick={() => void acceptInvite(game)} className="rounded-lg bg-primary px-3 py-2 text-xs font-bold text-primary-foreground">Accept & Play</button></div>)}</section>}
      <section className="rounded-2xl border border-border bg-card p-4"><h2 className="mb-3 flex items-center gap-2 font-black"><Users size={18}/> Friends ({friends.length})</h2>{friends.length===0 ? <p className="py-5 text-center text-sm text-muted-foreground">No friends yet. Search for a player's exact display name above.</p> : <div className="space-y-3">{friends.map((friend) => <div key={friend.id} className="flex items-center gap-3 border-t border-border pt-3"><div className="grid h-10 w-10 place-items-center overflow-hidden rounded-full bg-secondary font-bold">{friend.avatar_url ? <img src={friend.avatar_url} alt="" className="h-full w-full object-cover"/> : friend.display_name.slice(0,1).toUpperCase()}</div><div className="min-w-0 flex-1"><b className="block truncate">{friend.display_name}</b><span className="text-xs text-muted-foreground">{friend.country ?? "SE"}</span></div><button disabled={Boolean(busy)} onClick={() => void createInvite(friend)} className="rounded-lg bg-primary px-3 py-2 text-xs font-bold text-primary-foreground disabled:opacity-50"><Gamepad2 size={14} className="mr-1 inline"/>Invite</button></div>)}</div>}</section>
      <section className="rounded-2xl border border-border bg-card p-4"><h2 className="mb-3 font-black">Challenge settings</h2><label className="mb-1 block text-xs font-semibold text-muted-foreground">Game mode</label><select value={mode} onChange={(event) => {const next=event.target.value as GameModeId;setMode(next);setTimeControl(GAME_MODES.find((item)=>item.id===next)?.presets[0]?.id ?? "5+0");}} className="w-full rounded-xl border border-border bg-background px-3 py-3 text-sm">{GAME_MODES.map((item)=><option key={item.id} value={item.id}>{item.name}</option>)}</select><label className="mb-1 mt-3 block text-xs font-semibold text-muted-foreground">Time control</label><select value={timeControl} onChange={(event)=>setTimeControl(event.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-3 text-sm">{selectedMode.presets.map((item)=><option key={item.id} value={item.id}>{item.label}</option>)}</select></section>
    </div>
  );
}

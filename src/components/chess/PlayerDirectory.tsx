import { useState } from "react";
import { collection, endAt, getDocs, limit, orderBy, query, startAt } from "firebase/firestore";
import type { User } from "firebase/auth";
import { Search, ShieldCheck, Crown, Ban, UserRound, Trophy } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/integrations/firebase/client";
import { runAdminAction, type AdminAction } from "@/lib/chess/admin";

type PlayerRecord = {
  id: string;
  display_name: string;
  username_lower?: string | undefined;
  avatar_url: string | null;
  country: string;
  bio?: string;
  elo_bullet: number;
  elo_blitz: number;
  elo_rapid: number;
  elo_classical: number;
  elo_fischer: number;
  games_played: number;
  wins: number;
  losses: number;
  draws: number;
  gm_badge_enabled?: boolean;
  is_admin?: boolean;
  is_owner?: boolean;
  banned?: boolean;
};

function normalize(data: Record<string, unknown>, id: string): PlayerRecord {
  const number = (key: string) => Number(data[key] ?? 100);
  return {
    id,
    display_name: typeof data["display_name"] === "string" ? data["display_name"] : "Chess Player",
    username_lower: typeof data["username_lower"] === "string" ? data["username_lower"] : undefined,
    avatar_url: typeof data["avatar_url"] === "string" ? data["avatar_url"] : null,
    country: typeof data["country"] === "string" ? data["country"] : "SE",
    bio: typeof data["bio"] === "string" ? data["bio"] : "",
    elo_bullet: number("elo_bullet"),
    elo_blitz: number("elo_blitz"),
    elo_rapid: number("elo_rapid"),
    elo_classical: number("elo_classical"),
    elo_fischer: number("elo_fischer"),
    games_played: Number(data["games_played"] ?? 0),
    wins: Number(data["wins"] ?? 0),
    losses: Number(data["losses"] ?? 0),
    draws: Number(data["draws"] ?? 0),
    gm_badge_enabled: data["gm_badge_enabled"] !== false,
    is_admin: data["is_admin"] === true,
    is_owner: data["is_owner"] === true,
    banned: data["banned"] === true,
  };
}

function RoleBadges({ player }: { player: PlayerRecord }) {
  const gm = player.gm_badge_enabled !== false && Math.max(player.elo_bullet, player.elo_blitz, player.elo_rapid, player.elo_classical, player.elo_fischer) >= 2500;
  return <div className="flex flex-wrap gap-1.5">
    {gm && <span className="rounded-md border border-amber-400/50 bg-amber-400/15 px-2 py-1 text-[10px] font-black text-amber-700 dark:text-amber-300">GM</span>}
    {player.is_owner && <span className="rounded-md border border-violet-400/50 bg-violet-400/15 px-2 py-1 text-[10px] font-black text-violet-700 dark:text-violet-300"><Crown className="mr-1 inline h-3 w-3"/> OWNER</span>}
    {!player.is_owner && player.is_admin && <span className="rounded-md border border-sky-400/50 bg-sky-400/15 px-2 py-1 text-[10px] font-black text-sky-700 dark:text-sky-300"><ShieldCheck className="mr-1 inline h-3 w-3"/> ADMIN</span>}
    {player.banned && <span className="rounded-md bg-destructive/15 px-2 py-1 text-[10px] font-black text-destructive">BANNED</span>}
  </div>;
}

export function PlayerDirectory({ user, isAdmin, isOwner, mode = "search" }: {
  user: User | null;
  isAdmin: boolean;
  isOwner: boolean;
  mode?: "search" | "admin";
}) {
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<PlayerRecord[]>([]);
  const [selected, setSelected] = useState<PlayerRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState(false);
  const adminMode = mode === "admin" && isAdmin;

  async function searchPlayers() {
    const value = term.trim().toLowerCase();
    if (value.length < 2) { toast.error("Enter at least 2 characters."); return; }
    if (!user || user.isAnonymous) { toast.error("Sign in to search players."); return; }
    setBusy(true);
    setSearched(true);
    setSelected(null);
    try {
      const snap = await getDocs(query(
        collection(db, "profiles"),
        orderBy("username_lower"),
        startAt(value),
        endAt(value + "\uf8ff"),
        limit(25),
      ));
      const found = snap.docs.map(item => normalize(item.data(), item.id));
      setResults(found);
      if (found.length === 0) toast.info("No matching Chessly players found.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Player search failed.");
    } finally { setBusy(false); }
  }

  async function act(player: PlayerRecord, action: AdminAction) {
    if (!adminMode || !isAdmin || !user || player.id === user.uid) return;
    if ((action === "promote" || action === "demote") && !isOwner) {
      toast.error("Only the owner can change administrator roles."); return;
    }
    if ((player.is_owner || player.is_admin) && !isOwner) {
      toast.error("Only the owner can moderate another administrator."); return;
    }
    const label = action === "promote" ? "make this player an admin" : action === "demote" ? "remove this player's admin role" : action === "ban" ? "ban this player" : "unban this player";
    if (!window.confirm(`Are you sure you want to ${label}?`)) return;
    setBusy(true);
    try {
      await runAdminAction(player.id, action);
      toast.success(action === "promote" ? "Administrator role granted." : action === "demote" ? "Administrator role removed." : action === "ban" ? "Player banned." : "Player unbanned.");
      await searchPlayers();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Admin action failed. Deploy the Chessly Cloud Functions first.");
    } finally { setBusy(false); }
  }

  const title = adminMode ? "Admin player search" : "Find players";
  return <div className="space-y-5">
    <section className="rounded-2xl border border-border bg-card p-5">
      <p className="text-xs font-bold uppercase tracking-widest text-primary">{adminMode ? "Staff tools" : "Chessly community"}</p>
      <h1 className="mt-1 text-3xl font-black">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{adminMode ? "Search every registered player, review their public profile and manage roles or bans." : "Search by player username and open their public Chessly profile."}</p>
      <form className="mt-5 flex gap-2" onSubmit={event => { event.preventDefault(); void searchPlayers(); }}>
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-background px-3"><Search className="h-5 w-5 shrink-0 text-muted-foreground"/><input value={term} onChange={event=>setTerm(event.target.value)} placeholder="Search username…" maxLength={32} className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none"/></div>
        <button disabled={busy} className="rounded-xl bg-primary px-4 py-3 text-sm font-black text-primary-foreground disabled:opacity-50">{busy ? "Searching…" : "Search"}</button>
      </form>
    </section>
    {selected && <section className="space-y-4 rounded-2xl border border-primary/30 bg-card p-5">
      <button onClick={()=>setSelected(null)} className="text-xs font-bold text-muted-foreground">← Back to results</button>
      <div className="flex items-center gap-4">
        <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl bg-secondary text-3xl font-black">{selected.avatar_url ? <img src={selected.avatar_url} alt="" className="h-full w-full object-cover"/> : selected.display_name.slice(0,1).toUpperCase()}</div>
        <div className="min-w-0"><h2 className="text-2xl font-black">{selected.display_name}</h2><p className="text-xs text-muted-foreground">{selected.country} · {selected.games_played} games</p><div className="mt-2"><RoleBadges player={selected}/></div></div>
      </div>
      <p className="rounded-xl bg-secondary/60 p-3 text-sm">{selected.bio?.trim() || "This player hasn't written a bio yet."}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {([["Bullet",selected.elo_bullet],["Blitz",selected.elo_blitz],["Rapid",selected.elo_rapid],["Classical",selected.elo_classical],["Fischer Random",selected.elo_fischer]] as const).map(([label,elo])=><div key={label} className="rounded-xl bg-secondary/70 p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="text-2xl font-black">{elo}</p></div>)}
      </div>
      <div className="grid grid-cols-3 gap-2 text-center"><div className="rounded-lg border border-border p-2"><b>{selected.wins}</b><p className="text-xs text-muted-foreground">Wins</p></div><div className="rounded-lg border border-border p-2"><b>{selected.losses}</b><p className="text-xs text-muted-foreground">Losses</p></div><div className="rounded-lg border border-border p-2"><b>{selected.draws}</b><p className="text-xs text-muted-foreground">Draws</p></div></div>
      {adminMode && selected.id !== user?.uid && <div className="space-y-2 border-t border-border pt-4">
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Administrator actions</p>
        {isOwner && !selected.is_owner && <button disabled={busy} onClick={()=>void act(selected,selected.is_admin?"demote":"promote")} className="w-full rounded-xl border border-primary/40 bg-primary/10 p-3 text-sm font-bold">{selected.is_admin ? "Remove admin role" : "Make admin"}</button>}
        {!selected.is_owner && (!selected.is_admin || isOwner) && <button disabled={busy} onClick={()=>void act(selected,selected.banned?"unban":"ban")} className="w-full rounded-xl border border-destructive/30 p-3 text-sm font-bold text-destructive"><Ban className="mr-2 inline h-4 w-4"/>{selected.banned ? "Unban player" : "Ban player"}</button>}
      </div>}
    </section>}
    {!selected && <section className="space-y-2">
      {results.map(player=><button key={player.id} onClick={()=>setSelected(player)} className="flex w-full items-center gap-3 rounded-xl border border-border bg-card p-3 text-left transition hover:border-primary/50">
        <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-secondary font-black">{player.avatar_url ? <img src={player.avatar_url} alt="" className="h-full w-full object-cover"/> : player.display_name.slice(0,1).toUpperCase()}</div>
        <div className="min-w-0 flex-1"><p className="truncate font-black">{player.display_name}</p><p className="text-xs text-muted-foreground">Rapid {player.elo_rapid} · {player.games_played} games</p><RoleBadges player={player}/></div>
        <UserRound className="h-5 w-5 text-muted-foreground"/>
      </button>)}
      {searched && results.length===0 && <p className="rounded-xl border border-border bg-card p-5 text-center text-sm text-muted-foreground">No players found. Try a different username.</p>}
      {!searched && <p className="rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground"><Trophy className="mx-auto mb-2 h-6 w-6"/>Enter a username above to find a player.</p>}
    </section>}
  </div>;
}

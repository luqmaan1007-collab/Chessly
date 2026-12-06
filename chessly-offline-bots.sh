#!/data/data/com.termux/files/usr/bin/bash
# Chessly offline-only patch: local guest profile + bot-only play + PWA cache.
set -euo pipefail

ROOT="$(pwd)"
if [[ ! -f "$ROOT/package.json" || ! -f "$ROOT/src/routes/index.tsx" ]]; then
  if [[ -d "$HOME/chessapp" && -f "$HOME/chessapp/src/routes/index.tsx" ]]; then ROOT="$HOME/chessapp"; else
    echo "ERROR: Run this from the Chessly project folder (~/chessapp)."
    exit 1
  fi
fi
cd "$ROOT"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP="$ROOT/.chessly-offline-backup-$STAMP"
mkdir -p "$BACKUP"
for f in src/hooks/useAuth.tsx src/routes/index.tsx src/routes/__root.tsx src/components/chess/AccountModal.tsx; do
  [[ -f "$f" ]] && mkdir -p "$BACKUP/$(dirname "$f")" && cp -p "$f" "$BACKUP/$f"
done
[[ -f src/routes/finishSignUp.tsx ]] && cp -p src/routes/finishSignUp.tsx "$BACKUP/finishSignUp.tsx"

python - <<'PY'
from pathlib import Path
import re, sys
root=Path('.')

# 1) Replace Firebase-backed authentication with a persistent local-only guest profile.
use_auth = r'''import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "firebase/auth";
import type { GameModeConfig } from "@/lib/chess/modes";

export interface UserProfile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  country: string;
  elo_bullet: number;
  elo_blitz: number;
  elo_rapid: number;
  elo_classical: number;
  elo_fischer: number;
  games_played: number;
  wins: number;
  losses: number;
  draws: number;
}

const PROFILE_KEY = "chessly-offline-profile-v1";
const DEFAULT_PROFILE: UserProfile = {
  id: "offline-player", display_name: "Player", avatar_url: null, country: "SE",
  elo_bullet: 100, elo_blitz: 100, elo_rapid: 100, elo_classical: 100, elo_fischer: 100,
  games_played: 0, wins: 0, losses: 0, draws: 0,
};

interface AuthContextValue {
  user: User | null;
  isGuest: boolean;
  profile: UserProfile;
  loading: boolean;
  signUp: (params: { email: string; displayName: string; country: string; avatarUrl?: string | null }) => Promise<{ error: string | null; needsConfirmation: boolean }>;
  signIn: (email: string) => Promise<{ error: string | null }>;
  continueAsGuest: () => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  updateProfile: (updates: { display_name?: string; country?: string; avatar_url?: string | null }) => Promise<{ error: string | null }>;
  recordGameResult: (params: { eloCategory: GameModeConfig["eloCategory"]; eloDelta: number; result: "win" | "loss" | "draw" }) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function saveProfile(profile: UserProfile) {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)); } catch (error) { console.warn("Could not save offline profile", error); }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<UserProfile>;
        setProfile({ ...DEFAULT_PROFILE, ...saved, id: "offline-player" });
      } else {
        saveProfile(DEFAULT_PROFILE);
      }
    } catch { saveProfile(DEFAULT_PROFILE); }
  }, []);

  const updateProfile: AuthContextValue["updateProfile"] = async (updates) => {
    const next = { ...profile, ...updates, id: "offline-player" };
    setProfile(next); saveProfile(next);
    return { error: null };
  };

  const recordGameResult: AuthContextValue["recordGameResult"] = async ({ eloCategory, eloDelta, result }) => {
    const next: UserProfile = {
      ...profile,
      [eloCategory]: Math.max(100, profile[eloCategory] + eloDelta),
      games_played: profile.games_played + 1,
      wins: profile.wins + (result === "win" ? 1 : 0),
      losses: profile.losses + (result === "loss" ? 1 : 0),
      draws: profile.draws + (result === "draw" ? 1 : 0),
    };
    setProfile(next); saveProfile(next);
  };

  const continueAsGuest: AuthContextValue["continueAsGuest"] = async () => ({ error: null });
  const signIn: AuthContextValue["signIn"] = async () => ({ error: "Chessly is in offline mode. Email sign-in is disabled." });
  const signUp: AuthContextValue["signUp"] = async () => ({ error: "Chessly is in offline mode. Accounts are disabled; your progress is saved on this device.", needsConfirmation: false });
  const signOut = async () => {
    const reset = { ...DEFAULT_PROFILE };
    setProfile(reset); saveProfile(reset);
    localStorage.removeItem("chessly-onboarding-done");
  };
  const refreshProfile = async () => {
    try { const raw = localStorage.getItem(PROFILE_KEY); if (raw) setProfile({ ...DEFAULT_PROFILE, ...JSON.parse(raw), id: "offline-player" }); } catch { /* keep current profile */ }
  };

  return <AuthContext.Provider value={{ user: null, isGuest: true, profile, loading, signUp, signIn, continueAsGuest, signOut, updateProfile, recordGameResult, refreshProfile }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
'''
(root/'src/hooks/useAuth.tsx').write_text(use_auth)

# 2) Strip online multiplayer/Firebase sync from the game screen; bot play remains local.
p=root/'src/routes/index.tsx'
s=p.read_text()
s=s.replace('import { MultiplayerLobby, type MultiplayerGameRow } from "@/components/chess/MultiplayerLobby";\n','')
s=s.replace('import { doc, onSnapshot, updateDoc } from "firebase/firestore";\nimport { db } from "@/integrations/firebase/client";\n','')
s=s.replace('type Screen = "dashboard" | "profile" | "playhub" | "bots" | "multiplayer" | "coaches" | "lessons" | "game";\n', 'type Screen = "dashboard" | "profile" | "playhub" | "bots" | "multiplayer" | "coaches" | "lessons" | "game";\ntype MultiplayerGameRow = { id: string; current_fen: string };\n')
# Replace external sound downloads with local WebAudio beeps.
start=s.index('function playMoveSound(')
end=s.index('\nfunction ChesslyHome()', start)
s=s[:start]+'''function playLocalTone(frequency: number, duration = 0.055) {
  try {
    const AudioCtx = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.045, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    oscillator.connect(gain); gain.connect(ctx.destination);
    oscillator.start(); oscillator.stop(ctx.currentTime + duration);
    oscillator.onended = () => { void ctx.close(); };
  } catch { /* audio is optional and fully local */ }
}
function playMoveSound(capture = false) { playLocalTone(capture ? 520 : 390); }
function playGameEndSound() { playLocalTone(620, 0.12); }
''' + s[end:]
# Remove Firestore listener effect exactly from marker to next callback.
marker='  useEffect(() => {\n    if (!roomGame) return;\n    const unsubscribe = onSnapshot('
if marker in s:
    a=s.index(marker)
    b=s.index('\n\n  const startNewGame',a)
    s=s[:a]+s[b:]
else:
    print('WARNING: Firestore listener block not found')
# Remove cloud update branch in makeMove.
old='''      } else {
        const moveList = game.history();
        void updateDoc(doc(db, "multiplayer_games", roomGame.id), {
          current_fen: game.fen(), moves: moveList,
          status: game.isGameOver() ? "finished" : "active",
          winner: game.isCheckmate() ? (game.turn() === "w" ? "black" : "white") : null,
          result_reason: game.isCheckmate() ? "checkmate" : game.isDraw() ? "draw" : null,
          last_move_at: new Date().toISOString(), updated_at: new Date().toISOString()
        }).catch((error) => toast.error(`Move sync failed: ${error.message}`));
      }
'''
if old in s: s=s.replace(old,'      }\n')
else: print('WARNING: Firestore move-sync block not found')
# Replace multiplayer screen with an offline-only explanation and bot shortcut.
old_start='      {screen === "multiplayer" && <div className="space-y-5">'
if old_start in s:
    a=s.index(old_start)
    b=s.index('\n\n      {screen === "coaches"',a)
    replacement='''      {screen === "multiplayer" && <div className="space-y-5"><button onClick={()=>nav("playhub")} className="inline-flex items-center gap-2 text-sm font-bold text-muted-foreground"><ArrowLeft size={18}/> Back</button><div className="rounded-2xl border border-primary/30 bg-card p-6"><div className="text-4xl">📴</div><h1 className="mt-3 text-2xl font-black">Offline mode</h1><p className="mt-2 text-sm text-muted-foreground">Online multiplayer is disabled. Chessly works without an internet connection and you can play against its built-in bots and engines.</p><button onClick={()=>nav("bots")} className="mt-5 w-full rounded-xl bg-primary px-4 py-3 font-bold text-primary-foreground">Choose a bot</button></div></div>}'''
    s=s[:a]+replacement+s[b:]
else: print('WARNING: multiplayer screen block not found')
# Make onboarding completion persistent locally, not session-only.
s=s.replace('''      const storage = isGuest ? window.sessionStorage : window.localStorage;
      setOnboardingDone(storage.getItem("chessly-onboarding-done") === "1");''','''      setOnboardingDone(window.localStorage.getItem("chessly-onboarding-done") === "1");''')
s=s.replace('(isGuest ? window.sessionStorage : window.localStorage).getItem("chessly-onboarding-done")', 'window.localStorage.getItem("chessly-onboarding-done")')
s=s.replace('(isGuest ? window.sessionStorage : window.localStorage).setItem("chessly-onboarding-done","1")', 'window.localStorage.setItem("chessly-onboarding-done","1")')
# Update visible copy to make offline/bot-only behavior clear.
s=s.replace('Play a person online or challenge a bot.', 'Play Chessly bots and engines offline.')
s=s.replace('Play a real player or wait for someone to join.', 'Online play is disabled in offline mode.')
s=s.replace('Find a real player or challenge a bot.', 'Play built-in bots without internet.')
s=s.replace('Find players online', 'Offline bot games')
s=s.replace('Rapid rating updated using Elo scoring', 'Local rapid rating updated')
p.write_text(s)

# 3) Account modal shows local guest profile instead of online sign-in forms.
p=root/'src/components/chess/AccountModal.tsx'
s=p.read_text()
s=s.replace('const { user, profile, signIn, signUp, signOut, updateProfile } = useAuth();','const { user, isGuest, profile, signIn, signUp, signOut, updateProfile } = useAuth();')
s=s.replace('{user ? (','{user || isGuest ? (')
s=s.replace('Profile Picture (Upload or Image URL)','Profile Picture (Upload)')
s=s.replace('placeholder="https://..."','placeholder="Choose a local image below"')
s=s.replace('Profile Picture (Upload or Image URL)','Profile Picture (Upload)')
p.write_text(s)

# 4) Remove online font fetches and register a same-origin offline service worker.
p=root/'src/routes/__root.tsx'
s=p.read_text()
s=s.replace('''      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500;600;700&family=Space+Grotesk:wght@600;700&display=swap",
      },
''','')
s=s.replace('''function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (''','''function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  useEffect(() => {
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((error) => console.warn("Offline cache registration failed", error));
    }
  }, []);

  return (''')
s=s.replace('Chessly — Play Chess Online, Bots, Lessons & Engines','Chessly — Offline Chess Bots & Lessons')
s=s.replace('Play Bullet, Blitz, Rapid, Fischer Random, 100+ bots, custom chess engines, interactive coaches, and live multiplayer.','Play chess offline against built-in bots and engines, track local ratings, and learn with lessons.')
p.write_text(s)

# 5) Offline cache worker: cache the app shell and same-origin assets after first visit.
(root/'public').mkdir(exist_ok=True)
(root/'public/sw.js').write_text(r'''const CACHE = "chessly-offline-v1";
self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const response = await fetch("/", { cache: "reload" });
    if (response.ok) {
      await cache.put("/", response.clone());
      const html = await response.text();
      const assets = [...html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css)(?:\?[^"']*)?)["']/g)].map((match) => match[1]).filter((url) => url.startsWith("/"));
      await Promise.all(assets.map((url) => cache.add(url).catch(() => undefined)));
    }
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", (event) => { event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("chessly-offline-") && key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (event) => {
  const request = event.request; const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  event.respondWith(caches.match(request).then((cached) => {
    if (cached) return cached;
    return fetch(request).then((response) => { if (response && response.ok) { const copy = response.clone(); caches.open(CACHE).then((cache) => cache.put(request, copy)); } return response; }).catch(() => request.mode === "navigate" ? caches.match("/") : Response.error());
  }));
});
''')

# 6) Remove the email-link landing route from this offline-only build.
finish=root/'src/routes/finishSignUp.tsx'
if finish.exists(): finish.unlink()

print("Patched offline-only mode: local guest profile, bot-only navigation, local sounds, offline cache.")
PY

# Build route tree/dependencies using the project's existing install, if available.
if [[ -x node_modules/.bin/vite ]]; then
  echo "[1/2] Running production build..."
  if npm run build; then
    echo "[2/2] Build passed."
  else
    echo "Build failed. The source patch is applied; see the error above."
    echo "Backup: $BACKUP"
    exit 2
  fi
else
  echo "Dependencies are not installed; source patch is applied. Run npm install then npm run build when online."
fi

echo "DONE. Chessly is now bot-only and stores profile/rating progress locally on this device."
echo "Backup saved at: $BACKUP"
echo "For offline launch after first successful online load: open the installed site's URL, then disconnect internet."

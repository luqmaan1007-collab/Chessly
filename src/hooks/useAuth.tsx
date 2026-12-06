import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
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

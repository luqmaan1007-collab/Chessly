import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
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

const GUEST_PROFILE: UserProfile = {
  id: "guest",
  display_name: "Guest Player",
  avatar_url: null,
  country: "US",
  elo_bullet: 100,
  elo_blitz: 100,
  elo_rapid: 100,
  elo_classical: 100,
  elo_fischer: 100,
  games_played: 0,
  wins: 0,
  losses: 0,
  draws: 0,
};

interface AuthContextValue {
  user: User | null;
  isGuest: boolean;
  profile: UserProfile;
  loading: boolean;
  signUp: (params: {
    email: string;
    password: string;
    displayName: string;
    country: string;
    avatarUrl?: string | null;
  }) => Promise<{ error: string | null; needsConfirmation: boolean }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }> ;
  verifyEmailOtp: (email: string, token: string) => Promise<{ error: string | null }>;
  continueAsGuest: () => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  updateProfile: (updates: {
    display_name?: string;
    country?: string;
    avatar_url?: string | null;
  }) => Promise<{ error: string | null }>;
  recordGameResult: (params: {
    eloCategory: GameModeConfig["eloCategory"];
    eloDelta: number;
    result: "win" | "loss" | "draw";
  }) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [profile, setProfile] = useState<UserProfile>(GUEST_PROFILE);
  const [loading, setLoading] = useState(true);

  const loadProfile = async (userId: string) => {
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();

    if (data) {
      setProfile(data as UserProfile);
    }
  };

  useEffect(() => {
    let active = true;

    const init = async () => {
      const { data } = await supabase.auth.getUser();
      if (!active) return;
      setUser(data.user ?? null);
      if (data.user) {
        setIsGuest(false);
        await loadProfile(data.user.id);
      } else {
        const guestRaw = window.sessionStorage.getItem("chessly-temporary-guest");
        if (guestRaw) {
          try { setProfile({ ...GUEST_PROFILE, ...JSON.parse(guestRaw) }); setIsGuest(true); }
          catch { window.sessionStorage.removeItem("chessly-temporary-guest"); setProfile(GUEST_PROFILE); setIsGuest(false); }
        } else { setProfile(GUEST_PROFILE); setIsGuest(false); }
      }
      setLoading(false);
    };

    init();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      if (nextUser) {
        setIsGuest(false);
        void loadProfile(nextUser.id);
      } else {
        const guestRaw = window.sessionStorage.getItem("chessly-temporary-guest");
        if (guestRaw) { try { setProfile({ ...GUEST_PROFILE, ...JSON.parse(guestRaw) }); setIsGuest(true); } catch { setProfile(GUEST_PROFILE); setIsGuest(false); } }
        else { setProfile(GUEST_PROFILE); setIsGuest(false); }
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signUp: AuthContextValue["signUp"] = async ({
    email,
    password,
    displayName,
    country,
    avatarUrl,
  }) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          display_name: displayName,
          country,
          avatar_url: avatarUrl ?? null,
        },
      },
    });
    if (error) return { error: error.message, needsConfirmation: false };
    return { error: null, needsConfirmation: !data.session };
  };

  const signIn: AuthContextValue["signIn"] = async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error ? error.message : null };
  };

  const verifyEmailOtp: AuthContextValue["verifyEmailOtp"] = async (email, token) => {
    const { error } = await supabase.auth.verifyOtp({ email, token, type: "signup" });
    return { error: error?.message ?? null };
  };

  const continueAsGuest: AuthContextValue["continueAsGuest"] = async () => {
    // Temporary, browser-session-only identity. No Supabase anonymous auth is used.
    const temporaryProfile: UserProfile = {
      ...GUEST_PROFILE,
      id: `local-guest-${crypto.randomUUID()}`,
      display_name: "Guest Player",
    };
    window.sessionStorage.setItem("chessly-temporary-guest", JSON.stringify(temporaryProfile));
    setUser(null);
    setProfile(temporaryProfile);
    setIsGuest(true);
    return { error: null };
  };

  const signOut = async () => {
    if (user) await supabase.auth.signOut();
    window.sessionStorage.removeItem("chessly-temporary-guest");
    window.localStorage.removeItem("chessly-onboarding-done");
    setUser(null);
    setIsGuest(false);
    setProfile(GUEST_PROFILE);
  };

  const updateProfile: AuthContextValue["updateProfile"] = async (updates) => {
    if (isGuest) {
      const next = { ...profile, ...updates };
      setProfile(next);
      window.sessionStorage.setItem("chessly-temporary-guest", JSON.stringify(next));
      return { error: null };
    }
    if (!user) return { error: "Sign in to save your profile." };
    const { data, error } = await supabase
      .from("profiles")
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq("id", user.id)
      .select("*")
      .single();

    if (error) return { error: error.message };
    if (data) setProfile(data as UserProfile);
    return { error: null };
  };

  const recordGameResult: AuthContextValue["recordGameResult"] = async ({
    eloCategory,
    eloDelta,
    result,
  }) => {
    const nextElo = Math.max(100, profile[eloCategory] + eloDelta);
    const nextProfile: UserProfile = {
      ...profile,
      [eloCategory]: nextElo,
      games_played: profile.games_played + 1,
      wins: profile.wins + (result === "win" ? 1 : 0),
      losses: profile.losses + (result === "loss" ? 1 : 0),
      draws: profile.draws + (result === "draw" ? 1 : 0),
    };
    setProfile(nextProfile);

    if (!user || user.is_anonymous) return;
    const eloPatch =
      eloCategory === "elo_bullet"
        ? { elo_bullet: nextElo }
        : eloCategory === "elo_blitz"
          ? { elo_blitz: nextElo }
          : eloCategory === "elo_rapid"
            ? { elo_rapid: nextElo }
            : eloCategory === "elo_classical"
              ? { elo_classical: nextElo }
              : { elo_fischer: nextElo };
    await supabase
      .from("profiles")
      .update({
        ...eloPatch,
        games_played: nextProfile.games_played,
        wins: nextProfile.wins,
        losses: nextProfile.losses,
        draws: nextProfile.draws,
        updated_at: new Date().toISOString(),
      })
      .eq("id", user.id);
  };

  const refreshProfile = async () => {
    if (user) await loadProfile(user.id);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isGuest,
        profile,
        loading,
        signUp,
        signIn,
        verifyEmailOtp,
        continueAsGuest,
        signOut,
        updateProfile,
        recordGameResult,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
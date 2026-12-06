import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, initializeFirebaseAuth, observeFirebaseUser, logoutFirebase, sendEmailSignInLink } from "@/firebase-auth";
import { db } from "@/integrations/firebase/client";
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
  id: "guest", display_name: "Guest Player", avatar_url: null, country: "US",
  elo_bullet: 100, elo_blitz: 100, elo_rapid: 100, elo_classical: 100, elo_fischer: 100,
  games_played: 0, wins: 0, losses: 0, draws: 0,
};

const PENDING_PROFILE_KEY = "chessly_pending_profile";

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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [profile, setProfile] = useState<UserProfile>(GUEST_PROFILE);
  const [loading, setLoading] = useState(true);

  const loadProfile = async (firebaseUser: User) => {
    const ref = doc(db, "profiles", firebaseUser.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      setProfile({ ...GUEST_PROFILE, ...snap.data(), id: firebaseUser.uid } as UserProfile);
      return;
    }
    let pending: Partial<UserProfile> = {};
    try { pending = JSON.parse(localStorage.getItem(PENDING_PROFILE_KEY) || "{}"); } catch { /* ignore invalid local metadata */ }
    const initial: UserProfile = {
      ...GUEST_PROFILE,
      id: firebaseUser.uid,
      display_name: pending.display_name || firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "Chess Player",
      country: pending.country || "SE",
      avatar_url: pending.avatar_url || firebaseUser.photoURL || null,
    };
    await setDoc(ref, { ...initial, email: firebaseUser.email, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
    localStorage.removeItem(PENDING_PROFILE_KEY);
    setProfile(initial);
  };

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    void initializeFirebaseAuth().then(() => {
      if (!active) return;
      unsubscribe = observeFirebaseUser(async (nextUser) => {
        if (!active) return;
        setUser(nextUser);
        if (nextUser) {
          setIsGuest(false);
          try { await loadProfile(nextUser); }
          catch (error) { console.error("Could not load Firebase profile", error); }
        } else {
          const guestRaw = sessionStorage.getItem("chessly-temporary-guest");
          if (guestRaw) {
            try { setProfile({ ...GUEST_PROFILE, ...JSON.parse(guestRaw) }); setIsGuest(true); }
            catch { sessionStorage.removeItem("chessly-temporary-guest"); setProfile(GUEST_PROFILE); setIsGuest(false); }
          } else { setProfile(GUEST_PROFILE); setIsGuest(false); }
        }
        setLoading(false);
      });
    }).catch((error) => {
      console.error("Firebase Auth initialization failed", error);
      if (active) setLoading(false);
    });
    return () => { active = false; unsubscribe(); };
  }, []);

  const signUp: AuthContextValue["signUp"] = async ({ email, displayName, country, avatarUrl }) => {
    try {
      localStorage.setItem(PENDING_PROFILE_KEY, JSON.stringify({
        display_name: displayName.trim(), country, avatar_url: avatarUrl ?? null,
      }));
      await sendEmailSignInLink(email);
      return { error: null, needsConfirmation: true };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Could not send sign-in link.", needsConfirmation: false };
    }
  };

  const signIn: AuthContextValue["signIn"] = async (email) => {
    try { await sendEmailSignInLink(email); return { error: null }; }
    catch (error) { return { error: error instanceof Error ? error.message : "Could not send sign-in link." }; }
  };

  const continueAsGuest: AuthContextValue["continueAsGuest"] = async () => {
    const temporaryProfile: UserProfile = { ...GUEST_PROFILE, id: `local-guest-${crypto.randomUUID()}` };
    sessionStorage.setItem("chessly-temporary-guest", JSON.stringify(temporaryProfile));
    setUser(null); setProfile(temporaryProfile); setIsGuest(true);
    return { error: null };
  };

  const signOut = async () => {
    await logoutFirebase();
    sessionStorage.removeItem("chessly-temporary-guest");
    localStorage.removeItem("chessly-onboarding-done");
    setUser(null); setIsGuest(false); setProfile(GUEST_PROFILE);
  };

  const updateProfile: AuthContextValue["updateProfile"] = async (updates) => {
    if (isGuest) {
      const next = { ...profile, ...updates };
      setProfile(next); sessionStorage.setItem("chessly-temporary-guest", JSON.stringify(next));
      return { error: null };
    }
    if (!user) return { error: "Sign in to save your profile." };
    try {
      const next = { ...profile, ...updates };
      await setDoc(doc(db, "profiles", user.uid), { ...updates, updated_at: new Date().toISOString() }, { merge: true });
      setProfile(next);
      return { error: null };
    } catch (error) { return { error: error instanceof Error ? error.message : "Could not update profile." }; }
  };

  const recordGameResult: AuthContextValue["recordGameResult"] = async ({ eloCategory, eloDelta, result }) => {
    const nextElo = Math.max(100, profile[eloCategory] + eloDelta);
    const nextProfile: UserProfile = {
      ...profile, [eloCategory]: nextElo, games_played: profile.games_played + 1,
      wins: profile.wins + (result === "win" ? 1 : 0),
      losses: profile.losses + (result === "loss" ? 1 : 0),
      draws: profile.draws + (result === "draw" ? 1 : 0),
    };
    setProfile(nextProfile);
    if (!user || user.isAnonymous) return;
    await setDoc(doc(db, "profiles", user.uid), {
      [eloCategory]: nextElo, games_played: nextProfile.games_played, wins: nextProfile.wins,
      losses: nextProfile.losses, draws: nextProfile.draws, updated_at: new Date().toISOString(),
    }, { merge: true });
  };

  const refreshProfile = async () => { if (user) await loadProfile(user); };

  return <AuthContext.Provider value={{ user, isGuest, profile, loading, signUp, signIn, continueAsGuest, signOut, updateProfile, recordGameResult, refreshProfile }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

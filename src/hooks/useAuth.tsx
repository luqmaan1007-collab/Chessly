import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "firebase/auth";
import { App } from "@capacitor/app";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import type { GameModeConfig } from "@/lib/chess/modes";
import { ensureChesslyOwner } from "@/lib/chess/admin";
import {
  completeEmailSignIn as finishFirebaseEmailSignIn,
  EMAIL_STORAGE_KEY,
  initializeFirebaseAuth,
  isEmailSignInLink,
  logoutFirebase,
  observeFirebaseUser,
  sendEmailSignInLink,
  signInWithGoogleFirebase,
} from "../firebase-auth.ts";

export interface UserProfile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  country: string;
  bio: string;
  gm_badge_enabled: boolean;
  elo_bullet: number;
  elo_blitz: number;
  elo_rapid: number;
  elo_classical: number;
  elo_fischer: number;
  games_played: number;
  wins: number;
  losses: number;
  draws: number;
  xp: number;
  study_xp_awards: string[];
}

const GUEST_KEY = "chessly-guest-session";
const AUTH_SESSION_KEY = "chessly-auth-session";
const PENDING_SIGNUP_KEY = "chessly-pending-signup";
const PROFILE_KEY = (id: string) => `chessly-profile-v2:${id}`;
const DEFAULT_PROFILE: UserProfile = {
  id: "offline-player", display_name: "Player", avatar_url: null, country: "SE", bio: "", gm_badge_enabled: true,
  elo_bullet: 100, elo_blitz: 100, elo_rapid: 100, elo_classical: 100, elo_fischer: 100,
  games_played: 0, wins: 0, losses: 0, draws: 0, xp: 0, study_xp_awards: [],
};

interface AuthContextValue {
  user: User | null;
  isAdmin: boolean;
  isOwner: boolean;
  isBanned: boolean;
  isGuest: boolean;
  profile: UserProfile;
  loading: boolean;
  emailLinkPending: boolean;
  signUp: (params: { email: string; displayName: string; country: string; avatarUrl?: string | null }) => Promise<{ error: string | null; needsConfirmation: boolean }>;
  signIn: (email: string) => Promise<{ error: string | null }>;
  signInWithGoogle: () => Promise<{ error: string | null }>;
  completeEmailSignIn: (email: string) => Promise<{ error: string | null }>;
  continueAsGuest: () => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  updateProfile: (updates: { display_name?: string; country?: string; avatar_url?: string | null; bio?: string; gm_badge_enabled?: boolean }) => Promise<{ error: string | null }>;
  recordGameResult: (params: { eloCategory: GameModeConfig["eloCategory"]; eloDelta: number; result: "win" | "loss" | "draw" }) => Promise<void>;
  refreshProfile: () => Promise<void>;
  awardStudyXp: (eventId: string, amount: number) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readProfile(key: string, id: string): UserProfile {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return { ...DEFAULT_PROFILE, ...(JSON.parse(raw) as Partial<UserProfile>), id };
    if (id === "guest") {
      const legacy = localStorage.getItem("chessly-offline-profile-v1");
      if (legacy) return { ...DEFAULT_PROFILE, ...(JSON.parse(legacy) as Partial<UserProfile>), id };
    }
  } catch (error) {
    console.warn("Could not restore Chessly profile", error);
  }
  return { ...DEFAULT_PROFILE, id };
}

function saveProfile(profile: UserProfile, key: string) {
  try {
    localStorage.setItem(key, JSON.stringify(profile));
    if (key === PROFILE_KEY("guest")) localStorage.setItem("chessly-offline-profile-v1", JSON.stringify(profile));
  } catch (error) {
    console.warn("Could not save Chessly profile", error);
  }
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [isBanned, setIsBanned] = useState(false);
  const [isGuest, setIsGuest] = useState(false);
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [loading, setLoading] = useState(true);
  const [emailLinkPending, setEmailLinkPending] = useState(false);
  const [pendingLinkUrl, setPendingLinkUrl] = useState("");

  useEffect(() => {
    let disposed = false;
    let unsubscribeAuth: (() => void) | undefined;
    let appListener: PluginListenerHandle | undefined;
    let sessionRestoreTimer: ReturnType<typeof setTimeout> | undefined;

    const handleIncomingLink = async (url: string) => {
      if (!url || !isEmailSignInLink(url)) return;
      if (disposed) return;
      setPendingLinkUrl(url);
      setEmailLinkPending(true);
      const savedEmail = localStorage.getItem(EMAIL_STORAGE_KEY) || "";
      if (!savedEmail) return;
      try {
        await finishFirebaseEmailSignIn(savedEmail, url);
        if (!disposed) {
          setEmailLinkPending(false);
          setPendingLinkUrl("");
        }
      } catch (error) {
        console.error("Could not complete Firebase email sign-in", error);
      }
    };

    void (async () => {
      await initializeFirebaseAuth();
      if (isEmailSignInLink(window.location.href)) {
        await handleIncomingLink(window.location.href);
      }

      unsubscribeAuth = observeFirebaseUser((firebaseUser) => {
        if (disposed) return;
        if (sessionRestoreTimer) {
          clearTimeout(sessionRestoreTimer);
          sessionRestoreTimer = undefined;
        }
        if (!firebaseUser && localStorage.getItem(GUEST_KEY) !== "1") {
          // Capacitor can emit a transient null while Firebase restores native persistence.
          // Keep the splash up briefly for every non-guest startup instead of flashing login.
          sessionRestoreTimer = setTimeout(() => {
            if (disposed) return;
            localStorage.removeItem(AUTH_SESSION_KEY);
            setUser(null);
            setIsAdmin(false);
            setIsOwner(false);
            setIsBanned(false);
            const guest = localStorage.getItem(GUEST_KEY) === "1";
            setIsGuest(guest);
            setProfile(readProfile(PROFILE_KEY(guest ? "guest" : "offline-player"), guest ? "guest" : "offline-player"));
            setLoading(false);
          }, 2500);
          return;
        }
        setUser(firebaseUser);
        if (firebaseUser) {
          void (async () => {
            let token = await firebaseUser.getIdTokenResult(true);
            if (firebaseUser.email?.toLowerCase() === "luqmaan1007@hotmail.com") {
              try {
                await ensureChesslyOwner();
                token = await firebaseUser.getIdTokenResult(true);
              } catch (ownerSyncError) {
                console.warn("Owner role sync is unavailable; using existing verified claims.", ownerSyncError);
                token = await firebaseUser.getIdTokenResult();
              }
            }
            if (disposed) return;
            const claims = token.claims;
            const ownerClaim: unknown = claims["owner"];
            const roleClaim: unknown = claims["role"];
            const adminClaim: unknown = claims["admin"];
            const moderatorClaim: unknown = claims["moderator"];
            setIsOwner(ownerClaim === true || roleClaim === "owner");
            setIsAdmin(ownerClaim === true || roleClaim === "owner" || adminClaim === true || moderatorClaim === true || roleClaim === "admin");
            setIsBanned(claims["banned"] === true);
          })().catch((error) => {
            console.error("Could not read Chessly admin claims", error);
            if (!disposed) { setIsAdmin(false); setIsOwner(false); setIsBanned(false); }
          });
          localStorage.setItem(AUTH_SESSION_KEY, "1");
          localStorage.removeItem(GUEST_KEY);
          setIsGuest(false);
          let pending: { email?: string; displayName?: string; country?: string; avatarUrl?: string | null } = {};
          try {
            pending = JSON.parse(localStorage.getItem(PENDING_SIGNUP_KEY) || "{}");
          } catch { /* ignore malformed pending signup state */ }

          const key = PROFILE_KEY(firebaseUser.uid);
          const existing = localStorage.getItem(key);
          const next = existing
            ? readProfile(key, firebaseUser.uid)
            : {
                ...DEFAULT_PROFILE,
                id: firebaseUser.uid,
                display_name: pending.email?.toLowerCase() === firebaseUser.email?.toLowerCase()
                  ? pending.displayName || firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "Chess Player"
                  : firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "Chess Player",
                country: pending.email?.toLowerCase() === firebaseUser.email?.toLowerCase() ? pending.country || "SE" : "SE",
                avatar_url: pending.email?.toLowerCase() === firebaseUser.email?.toLowerCase() ? pending.avatarUrl || null : firebaseUser.photoURL || null,
              };
          saveProfile(next, key);
          setProfile(next);
          if (pending.email?.toLowerCase() === firebaseUser.email?.toLowerCase()) {
            localStorage.removeItem(PENDING_SIGNUP_KEY);
          }
        } else {
          const guest = localStorage.getItem(GUEST_KEY) === "1";
          setIsGuest(guest);
          setProfile(readProfile(PROFILE_KEY(guest ? "guest" : "offline-player"), guest ? "guest" : "offline-player"));
        }
        setLoading(false);
      });

      if (Capacitor.isNativePlatform()) {
        appListener = await App.addListener("appUrlOpen", ({ url }) => {
          void handleIncomingLink(url);
        });
        const launch = await App.getLaunchUrl();
        if (launch?.url) await handleIncomingLink(launch.url);
      }
    })().catch((error) => {
      console.error("Chessly authentication could not initialize", error);
      if (!disposed) setLoading(false);
    });

    return () => {
      disposed = true;
      if (sessionRestoreTimer) clearTimeout(sessionRestoreTimer);
      unsubscribeAuth?.();
      void appListener?.remove();
    };
  }, []);

  const signIn: AuthContextValue["signIn"] = async (email) => {
    try {
      localStorage.removeItem(PENDING_SIGNUP_KEY);
      await sendEmailSignInLink(email);
      return { error: null };
    } catch (error) {
      return { error: getErrorMessage(error) };
    }
  };

  const signInWithGoogle: AuthContextValue["signInWithGoogle"] = async () => {
    try {
      localStorage.removeItem(PENDING_SIGNUP_KEY);
      await signInWithGoogleFirebase();
      return { error: null };
    } catch (error) {
      const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
      if (code.includes("SIGN_IN_CANCELED") || code.includes("popup-closed-by-user")) {
        return { error: null };
      }
      return { error: getErrorMessage(error) };
    }
  };

  const signUp: AuthContextValue["signUp"] = async ({ email, displayName, country, avatarUrl }) => {
    const normalizedEmail = email.trim().toLowerCase();
    try {
      localStorage.setItem(PENDING_SIGNUP_KEY, JSON.stringify({
        email: normalizedEmail,
        displayName: displayName.trim(),
        country,
        avatarUrl: avatarUrl || null,
      }));
      await sendEmailSignInLink(normalizedEmail);
      return { error: null, needsConfirmation: true };
    } catch (error) {
      localStorage.removeItem(PENDING_SIGNUP_KEY);
      return { error: getErrorMessage(error), needsConfirmation: false };
    }
  };

  const completeEmailSignIn: AuthContextValue["completeEmailSignIn"] = async (email) => {
    try {
      const result = await finishFirebaseEmailSignIn(email, pendingLinkUrl || window.location.href);
      if ("needsEmail" in result && result.needsEmail) return { error: "Enter the email address that received the sign-in link." };
      setEmailLinkPending(false);
      setPendingLinkUrl("");
      return { error: null };
    } catch (error) {
      return { error: getErrorMessage(error) };
    }
  };

  const continueAsGuest: AuthContextValue["continueAsGuest"] = async () => {
    try {
      localStorage.setItem(GUEST_KEY, "1");
      const guestProfile = readProfile(PROFILE_KEY("guest"), "guest");
      setUser(null);
      setIsAdmin(false);
      setIsOwner(false);
      setIsBanned(false);
      setIsGuest(true);
      setProfile(guestProfile);
      return { error: null };
    } catch (error) {
      return { error: getErrorMessage(error) };
    }
  };

  const signOut = async () => {
    localStorage.removeItem(AUTH_SESSION_KEY);
    try { await logoutFirebase(); } catch (error) { console.warn("Firebase sign-out failed", error); }
    localStorage.removeItem(GUEST_KEY);
    localStorage.removeItem("chessly-onboarding-done:guest");
    setUser(null);
    setIsAdmin(false);
    setIsOwner(false);
    setIsBanned(false);
    setIsGuest(false);
    setProfile(DEFAULT_PROFILE);
  };

  const activeProfileKey = PROFILE_KEY(user?.uid || (isGuest ? "guest" : "offline-player"));

  const updateProfile: AuthContextValue["updateProfile"] = async (updates) => {
    const next = { ...profile, ...updates, id: user?.uid || (isGuest ? "guest" : "offline-player") };
    setProfile(next);
    saveProfile(next, activeProfileKey);
    return { error: null };
  };

  const awardStudyXp: AuthContextValue["awardStudyXp"] = (eventId, amount) => {
    const points = Math.max(0, Math.floor(amount));
    if (!eventId || points <= 0 || profile.study_xp_awards.includes(eventId)) return false;
    const next: UserProfile = {
      ...profile,
      xp: profile.xp + points,
      study_xp_awards: [...profile.study_xp_awards, eventId],
    };
    setProfile(next);
    saveProfile(next, activeProfileKey);
    return true;
  };

  const recordGameResult: AuthContextValue["recordGameResult"] = async ({ eloCategory, eloDelta, result }) => {
    setProfile((current) => {
      const next: UserProfile = {
        ...current,
        [eloCategory]: Math.max(100, current[eloCategory] + eloDelta),
        games_played: current.games_played + 1,
        wins: current.wins + (result === "win" ? 1 : 0),
        losses: current.losses + (result === "loss" ? 1 : 0),
        draws: current.draws + (result === "draw" ? 1 : 0),
      };
      saveProfile(next, activeProfileKey);
      return next;
    });
  };

  const refreshProfile = async () => {
    const id = user?.uid || (isGuest ? "guest" : "offline-player");
    setProfile(readProfile(PROFILE_KEY(id), id));
  };

  return (
    <AuthContext.Provider value={{
      user, isAdmin, isOwner, isBanned, isGuest, profile, loading, emailLinkPending, signUp, signIn, signInWithGoogle, completeEmailSignIn,
      continueAsGuest, signOut, updateProfile, recordGameResult, refreshProfile, awardStudyXp,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

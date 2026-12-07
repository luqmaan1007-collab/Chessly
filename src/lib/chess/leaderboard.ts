import { collection, doc, getDocs, limit, onSnapshot, orderBy, query, setDoc, type Unsubscribe } from "firebase/firestore";
import { db } from "@/integrations/firebase/client";
import type { UserProfile } from "@/hooks/useAuth";
import type { GameModeConfig } from "@/lib/chess/modes";

export type LeaderboardRating = GameModeConfig["eloCategory"];

export interface LeaderboardEntry {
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

export async function publishPlayerProfile(profile: UserProfile): Promise<void> {
  if (!profile.id || profile.id === "guest" || profile.id === "offline-player") return;
  await setDoc(doc(db, "profiles", profile.id), {
    display_name: profile.display_name,
    avatar_url: profile.avatar_url,
    country: profile.country,
    bio: profile.bio || "",
    username_lower: profile.display_name.trim().toLowerCase(),
    gm_badge_enabled: profile.gm_badge_enabled !== false,
    elo_bullet: profile.elo_bullet,
    elo_blitz: profile.elo_blitz,
    elo_rapid: profile.elo_rapid,
    elo_classical: profile.elo_classical,
    elo_fischer: profile.elo_fischer,
    games_played: profile.games_played,
    wins: profile.wins,
    losses: profile.losses,
    draws: profile.draws,
    updated_at: new Date().toISOString(),
  }, { merge: true });
}

export async function fetchLeaderboard(rating: LeaderboardRating): Promise<LeaderboardEntry[]> {
  const snapshot = await getDocs(query(collection(db, "profiles"), orderBy(rating, "desc"), limit(50)));
  return snapshot.docs.map((item) => {
    const data = item.data();
    return {
      id: item.id,
      display_name: typeof data["display_name"] === "string" ? data["display_name"] : "Chess Player",
      avatar_url: typeof data["avatar_url"] === "string" ? data["avatar_url"] : null,
      country: typeof data["country"] === "string" ? data["country"] : "SE",
      elo_bullet: Number(data["elo_bullet"] ?? 100),
      elo_blitz: Number(data["elo_blitz"] ?? 100),
      elo_rapid: Number(data["elo_rapid"] ?? 100),
      elo_classical: Number(data["elo_classical"] ?? 100),
      elo_fischer: Number(data["elo_fischer"] ?? 100),
      games_played: Number(data["games_played"] ?? 0),
      wins: Number(data["wins"] ?? 0),
      losses: Number(data["losses"] ?? 0),
      draws: Number(data["draws"] ?? 0),
    };
  });
}

export function subscribeLeaderboard(
  rating: LeaderboardRating,
  onEntries: (entries: LeaderboardEntry[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, "profiles"), orderBy(rating, "desc"), limit(50)),
    (snapshot) => {
      onEntries(snapshot.docs.map((item) => {
        const data = item.data();
        return {
          id: item.id,
          display_name: typeof data["display_name"] === "string" ? data["display_name"] : "Chess Player",
          avatar_url: typeof data["avatar_url"] === "string" ? data["avatar_url"] : null,
          country: typeof data["country"] === "string" ? data["country"] : "SE",
          elo_bullet: Number(data["elo_bullet"] ?? 100),
          elo_blitz: Number(data["elo_blitz"] ?? 100),
          elo_rapid: Number(data["elo_rapid"] ?? 100),
          elo_classical: Number(data["elo_classical"] ?? 100),
          elo_fischer: Number(data["elo_fischer"] ?? 100),
          games_played: Number(data["games_played"] ?? 0),
          wins: Number(data["wins"] ?? 0),
          losses: Number(data["losses"] ?? 0),
          draws: Number(data["draws"] ?? 0),
        };
      }));
    },
    (error) => onError(error),
  );
}

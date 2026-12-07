import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/integrations/firebase/client";
import { Clock } from "lucide-react";
import type { Color, PieceSymbol } from "chess.js";
import { ChessPiece } from "@/components/chess/ChessPieces";
import { formatClock } from "@/lib/chess/modes";
import { getCountryFlag } from "@/lib/chess/countries";

export interface PlayerDisplayInfo {
  name: string;
  elo: number;
  country: string;
  avatarUrl?: string | null;
  badge?: string;
  eloDelta?: number | null;
  gmBadgeEnabled?: boolean;
  isAdmin?: boolean;
  isOwner?: boolean;
  playerId?: string | undefined;
  isGrandmaster?: boolean;
}

interface PlayerBarProps {
  player: PlayerDisplayInfo;
  timeMs: number;
  isActiveTurn: boolean;
  isTimed: boolean;
  checksGiven?: number;
  showChecks?: boolean;
  materialDiff?: number;
  capturedPieces?: { type: PieceSymbol; color: Color }[];
}

export function PlayerBar({
  player,
  timeMs,
  isActiveTurn,
  isTimed,
  checksGiven = 0,
  showChecks = false,
  materialDiff = 0,
  capturedPieces = [],
}: PlayerBarProps) {
  const initials = player.name
    .split(" ")
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const [publicProfile, setPublicProfile] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    if (!player.playerId) { setPublicProfile(null); return; }
    let active = true;
    void getDoc(doc(db, "profiles", player.playerId)).then(snapshot => {
      if (active) setPublicProfile(snapshot.exists() ? snapshot.data() : null);
    }).catch(() => { if (active) setPublicProfile(null); });
    return () => { active = false; };
  }, [player.playerId]);
  const isLowTime = isTimed && timeMs < 20_000;
  const remoteMaxElo = Math.max(
    Number(publicProfile?.["elo_bullet"] ?? 0),
    Number(publicProfile?.["elo_blitz"] ?? 0),
    Number(publicProfile?.["elo_rapid"] ?? 0),
    Number(publicProfile?.["elo_classical"] ?? 0),
    Number(publicProfile?.["elo_fischer"] ?? 0),
  );
  const isGrandmaster = (player.isGrandmaster ?? (player.elo >= 2500 || remoteMaxElo >= 2500))
    && player.gmBadgeEnabled !== false && publicProfile?.["gm_badge_enabled"] !== false;
  const isOwner = player.isOwner === true || publicProfile?.["is_owner"] === true;
  const isAdmin = player.isAdmin === true || publicProfile?.["is_admin"] === true;

  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-card px-3 py-2 border border-border">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md bg-secondary border border-border flex items-center justify-center font-display font-bold text-sm text-foreground">
          {player.avatarUrl ? (
            <img
              src={player.avatarUrl}
              alt={player.name}
              className="h-full w-full object-cover"
            />
          ) : (
            <span>{initials || "CH"}</span>
          )}
          {isActiveTurn && (
            <span className="absolute bottom-0.5 right-0.5 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-card" />
          )}
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-semibold text-sm text-foreground">
              {player.name}
            </span>
            <span className="text-sm leading-none" title={player.country}>
              {getCountryFlag(player.country)}
            </span>
            <span className="font-mono text-xs font-semibold text-primary">
              ({player.elo})
            </span>
            {isGrandmaster && (
              <span className="inline-flex items-center rounded-md border border-amber-400/50 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-amber-500" title="Grandmaster · 2500+ Elo">GM</span>
            )}
            {isOwner && <span className="inline-flex items-center rounded-md border border-violet-400/50 bg-violet-400/15 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-violet-600" title="Chessly owner">OWNER</span>}
            {!isOwner && isAdmin && <span className="inline-flex items-center rounded-md border border-sky-400/50 bg-sky-400/15 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-sky-600" title="Chessly administrator">ADMIN</span>}
            {player.eloDelta != null && player.eloDelta !== 0 && (
              <span
                className={`font-mono text-xs font-bold ${
                  player.eloDelta > 0 ? "text-primary" : "text-destructive"
                }`}
              >
                {player.eloDelta > 0 ? `+${player.eloDelta}` : player.eloDelta}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {player.badge && <span className="truncate">{player.badge}</span>}
            {materialDiff > 0 && (
              <span className="font-mono font-semibold text-foreground">+{materialDiff}</span>
            )}
            {showChecks && (
              <span className="font-mono text-gold">Checks: {checksGiven}/3</span>
            )}
            {capturedPieces.length > 0 && (
              <span className="ml-1 inline-flex min-w-0 items-center gap-0.5" aria-label={`${capturedPieces.length} captured pieces`}>
                {capturedPieces.map((piece, index) => (
                  <span key={`${piece.type}-${index}`} className="inline-flex h-5 w-4 items-center justify-center" title={`Captured ${piece.color === "w" ? "white" : "black"} ${piece.type}`}>
                    <ChessPiece type={piece.type} color={piece.color} className="h-5 w-4" />
                  </span>
                ))}
              </span>
            )}
          </div>
        </div>
      </div>

      {isTimed && (
        <div
          className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-mono text-base font-bold tabular-nums transition-colors ${
            isActiveTurn
              ? isLowTime
                ? "bg-destructive text-destructive-foreground"
                : "bg-primary text-primary-foreground"
              : "bg-secondary text-muted-foreground"
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          <span>{formatClock(timeMs)}</span>
        </div>
      )}
    </div>
  );
}
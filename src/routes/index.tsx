import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { type PieceSymbol, type Square } from "chess.js";
import { createChess } from "@/lib/chess/game";
import { doc, onSnapshot, updateDoc } from "firebase/firestore";
import { db } from "@/integrations/firebase/client";
import {
  ArrowLeft, Bell, Bot, BookOpen, Crown, Gem, GraduationCap, House, Clock,
  Menu, Puzzle, RotateCcw, Swords, Trophy, UserCircle, Users, X, Search,
  Zap, Timer, Star, Sparkles, ShieldCheck, Volume2, Moon, Sun
} from "lucide-react";
import { toast } from "sonner";
import { ChessBoard } from "@/components/chess/ChessBoard";
import { BotsCatalog } from "@/components/chess/BotsCatalog";
import { CoachesPanel } from "@/components/chess/CoachesPanel";
import { LessonsPath } from "@/components/chess/LessonsPath";
import { AccountModal } from "@/components/chess/AccountModal";
import { PlayerBar } from "@/components/chess/PlayerBar";
import { MultiplayerLobby, type MultiplayerGameRow } from "@/components/chess/MultiplayerLobby";
import { FriendsPanel } from "@/components/chess/FriendsPanel";
import { TournamentPanel } from "@/components/chess/TournamentPanel";
import { ChessFeedPanel } from "@/components/chess/ChessFeedPanel";
import type { ChessBot } from "@/lib/chess/bots";
import { analyzeMoveForCoach, computeBestMove, type EngineProfile } from "@/lib/chess/engine";
import type { ChessCoach } from "@/lib/chess/coaches";
import { GAME_MODES, calculateEloDelta, getInitialFenForMode, type GameModeId, type TimeControlPreset } from "@/lib/chess/modes";
import { publishPlayerProfile, subscribeLeaderboard, type LeaderboardEntry, type LeaderboardRating } from "@/lib/chess/leaderboard";
import { finalizeTournamentMatch } from "@/lib/chess/tournaments";
import { COUNTRIES } from "@/lib/chess/countries";
import { useAuth } from "@/hooks/useAuth";
import { compressProfileImage } from "@/lib/profile-image";
import { SafetyCenter } from "@/components/chess/SafetyCenter";
import { showRewardedHintAd } from "@/lib/ads";
import { PlayerDirectory } from "@/components/chess/PlayerDirectory";
import { HelpPage } from "@/components/chess/HelpPage";
import { StudyLibrary } from "@/components/chess/StudyLibrary";

export const Route = createFileRoute("/")({ component: ChesslyHome });
type Screen = "dashboard" | "profile" | "playhub" | "bots" | "multiplayer" | "friends" | "leaderboard" | "coaches" | "lessons" | "tournaments" | "feed" | "admin" | "search" | "help" | "game";
type MoveRecord = { fenBefore: string; fenAfter: string; san: string; color: "w" | "b"; from: string; to: string; captured?: PieceSymbol | undefined };
type ReviewRecord = MoveRecord & { grade: string; summary: string };
type Opponent = { name: string; elo: number; country: string; depth: number; aggression: number; positionalWeight: number; blunderRate: number };
const AXIOM: Opponent = { name: "Axiom", elo: 1, country: "SE", depth: 3, aggression: 1.6, positionalWeight: 1.6, blunderRate: 0 };
const DEFAULT_TIME_CONTROL = GAME_MODES.find((mode) => mode.id === "blitz")!.presets.find((preset) => preset.id === "5+0")!;
const YOU = { name: "You", elo: 1200, country: "SE", badge: "White" };

function playLocalTone(frequency: number, duration = 0.055) {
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

function ChesslyHome() {
  const { user, isAdmin, isOwner, isBanned, isGuest, profile, loading: authLoading, signInWithGoogle, recordGameResult, continueAsGuest, updateProfile, signOut } = useAuth();
  const [displayName, setDisplayName] = useState(profile.display_name === "Guest Player" ? "" : profile.display_name);
  const [bioDraft, setBioDraft] = useState(profile.bio ?? "");
  const [onboardingAvatar, setOnboardingAvatar] = useState(profile.avatar_url ?? "");
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [country, setCountry] = useState("SE");
  const [onboardingDone, setOnboardingDone] = useState<boolean | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [screen, setScreen] = useState<Screen>("dashboard");
  const [accountOpen, setAccountOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window === "undefined") return "dark";
    return window.localStorage.getItem("chessly-theme") === "light" ? "light" : "dark";
  });
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.dataset["theme"] = theme;
    root.style.colorScheme = theme;
    window.localStorage.setItem("chessly-theme", theme);
  }, [theme]);
  const [fen, setFen] = useState(() => createChess().fen());
  const [lastMove, setLastMove] = useState<{from:string;to:string}|null>(null);
  const [opponent, setOpponent] = useState<Opponent>(AXIOM);
  const [thinking, setThinking] = useState(false);
  const [roomGame, setRoomGame] = useState<MultiplayerGameRow | null>(null);
  const [isSpectator, setIsSpectator] = useState(false);
  const [selectedTimeControl, setSelectedTimeControl] = useState<TimeControlPreset>(DEFAULT_TIME_CONTROL);
  const activeGameMode = (roomGame?.mode ?? selectedTimeControl.mode) as GameModeId;
  const isChess960 = activeGameMode === "fischer960";
  const [clockMs, setClockMs] = useState({ w: DEFAULT_TIME_CONTROL.baseMs, b: DEFAULT_TIME_CONTROL.baseMs });
  const clockMsRef = useMemo(() => ({ current: clockMs }), []);
  const lastGradedMoveRef = useMemo(() => ({ current: { key: "" } }), []);
  const gradeMove = useCallback((record: MoveRecord) => {
    const key = `${record.fenAfter}|${record.san}`;
    if (lastGradedMoveRef.current.key === key) return;
    lastGradedMoveRef.current.key = key;
    // Never show a guessed "Good" badge while the engine is still evaluating.
    // Clear the previous result so only the real engine grade is displayed.
    setMoveGrade(null);
    window.setTimeout(() => {
      try {
        const feedback = analyzeMoveForCoach(record.fenBefore, record.fenAfter, record.san, record.color, 1, isChess960);
        setMoveGrade({ grade: feedback.grade, summary: feedback.summary, square: record.to, color: record.color });
      } catch (error) {
        setMoveGrade(null);
        console.warn("Move grading failed.", error);
      }
    }, 0);
  }, [lastGradedMoveRef, isChess960]);
  clockMsRef.current = clockMs;
  const [gameStarted, setGameStarted] = useState(false);
  const [endReason, setEndReason] = useState<"timeout" | "resignation" | null>(null);
  const [winnerColor, setWinnerColor] = useState<"w" | "b" | null>(null);
  const [lastEloChange, setLastEloChange] = useState<number | null>(null);
  const [moveRecords, setMoveRecords] = useState<MoveRecord[]>([]);
  const [review, setReview] = useState<ReviewRecord[] | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [reviewIndex, setReviewIndex] = useState(-1);
  const [premoveEnabled, setPremoveEnabled] = useState(false);
  const [leaderboardRating, setLeaderboardRating] = useState<LeaderboardRating>("elo_rapid");
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState("");
  const [myColor, setMyColor] = useState<"w"|"b">("w");
  const [moveGrade, setMoveGrade] = useState<{grade:string;summary:string;square:string;color:"w"|"b"}|null>(null);
  const [hintMove, setHintMove] = useState<{from:string;to:string;san:string}|null>(null);
  const [hintsRemaining, setHintsRemaining] = useState(() => {
    if (typeof window === "undefined") return 3;
    const saved = Number(window.localStorage.getItem("chessly-hints-remaining"));
    return Number.isFinite(saved) && saved >= 0 && saved <= 3 ? saved : 3;
  });
  const [adBusy, setAdBusy] = useState(false);
  useEffect(() => {
    window.localStorage.setItem("chessly-hints-remaining", String(hintsRemaining));
  }, [hintsRemaining]);
  const [moveSound, setMoveSound] = useState(true);
  const [gameCount, setGameCount] = useState(0);
  const [mobileNav, setMobileNav] = useState(false);
  const ratedGameRef = useMemo(() => ({ key: "" }), []);

  useEffect(() => { setBioDraft(profile.bio ?? ""); }, [profile.bio]);

  useEffect(() => {
    if (!displayName && profile.display_name && profile.display_name !== "Guest Player") {
      setDisplayName(profile.display_name);
    }
  }, [profile.display_name]);

  useEffect(() => {
    if (!onboardingAvatar && profile.avatar_url) setOnboardingAvatar(profile.avatar_url);
  }, [profile.avatar_url]);

  useLayoutEffect(() => {
    if (authLoading) {
      setOnboardingDone(null);
      return;
    }
    if (!user && !isGuest) {
      setOnboardingDone(false);
      return;
    }
    const key = user ? `chessly-onboarding-done:${user.uid}` : "chessly-onboarding-done:guest";
    setOnboardingDone(window.localStorage.getItem(key) === "1");
  }, [authLoading, user?.uid, isGuest]);

  const chess = useMemo(() => createChess(fen, isChess960), [fen, isChess960]);
  const isGameOver = chess.isGameOver() || endReason !== null;
  const turn = chess.turn();
  const activeRatingCategory = (roomGame
    ? GAME_MODES.find((mode) => mode.id === roomGame.mode)
    : GAME_MODES.find((mode) => mode.id === selectedTimeControl.mode) ?? GAME_MODES.find((mode) => mode.id === "rapid"))?.eloCategory ?? "elo_rapid";

  useEffect(() => {
    if (!user) return;
    void publishPlayerProfile(profile).catch((error) => console.warn("Leaderboard profile sync failed", error));
  }, [user?.uid, profile]);

  useEffect(() => {
    if (!roomGame || roomGame.status !== "active") return;
    const opponentName = myColor === "w" ? roomGame.black_name : roomGame.white_name;
    if (!opponentName) return;
    setOpponent({
      name: opponentName,
      elo: myColor === "w" ? roomGame.black_elo : roomGame.white_elo,
      country: myColor === "w" ? roomGame.black_country : roomGame.white_country,
      depth: 1, aggression: 1, positionalWeight: 1, blunderRate: 0,
    });
  }, [roomGame?.status, roomGame?.black_name, roomGame?.white_name, roomGame?.black_elo, roomGame?.white_elo, roomGame?.black_country, roomGame?.white_country, myColor]);

  useEffect(() => {
    if (screen !== "leaderboard" || !user) return;
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    setLeaderboardLoading(true);
    setLeaderboardError("");
    void publishPlayerProfile(profile).then(() => {
      if (cancelled) return;
      unsubscribe = subscribeLeaderboard(leaderboardRating, (entries) => {
        setLeaderboardEntries(entries);
        setLeaderboardLoading(false);
        setLeaderboardError("");
      }, (error) => {
        setLeaderboardError(error.message || "Leaderboard could not be loaded.");
        setLeaderboardLoading(false);
      });
    }).catch((error) => {
      if (!cancelled) {
        setLeaderboardError(error instanceof Error ? error.message : "Leaderboard could not be loaded.");
        setLeaderboardLoading(false);
      }
    });
    return () => { cancelled = true; unsubscribe?.(); };
  }, [screen, leaderboardRating, user?.uid]);

  useEffect(() => {
    if (!roomGame?.id) return;
    const unsubscribe = onSnapshot(doc(db, "multiplayer_games", roomGame.id), (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.data() as Omit<MultiplayerGameRow, "id">;
      const updated = { ...data, id: snapshot.id } as MultiplayerGameRow;
      setRoomGame(updated);
      if (updated.current_fen) setFen(updated.current_fen);
      if (Array.isArray(updated.moves)) {
        const syncedMoves = updated.moves as MoveRecord[];
        setMoveRecords(syncedMoves);
        const last = syncedMoves[syncedMoves.length - 1];
        if (last) {
          setLastMove({ from: last.from, to: last.to });
          if (last.color !== myColor) gradeMove(last);
        }
      }
      setClockMs({ w: Number(updated.white_time_ms ?? 0), b: Number(updated.black_time_ms ?? 0) });
      setGameStarted(updated.status === "active");
      if (updated.status === "finished") {
        if (updated.result_reason === "timeout" || updated.result_reason === "resignation") {
          setEndReason(updated.result_reason);
        }
        setWinnerColor(updated.winner === "white" ? "w" : updated.winner === "black" ? "b" : null);
      }
    }, (error) => toast.error(`Match sync failed: ${error.message}`));
    return unsubscribe;
  }, [roomGame?.id, myColor, gradeMove]);

  useEffect(() => {
    const isActive = screen === "game" && gameStarted && !isGameOver && (!roomGame || roomGame.status === "active");
    if (!isActive || isSpectator || selectedTimeControl.baseMs === 0) return;
    const timer = window.setInterval(() => {
      setClockMs((current) => {
        if (current[turn] <= 100) {
          window.setTimeout(() => {
            setEndReason((existing) => existing ?? "timeout");
            setWinnerColor(turn === "w" ? "b" : "w");
            toast.error(`${turn === "w" ? "White" : "Black"} lost on time.`);
          }, 0);
          return { ...current, [turn]: 0 };
        }
        return { ...current, [turn]: Math.max(0, current[turn] - 100) };
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [screen, gameStarted, isGameOver, roomGame?.status, turn, selectedTimeControl.baseMs, isSpectator]);

  useEffect(() => {
    if (!isGameOver || screen !== "game" || isSpectator) return;
    if (roomGame && roomGame.status !== "active" && roomGame.status !== "finished") return;
    const gameKey = `${roomGame?.id ?? "local"}:${gameCount}:${fen}`;
    if (ratedGameRef.key === gameKey) return;
    ratedGameRef.key = gameKey;
    if (moveSound) playGameEndSound();

    let cancelled = false;
    setReviewLoading(true);
    void (async () => {
      const analyzed: ReviewRecord[] = [];
      for (const move of moveRecords) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
        if (cancelled) return;
        const feedback = analyzeMoveForCoach(move.fenBefore, move.fenAfter, move.san, move.color, 1, isChess960);
        analyzed.push({ ...move, grade: feedback.grade, summary: feedback.summary });
        setReview([...analyzed]);
      }
      if (cancelled) return;
      setReview(analyzed);
      setReviewLoading(false);

      const actualWinner = winnerColor ?? (chess.isCheckmate() ? (chess.turn() === "w" ? "b" : "w") : null);
      const result = endReason
        ? (actualWinner === myColor ? "win" : "loss")
        : chess.isDraw() || !actualWinner
          ? "draw"
          : actualWinner === myColor ? "win" : "loss";
      const score = result === "win" ? 1 : result === "draw" ? 0.5 : 0;
      const isRealRatedMatch = Boolean(
        roomGame && roomGame.status !== "waiting" && roomGame.white_player_id && roomGame.black_player_id && user && !isGuest
      );
      const modeConfig = roomGame
        ? GAME_MODES.find((mode) => mode.id === roomGame.mode) ?? GAME_MODES[1]!
        : GAME_MODES.find((mode) => mode.id === selectedTimeControl.mode) ?? GAME_MODES.find((mode) => mode.id === "rapid")!;
      const brilliantCount = analyzed.filter((move) => move.color === myColor && move.grade === "Brilliant").length;
      const baseDelta = isRealRatedMatch
        ? calculateEloDelta(profile[modeConfig.eloCategory], opponent.elo, score, 16)
        : 0;
      const eloDelta = isRealRatedMatch
        ? Math.max(-24, Math.min(24, baseDelta + Math.min(3, brilliantCount)))
        : 0;
      setLastEloChange(isRealRatedMatch ? eloDelta : null);
      await recordGameResult({ eloCategory: modeConfig.eloCategory, eloDelta, result });

      if (roomGame && isRealRatedMatch) {
        const winner = actualWinner === "w" ? "white" : actualWinner === "b" ? "black" : "draw";
        try {
          await updateDoc(doc(db, "multiplayer_games", roomGame.id), {
            status: "finished",
            winner,
            result_reason: endReason ?? (chess.isCheckmate() ? "checkmate" : "draw"),
            updated_at: new Date().toISOString(),
          });
          await finalizeTournamentMatch(roomGame.id);
        } catch (error) {
          console.warn("Could not finalize online match or tournament result", error);
        }
      }
    })().catch((error) => {
      console.error("Game review failed", error);
      if (!cancelled) setReviewLoading(false);
    });
    return () => { cancelled = true; };
  }, [isGameOver, screen, fen, roomGame?.id, roomGame?.status, gameCount, chess, myColor, winnerColor, endReason, moveRecords, profile, opponent.elo, recordGameResult, ratedGameRef, moveSound, user?.uid, isGuest, selectedTimeControl.mode, isSpectator]);



  const startNewGame = useCallback((nextOpponent: Opponent = AXIOM) => {
    const initialFen = getInitialFenForMode(selectedTimeControl.mode);
    lastGradedMoveRef.current.key = "";
    setFen(initialFen); setLastMove(null); setThinking(false); setHintMove(null);
    setRoomGame(null); setIsSpectator(false); setMoveGrade(null); setPremoveEnabled(false); setOpponent(nextOpponent);
    setClockMs({ w: selectedTimeControl.baseMs, b: selectedTimeControl.baseMs });
    setGameStarted(true); setEndReason(null); setWinnerColor(null); setLastEloChange(null);
    setMoveRecords([]); setReview(null); setShowReview(false); setReviewIndex(-1);
    setGameCount(v => v + 1);
    setScreen("game");
  }, [selectedTimeControl, lastGradedMoveRef]);

  const makeMove = useCallback((from: Square, to: Square, promotion?: PieceSymbol, isPremove = false) => {
    if (isSpectator || thinking || isGameOver || turn !== myColor || (roomGame && roomGame.status !== "active")) return false;
    const before = fen;
    const game = createChess(fen, isChess960);
    try {
      const mover = game.turn();
      const currentClocks = clockMsRef.current;
      // Online premoves cost 100 ms and require more than 100 ms remaining.
      if (isPremove && currentClocks[mover] <= 100) return false;
      const move = game.move({ from, to, promotion: promotion ?? "q" });
      if (!move) return false;
      const after = game.fen();
      const nextClocks = {
        ...currentClocks,
        [mover]: currentClocks[mover] - (isPremove ? 100 : 0) + selectedTimeControl.incrementMs,
      };
      const record: MoveRecord = { fenBefore: before, fenAfter: after, san: move.san, color: mover, from, to, captured: move.captured as PieceSymbol | undefined };
      const nextRecords = [...moveRecords, record];
      setFen(after); setLastMove({ from, to }); setHintMove(null); setClockMs(nextClocks); setMoveRecords(nextRecords); gradeMove(record);
      if (moveSound) playMoveSound(Boolean(move.captured));
      if (roomGame) {
        void updateDoc(doc(db, "multiplayer_games", roomGame.id), {
          current_fen: after,
          moves: nextRecords,
          white_time_ms: nextClocks.w,
          black_time_ms: nextClocks.b,
          last_move_at: new Date().toISOString(),
          status: game.isGameOver() ? "finished" : "active",
          ...(game.isGameOver() ? {
            winner: game.isDraw() ? "draw" : (game.turn() === "w" ? "black" : "white"),
            result_reason: game.isCheckmate() ? "checkmate" : "draw",
          } : {}),
          updated_at: new Date().toISOString(),
        }).catch((error) => toast.error(`Move could not sync: ${error.message}`));
      }
      return true;
    } catch { return false; }
  }, [fen, thinking, isGameOver, roomGame, turn, myColor, moveSound, selectedTimeControl.incrementMs, moveRecords, gradeMove, isChess960, isSpectator]);

  useEffect(() => {
    if (roomGame || isGameOver || turn !== "b" || screen !== "game") return;
    let cancelled = false;
    setThinking(true);
    const delay = opponent.name === "Axiom" ? 1200 + Math.floor(Math.random() * 800) : 650;
    const timer = window.setTimeout(() => {
      try {
        const game = createChess(fen, isChess960);
        const legalMoves = game.moves({ verbose: true });
        if (legalMoves.length === 0) return;
        let selectedMove = null;
        try {
          selectedMove = computeBestMove(fen, { ...opponent, chess960: isChess960 })?.move ?? null;
        } catch (error) {
          console.warn("Bot search failed; choosing a legal fallback move.", error);
        }
        if (!selectedMove) selectedMove = legalMoves[Math.floor(Math.random() * legalMoves.length)]!;
        const before = fen;
        const move = game.move(selectedMove);
        if (!move || cancelled) return;
        const after = game.fen();
        setFen(after);
        setLastMove({ from: move.from, to: move.to });
        setHintMove(null);
        const record: MoveRecord = { fenBefore: before, fenAfter: after, san: move.san, color: "b", from: move.from, to: move.to, captured: move.captured as PieceSymbol | undefined };
        setMoveRecords((records) => [...records, record]);
        gradeMove(record);
        setClockMs((clocks) => ({ ...clocks, b: clocks.b + selectedTimeControl.incrementMs }));
        if (moveSound) playMoveSound(Boolean(move.captured));
      } catch (error) {
        console.error("Bot failed to make a move.", error);
      } finally {
        if (!cancelled) setThinking(false);
      }
    }, delay);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      setThinking(false);
    };
  }, [fen, turn, isGameOver, opponent, roomGame, screen, moveSound, gradeMove, isChess960, selectedTimeControl.incrementMs]);

  const requestHint = () => {
    if (roomGame?.hints_disabled) {
      toast.info("The tournament host has disabled hints for this match.");
      return;
    }
    if (isGameOver || !gameStarted || (roomGame && turn !== myColor)) {
      toast.info("Hints are available on your turn during an active game.");
      return;
    }
    if (hintsRemaining <= 0) {
      toast.info("No hints left. Watch one rewarded ad to receive 3 hints.");
      return;
    }
    const suggestion = computeBestMove(fen, { depth: 2, aggression: 1, positionalWeight: 1, blunderRate: 0, chess960: isChess960 });
    if (!suggestion) {
      toast.info("There is no legal move to suggest.");
      return;
    }
    setHintMove({ from: suggestion.move.from, to: suggestion.move.to, san: suggestion.move.san });
    toast.success(`Best move: ${suggestion.move.san} (${suggestion.move.from} → ${suggestion.move.to})`);
    setHintsRemaining((count) => Math.max(0, count - 1));
  };

  const watchHintAd = async () => {
    if (adBusy) return;
    setAdBusy(true);
    try {
      const rewarded = await showRewardedHintAd();
      if (!rewarded) { toast.info("The ad did not grant a reward. No hints were added."); return; }
      setHintsRemaining((count) => Math.min(3, count + 3));
      toast.success("Reward received! 3 hints added.");
    } catch (error) {
      toast.error(error instanceof Error ? `Ad failed: ${error.message}` : "Rewarded ad is unavailable right now.");
    } finally { setAdBusy(false); }
  };

  const chooseBot = (bot: ChessBot) => startNewGame({ name: bot.name, elo: bot.elo, country: bot.country, depth: bot.depth, aggression: bot.aggression, positionalWeight: bot.positionalWeight, blunderRate: bot.blunderRate });
  const chooseEngine = (engine: EngineProfile) => startNewGame({ name: engine.name, elo: engine.elo, country: "US", depth: engine.depth, aggression: engine.aggression, positionalWeight: engine.positionalWeight, blunderRate: engine.blunderRate });
  const chooseCoach = (coach: ChessCoach) => startNewGame({ name: coach.name, elo: coach.elo, country: coach.country, depth: 2, aggression: 1, positionalWeight: 1.1, blunderRate: coach.blunderRate });
  const enterRoom = (game: MultiplayerGameRow, color: "w"|"b", spectator = false) => {
    lastGradedMoveRef.current.key = "";
    setRoomGame(game); setIsSpectator(spectator); setMyColor(color); setFen(game.current_fen); setLastMove(null); setHintMove(null); setMoveGrade(null);
    setClockMs({ w: game.white_time_ms, b: game.black_time_ms });
    setGameStarted(game.status === "active"); setEndReason(null); setWinnerColor(null); setLastEloChange(null);
    setMoveRecords(Array.isArray(game.moves) ? game.moves as MoveRecord[] : []);
    const mode = GAME_MODES.find((item) => item.id === game.mode) ?? GAME_MODES[1]!;
    const preset = mode.presets.find((item) => item.id === game.time_control) ?? mode.presets[0]!;
    setSelectedTimeControl(preset);
    setOpponent(color === "w"
      ? { name: game.black_name || "Waiting for opponent", elo: game.black_elo, country: game.black_country || "SE", depth: 1, aggression: 1, positionalWeight: 1, blunderRate: 0 }
      : { name: game.white_name, elo: game.white_elo, country: game.white_country, depth: 1, aggression: 1, positionalWeight: 1, blunderRate: 0 });
    setReview(null); setShowReview(false); setReviewIndex(-1); setGameCount((value) => value + 1); setScreen("game");
    toast.info(spectator ? "Watching tournament match live." : game.status === "active" ? "Match connected." : `Room ${game.room_code} created. Waiting for another player.`);
  };
  const nav = (next: Screen) => { setScreen(next); setMobileNav(false); };
  const modeLabel = (modeId: GameModeId) => GAME_MODES.find((mode) => mode.id === modeId)?.shortName ?? modeId;

  if (authLoading || onboardingDone === null) return <div className="grid min-h-screen place-items-center bg-background px-5 text-foreground"><div className="flex items-center gap-4 rounded-3xl border border-border bg-card/90 px-6 py-5 shadow-xl"><div className="chessly-mark">C<span><Crown className="inline h-4 w-4"/></span></div><div><div className="font-display text-2xl font-black tracking-tight">chessly</div><p className="text-xs text-muted-foreground">Your chess, your pace</p><div className="mt-2 h-1 w-28 overflow-hidden rounded-full bg-secondary"><div className="h-full w-1/2 animate-pulse rounded-full bg-primary"/></div></div></div></div>;
  if (isBanned) return <div className="grid min-h-screen place-items-center bg-background px-5 text-foreground"><section className="max-w-md rounded-3xl border border-destructive/30 bg-card p-7 text-center"><ShieldCheck className="mx-auto h-12 w-12 text-destructive"/><h1 className="mt-4 text-2xl font-black">Account suspended</h1><p className="mt-2 text-sm text-muted-foreground">This Chessly account has been banned. If you believe this is a mistake, contact Chessly support.</p><button onClick={()=>void signOut()} className="mt-5 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground">Sign out</button></section></div>;

  if (!user && !isGuest) return <div className="grid min-h-screen place-items-center bg-background px-4 text-foreground"><div className="w-full max-w-md rounded-3xl border border-border bg-card p-7 text-center shadow-2xl">
    <div className="mb-6 flex items-center justify-center gap-3"><div className="grid h-12 w-12 place-items-center rounded-2xl bg-primary text-primary-foreground"><Crown className="h-7 w-7"/></div><div className="text-left"><h1 className="font-display text-2xl font-black">Chessly</h1><p className="text-xs text-muted-foreground">Play · Learn · Improve</p></div></div>
    <h2 className="text-2xl font-bold">Welcome to Chessly</h2>
    <p className="mt-2 text-sm text-muted-foreground">Sign in with Google to save your profile, ratings, friends, and online matches.</p>
    <button disabled={authBusy} onClick={async()=>{setAuthBusy(true);const result=await signInWithGoogle();setAuthBusy(false);if(result.error)toast.error(result.error);}} className="mt-6 flex w-full items-center justify-center gap-3 rounded-xl bg-primary px-4 py-3 font-bold text-primary-foreground disabled:opacity-50">
      <span className="rounded bg-white px-2 py-0.5 font-black text-[#4285F4]">G</span>{authBusy?"Connecting to Google…":"Continue with Google"}
    </button>
    <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border"/>OR<span className="h-px flex-1 bg-border"/></div>
    <button disabled={authBusy} onClick={async()=>{setAuthBusy(true);const result=await continueAsGuest();setAuthBusy(false);if(result.error)toast.error(result.error);}} className="w-full rounded-xl border border-border px-4 py-3 font-bold hover:bg-secondary">Continue as guest · no saved progress</button>
    <p className="mt-4 text-center text-xs text-muted-foreground">Guest play is temporary. Online multiplayer requires a Google account.</p>
  </div></div>;

  if (!onboardingDone) return <div className="grid min-h-screen place-items-center bg-background px-4 text-foreground"><div className="w-full max-w-lg rounded-3xl border border-border bg-card p-7 shadow-2xl">
    <p className="text-xs font-bold uppercase tracking-[.2em] text-primary">One last step</p><h1 className="mt-2 font-display text-3xl font-black">Set up your chess profile</h1><p className="mt-2 text-sm text-muted-foreground">Choose how other players will see you.</p>
    <div className="mt-6 flex flex-col items-center gap-3">
      <div className="grid h-28 w-28 place-items-center overflow-hidden rounded-full border-2 border-primary/50 bg-secondary text-4xl font-black text-muted-foreground">
        {onboardingAvatar ? <img src={onboardingAvatar} alt="Profile preview" className="h-full w-full object-cover" /> : <span>{(displayName.trim()[0] || "C").toUpperCase()}</span>}
      </div>
      <label className="cursor-pointer rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary">
        {avatarBusy ? "Preparing image…" : "Choose profile picture"}
        <input type="file" accept="image/*" className="hidden" disabled={avatarBusy} onChange={async e => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (!file) return;
          setAvatarBusy(true);
          try { setOnboardingAvatar(await compressProfileImage(file)); }
          catch (error) { toast.error(error instanceof Error ? error.message : "Could not use that image."); }
          finally { setAvatarBusy(false); }
        }} />
      </label>
      {onboardingAvatar && <button type="button" onClick={() => setOnboardingAvatar("")} className="text-xs text-muted-foreground underline">Remove picture</button>}
    </div>
    <label className="mt-6 block text-sm font-semibold">Player name</label>
    <input value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="Choose a player name (optional)" maxLength={24} className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-3"/>
    <button disabled={avatarBusy} onClick={async()=>{
      const name = displayName.trim();
      const result = await updateProfile({display_name:name, avatar_url:onboardingAvatar || null});
      if (result.error) { toast.error(result.error); return; }
      window.localStorage.setItem(user ? `chessly-onboarding-done:${user.uid}` : "chessly-onboarding-done:guest","1");
      setOnboardingDone(true);
    }} className="mt-5 w-full rounded-xl bg-primary px-4 py-3 font-bold text-primary-foreground disabled:opacity-50">Continue to dashboard</button>
    <p className="mt-3 text-xs text-muted-foreground">Guest identity is only kept for this browser session.</p>
  </div></div>;

  const moveHistory = moveRecords.map((move) => move.san);
  const resolvedWinner = winnerColor ?? (chess.isCheckmate() ? (chess.turn() === "w" ? "b" : "w") : null);
  const won = resolvedWinner === myColor;

  return <div className="min-h-screen bg-background pb-24 text-foreground">
    <header className="chessly-header sticky top-0 z-30 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <div className="flex items-center gap-3"><div className="chessly-mark">C<span><Crown className="inline h-4 w-4"/></span></div><div><div className="font-display text-xl font-black tracking-tight">chessly</div><div className="text-[10px] uppercase tracking-[.2em] text-muted-foreground">Your chess, your pace</div></div></div>
        <nav className="chessly-desktop-nav hidden items-center gap-1 md:flex" aria-label="Main navigation">{[{id:"dashboard" as Screen,label:"Home"},{id:"search" as Screen,label:"Search"},{id:"playhub" as Screen,label:"Play"},{id:"lessons" as Screen,label:"Puzzles & Learn"},{id:"multiplayer" as Screen,label:"Online"},{id:"leaderboard" as Screen,label:"Rankings"},{id:"tournaments" as Screen,label:"Tournaments"},{id:"feed" as Screen,label:"Chess Feed"},{id:"help" as Screen,label:"Help"}].map(item=><button key={item.id} type="button" aria-current={screen===item.id?"page":undefined} onClick={()=>nav(item.id)}>{item.label}</button>)}</nav>
        <div className="flex items-center gap-2"><span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-2 text-[10px] font-black text-primary sm:px-2.5 sm:text-xs"><Zap className="h-4 w-4"/>{profile.xp} XP</span><button type="button" onClick={()=>setTheme(value=>value==="dark"?"light":"dark")} aria-label={theme==="dark"?"Switch to light mode":"Switch to dark mode"} title={theme==="dark"?"Light mode":"Dark mode"} className="chessly-theme-toggle rounded-full border border-border p-2"><span className="sr-only">{theme==="dark"?"Light mode":"Dark mode"}</span>{theme==="dark"?<Sun className="h-5 w-5"/>:<Moon className="h-5 w-5"/>}</button><button onClick={()=>setAccountOpen(true)} className="rounded-full border border-border p-2"><Bell className="h-5 w-5"/></button><button onClick={()=>nav("profile")} className="flex items-center gap-2 rounded-full bg-secondary px-3 py-2 text-sm font-bold"><UserCircle className="h-5 w-5"/><span className="hidden sm:inline">{profile.display_name}</span></button></div>
      </div>
    </header>

    <main className="mx-auto max-w-6xl px-4 py-5">
      {screen === "dashboard" && <div className="space-y-7">
        <SafetyCenter user={user} showAdminQueue/>
        <section className="chessly-hero">
          <div className="relative z-10 flex items-center justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.22em] text-[#ffb18e]">THE BOARD IS YOURS</p><h1 className="mt-2 text-3xl font-black sm:text-4xl">Make your next<br/>move count, {profile.display_name}.</h1><p className="mt-3 max-w-sm text-sm text-white/65">A calm space to play sharper, learn deeper and find your rhythm.</p><button onClick={()=>nav("playhub")} className="chessly-cta mt-5">Start a game <span>↗</span></button></div><div className="chessly-hero-art" aria-hidden="true"><Gem className="h-16 w-16"/><i>64</i></div></div>
          <div className="relative z-10 mt-7 flex flex-wrap gap-2"><span className="chessly-chip"><Crown className="mr-1 inline h-4 w-4"/> {profile.games_played} games played</span><span className="chessly-chip"><BookOpen className="mr-1 inline h-4 w-4"/> Practice at your pace</span><span className="chessly-chip"><Zap className="mr-1 inline h-4 w-4"/> {profile.xp} XP</span></div>
        </section>

        {hintsRemaining < 3 && <section className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
          <div className="flex items-center justify-between gap-3">
            <div><h2 className="font-black text-emerald-800 dark:text-emerald-300">Free chess hints</h2><p className="mt-1 text-sm text-muted-foreground">{hintsRemaining} hint{hintsRemaining === 1 ? "" : "s"} remaining · Watch a rewarded ad to get up to 3 hints.</p></div>
            <button onClick={()=>void watchHintAd()} disabled={adBusy} className="shrink-0 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-black text-white disabled:opacity-50">{adBusy ? "Loading…" : "▶ Watch ad"}</button>
          </div>
        </section>}

        <section className="grid gap-3 sm:grid-cols-2">
          <button onClick={()=>nav("lessons")} className="chessly-feature chessly-feature-puzzle"><div><Puzzle className="h-9 w-9"/><h2 className="mt-2 text-2xl font-black">Puzzles</h2><p className="text-sm text-white/70">Sharpen your tactics</p></div><span className="rounded-xl bg-lime-500 px-5 py-3 font-black text-black">Solve →</span></button>
          <button onClick={()=>nav("lessons")} className="chessly-feature chessly-feature-learn"><div><GraduationCap className="h-9 w-9"/><h2 className="mt-2 text-2xl font-black">Daily Practice</h2><p className="text-sm text-white/70">Learn a little every day</p></div><span className="rounded-xl bg-secondary px-4 py-3 font-bold">Open →</span></button>
        </section>

        <section><div className="mb-3 flex items-center justify-between"><h2 className="text-xl font-black">A quick match</h2><span className="text-xs text-muted-foreground">OFFLINE · READY</span></div><button onClick={()=>startNewGame(AXIOM)} className="chessly-match-card"><div className="grid h-20 w-20 shrink-0 place-items-center rounded-xl bg-secondary"><Crown className="h-10 w-10 text-primary"/></div><div className="min-w-0 flex-1"><div className="font-black">AXIOM <span className="rounded border border-white/20 px-1 text-[10px]">SE</span></div><p className="text-sm text-muted-foreground">1 Elo · The Unbeaten. Maximum-strength engine challenge.</p><span className="mt-2 inline-flex rounded-md bg-emerald-900/40 px-2 py-1 text-xs font-bold text-emerald-300">PLAY A LONG GAME</span></div><span className="rounded-xl bg-lime-500 px-4 py-3 font-black text-black">Play</span></button></section>

        <section><div className="mb-3 flex items-center justify-between"><h2 className="text-xl font-black">Ratings</h2><button onClick={()=>nav("profile")} className="text-sm font-bold text-muted-foreground">View All</button></div><div className="grid grid-cols-3 gap-3">{[{icon:Zap,name:"Blitz",value:profile.elo_blitz},{icon:Timer,name:"Rapid",value:profile.elo_rapid},{icon:Star,name:"Daily",value:profile.elo_classical}].map(r=><div key={r.name} className="rounded-xl border border-border bg-card p-4 text-center"><r.icon className="mx-auto h-7 w-7 text-primary"/><div className="mt-2 text-xl font-black">{r.value}</div><div className="text-xs text-muted-foreground">{r.name}</div></div>)}</div></section>

        <section className="chessly-panel rounded-2xl border border-border bg-card p-4"><div className="flex items-center justify-between"><h2 className="text-xl font-black">Your circle</h2><span className="text-xs text-muted-foreground">0 online</span></div><p className="mt-3 text-sm text-muted-foreground">Your chess community will appear here.</p><button onClick={()=>nav("multiplayer")} className="mt-3 w-full rounded-xl border border-border py-3 font-bold">Offline bot games</button></section>
        <div className="grid grid-cols-2 gap-3"><button onClick={()=>nav("leaderboard")} className="rounded-xl border border-border bg-card p-4 text-left font-bold"><Trophy className="mb-2 text-primary"/>Leaderboard</button><button onClick={()=>nav("playhub")} className="rounded-xl bg-gradient-to-r from-lime-600 to-green-500 p-4 text-left font-black text-white">Play chess →</button></div>
        <button onClick={()=>nav("search")} className="flex w-full items-center gap-3 rounded-xl border border-border bg-card p-4 text-left font-bold"><Search className="text-primary"/><span className="flex-1">Search players</span><span className="text-xs text-muted-foreground">Find profiles →</span></button>
        <button onClick={()=>nav("help")} className="flex w-full items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 text-left font-bold"><BookOpen className="text-primary"/><span className="flex-1">Help & how to use Chessly</span><span className="text-xs text-muted-foreground">Open guide →</span></button>
        {isAdmin && <button onClick={()=>nav("admin")} className="flex w-full items-center gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-left font-bold"><ShieldCheck className="text-emerald-600"/><span className="flex-1">Admin & moderation</span><span className="rounded-full bg-emerald-600 px-2 py-1 text-[10px] font-black text-white">{isOwner?"OWNER":"ADMIN"}</span></button>}
      </div>}

      {screen === "admin" && <div className="space-y-5">
        <button onClick={()=>nav("dashboard")} className="inline-flex items-center gap-2 text-sm font-bold text-muted-foreground"><ArrowLeft size={18}/> Dashboard</button>
        {isAdmin && user && !user.isAnonymous ? <>
          <section className="rounded-2xl border border-emerald-500/40 bg-card p-5">
            <div className="flex items-center gap-3"><ShieldCheck className="h-8 w-8 text-emerald-600"/><div><p className="text-xs font-bold uppercase tracking-widest text-emerald-600">Verified Firebase access</p><h1 className="text-2xl font-black">Chessly Admin</h1></div></div>
            <div className="mt-4 rounded-xl bg-secondary/70 p-4"><p className="text-xs text-muted-foreground">Signed in as</p><p className="mt-1 break-all font-bold">{user.email || "Email unavailable"}</p><p className="mt-2 text-xs text-muted-foreground">Role</p><p className="font-black">{isOwner ? "Owner" : "Administrator"}</p></div>
          </section>
          <SafetyCenter user={user} showAdminQueue/>
          <PlayerDirectory user={user} isAdmin={isAdmin} isOwner={isOwner} mode="admin"/>
          <TournamentPanel userId={user.uid} profile={profile} signedIn={true} isAdmin={isAdmin} isOwner={isOwner} adminMode onEnterRoom={enterRoom} onWatchMatch={(game)=>enterRoom(game,"w",true)}/>
        </> : <section className="rounded-2xl border border-destructive/40 bg-card p-5"><h1 className="text-xl font-black">Access denied</h1><p className="mt-2 text-sm text-muted-foreground">This account does not have a verified Chessly administrator claim.</p><button onClick={()=>nav("dashboard")} className="mt-4 rounded-xl bg-primary px-4 py-2 font-bold text-primary-foreground">Return to dashboard</button></section>}
      </div>}

      {screen === "search" && <div className="space-y-5"><button onClick={()=>nav("dashboard")} className="inline-flex items-center gap-2 text-sm font-bold text-muted-foreground"><ArrowLeft size={18}/> Dashboard</button><PlayerDirectory user={user} isAdmin={isAdmin} isOwner={isOwner}/></div>}

      {screen === "profile" && <div className="space-y-6">
        <div className="rounded-2xl border border-border bg-gradient-to-br from-[#3a342c] to-card p-5"><div className="flex items-center gap-4"><div className="grid h-24 w-24 place-items-center overflow-hidden rounded-2xl bg-secondary text-6xl">{profile.avatar_url ? <img src={profile.avatar_url} alt={profile.display_name || "Player"} className="h-full w-full object-cover"/> : <Crown className="h-10 w-10 text-muted-foreground"/>}</div><div><h1 className="text-2xl font-black">{profile.display_name} <span className="rounded-md border border-border px-1.5 py-0.5 text-xs align-middle">{profile.country}</span></h1><div className="mt-2 flex flex-wrap gap-1.5">{Math.max(profile.elo_bullet,profile.elo_blitz,profile.elo_rapid,profile.elo_classical,profile.elo_fischer)>=2500 && profile.gm_badge_enabled && <span className="rounded-md border border-amber-400/50 bg-amber-400/15 px-2 py-1 text-[10px] font-black text-amber-700">GM</span>}{isOwner && <span className="rounded-md border border-violet-400/50 bg-violet-400/15 px-2 py-1 text-[10px] font-black text-violet-700">OWNER</span>}{isAdmin && !isOwner && <span className="rounded-md border border-sky-400/50 bg-sky-400/15 px-2 py-1 text-[10px] font-black text-sky-700">ADMIN</span>}</div><p className="text-sm text-muted-foreground">{isGuest ? "Guest account" : "Chess player"}</p><p className="mt-2 max-w-xl text-sm text-foreground/80">{profile.bio || "Add a short bio so other players can get to know you."}</p><p className="mt-2 text-xs text-muted-foreground">Joined this session</p></div></div><div className="mt-5 grid grid-cols-4 gap-2 text-center"><div><b>{profile.games_played}</b><p className="text-xs text-muted-foreground">Games</p></div><div><b>{profile.wins}</b><p className="text-xs text-muted-foreground">Wins</p></div><div><b>{profile.draws}</b><p className="text-xs text-muted-foreground">Draws</p></div><div><b className="inline-flex items-center gap-1"><Zap className="h-3.5 w-3.5 text-primary"/>{profile.xp}</b><p className="text-xs text-muted-foreground">XP</p></div></div></div>
        <section className="rounded-2xl border border-border bg-card p-4"><h2 className="mb-4 text-lg font-black">Ratings</h2><div className="grid grid-cols-2 gap-3">{[{name:"Bullet",v:profile.elo_bullet,icon:Zap},{name:"Blitz",v:profile.elo_blitz,icon:Timer},{name:"Rapid",v:profile.elo_rapid,icon:Clock},{name:"Daily",v:profile.elo_classical,icon:Star}].map(x=><div key={x.name} className="rounded-xl bg-secondary/70 p-4"><x.icon className="h-6 w-6 text-primary"/><div className="mt-1 text-xl font-black">{x.v}</div><div className="text-sm text-muted-foreground">{x.name}</div></div>)}</div></section>
        <section className="rounded-2xl border border-border bg-card p-4"><h2 className="font-black">Public profile</h2><label className="mt-3 block text-sm font-bold">Bio</label><textarea value={bioDraft} onChange={event=>setBioDraft(event.target.value)} maxLength={240} rows={3} placeholder="Tell other players a little about yourself…" className="mt-2 w-full rounded-xl border border-border bg-background p-3 text-sm"/><p className="mt-1 text-right text-xs text-muted-foreground">{bioDraft.length}/240</p><button onClick={async()=>{const result=await updateProfile({bio:bioDraft.trim()});if(result.error)toast.error(result.error);else toast.success("Bio saved to your public profile.");}} className="mt-2 w-full rounded-xl bg-primary px-4 py-3 font-bold text-primary-foreground">Save bio</button>{Math.max(profile.elo_bullet,profile.elo_blitz,profile.elo_rapid,profile.elo_classical,profile.elo_fischer)>=2500 && <button onClick={async()=>{const result=await updateProfile({gm_badge_enabled:!profile.gm_badge_enabled});if(result.error)toast.error(result.error);}} className="mt-2 flex w-full items-center justify-between rounded-xl border border-border p-3 text-left"><span className="font-semibold">Show Grandmaster badge</span><b>{profile.gm_badge_enabled?"On":"Off"}</b></button>}</section>
        <section className="rounded-2xl border border-border bg-card p-4"><h2 className="font-black">Settings</h2><button onClick={()=>setMoveSound(v=>!v)} className="mt-3 flex w-full items-center justify-between rounded-xl bg-secondary p-3"><span className="flex items-center gap-2"><Volume2/> Move sound effects</span><b>{moveSound?"On":"Off"}</b></button><button onClick={()=>setTheme(v=>v==="dark"?"light":"dark")} className="mt-2 flex w-full items-center justify-between rounded-xl border border-border bg-card p-3 text-left"><span className="flex items-center gap-2">{theme==="dark"?<Sun/>:<Moon/>} Appearance</span><b>{theme==="dark"?"Dark mode":"Light mode"}</b></button><button onClick={()=>setAccountOpen(true)} className="mt-2 w-full rounded-xl border border-border p-3 text-left font-semibold">Account settings</button></section>
      </div>}

      {screen === "playhub" && <div className="space-y-5"><button onClick={()=>nav("dashboard")} className="inline-flex items-center gap-2 text-sm font-bold text-muted-foreground"><ArrowLeft size={18}/> Dashboard</button><div><p className="text-xs font-bold uppercase tracking-widest text-primary">Choose your game</p><h1 className="text-3xl font-black">Play chess</h1><p className="text-sm text-muted-foreground">Play bots offline or challenge real players online.</p></div><div className="rounded-2xl border border-border bg-card p-4"><label className="mb-2 block text-sm font-bold">Time control</label><select value={selectedTimeControl.id} onChange={(e) => { const preset = GAME_MODES.flatMap((mode) => mode.presets).find((item) => item.id === e.target.value); if (preset) setSelectedTimeControl(preset); }} className="w-full rounded-xl border border-border bg-background px-3 py-3">{GAME_MODES.flatMap((mode) => mode.presets).map((preset) => <option key={preset.id} value={preset.id}>{modeLabel(preset.mode)} · {preset.label}</option>)}</select></div><div className="grid gap-4 sm:grid-cols-2"><button onClick={()=>nav("multiplayer")} className="rounded-2xl border border-border bg-card p-6 text-left transition hover:border-primary"><Users className="h-9 w-9 text-primary"/><h2 className="mt-4 text-2xl font-black">Multiplayer</h2><p className="mt-1 text-sm text-muted-foreground">Find a real player or wait for someone to join.</p></button><button onClick={()=>nav("bots")} className="rounded-2xl border border-border bg-card p-6 text-left transition hover:border-primary"><Bot className="h-9 w-9 text-primary"/><h2 className="mt-4 text-2xl font-black">Bots</h2><p className="mt-1 text-sm text-muted-foreground">Choose a bot, from beginner to advanced.</p></button></div><button onClick={()=>startNewGame(AXIOM)} className="w-full rounded-2xl bg-primary py-4 font-black text-primary-foreground">Challenge Axiom · 1 Elo · The Unbeaten</button></div>}

      {screen === "bots" && <div className="space-y-5"><button onClick={()=>nav("playhub")} className="inline-flex items-center gap-2 text-sm font-bold text-muted-foreground"><ArrowLeft size={18}/> Back</button><div><p className="text-xs font-bold uppercase tracking-widest text-primary">Choose an opponent</p><h1 className="text-3xl font-black">Bots & Engines</h1></div><div className="rounded-2xl border border-primary/40 bg-primary/10 p-4"><div className="flex items-center justify-between"><div><div className="flex items-center gap-2 font-black"><Crown className="h-5 w-5 text-primary"/> AXIOM</div><p className="text-sm text-muted-foreground">1 displayed Elo · Chessly’s maximum-strength local engine challenge</p></div><button onClick={()=>startNewGame(AXIOM)} className="rounded-xl bg-primary px-4 py-3 font-black text-primary-foreground">Play</button></div></div><BotsCatalog onPlayBot={chooseBot} onPlayEngine={chooseEngine}/></div>}

      {screen === "multiplayer" && <div className="space-y-5"><button onClick={()=>nav("playhub")} className="inline-flex items-center gap-2 text-sm font-bold text-muted-foreground"><ArrowLeft size={18}/> Back</button>{!user || user.isAnonymous ? <div className="rounded-2xl border border-primary/30 bg-card p-6"><h2 className="text-xl font-black">Sign in to play real players</h2><p className="mt-2 text-sm text-muted-foreground">Online matches, rating changes and the global leaderboard require a registered Chessly account.</p><button onClick={()=>void signOut()} className="mt-4 w-full rounded-xl bg-primary px-4 py-3 font-bold text-primary-foreground">Switch to email sign-in</button></div> : <MultiplayerLobby preferredTimeControl={selectedTimeControl} onEnterRoom={enterRoom}/>}</div>}

      {screen === "friends" && <div className="space-y-5"><button onClick={()=>nav("playhub")} className="inline-flex items-center gap-2 text-sm font-bold text-muted-foreground"><ArrowLeft size={18}/> Back</button><FriendsPanel onEnterRoom={enterRoom}/></div>}

      {screen === "leaderboard" && <div className="space-y-5">
        <button onClick={()=>nav("dashboard")} className="inline-flex items-center gap-2 text-sm font-bold text-muted-foreground"><ArrowLeft size={18}/> Dashboard</button>
        {!user || user.isAnonymous ? <div className="rounded-2xl border border-primary/30 bg-card p-6"><h2 className="text-xl font-black">Sign in to view the leaderboard</h2><p className="mt-2 text-sm text-muted-foreground">Registered player ratings appear here after online matches.</p><button onClick={()=>void signOut()} className="mt-4 w-full rounded-xl bg-primary px-4 py-3 font-bold text-primary-foreground">Switch to email sign-in</button></div> : <>
        <div><p className="text-xs font-bold uppercase tracking-widest text-primary">Chessly rankings</p><h1 className="text-3xl font-black">Leaderboard</h1><p className="text-sm text-muted-foreground">Top registered Chessly players, ranked by their selected rating.</p></div>
        <select value={leaderboardRating} onChange={(e)=>setLeaderboardRating(e.target.value as LeaderboardRating)} className="w-full rounded-xl border border-border bg-card px-4 py-3">
          <option value="elo_bullet">Bullet</option><option value="elo_blitz">Blitz</option><option value="elo_rapid">Rapid</option><option value="elo_classical">Classical</option><option value="elo_fischer">Fischer Random / Variants</option>
        </select>
        {leaderboardLoading && <p className="rounded-xl bg-card p-5 text-center text-sm text-muted-foreground">Loading rankings…</p>}
        {leaderboardError && <p className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">{leaderboardError} Check that Firestore is enabled and firestore.rules are published.</p>}
        {!leaderboardLoading && !leaderboardError && leaderboardEntries.length === 0 && <p className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">No registered players have published a rating yet. Finish a rated online match to appear here.</p>}
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          {leaderboardEntries.map((entry,index)=><div key={entry.id} className="flex items-center gap-3 border-b border-border p-3 last:border-0">
            <span className="w-8 text-center font-mono font-black text-muted-foreground">{index+1}</span>
            <div className="grid h-10 w-10 place-items-center overflow-hidden rounded-full bg-secondary font-bold">{entry.avatar_url ? <img src={entry.avatar_url} alt="" className="h-full w-full object-cover"/> : entry.display_name.slice(0,1).toUpperCase()}</div>
            <div className="min-w-0 flex-1"><div className="truncate font-bold">{entry.display_name}{entry.id===user?.uid ? " (You)" : ""}</div><div className="text-xs text-muted-foreground">{entry.games_played} games · {entry.wins} wins</div></div>
            <div className="font-mono text-lg font-black text-primary">{entry[leaderboardRating]}</div>
          </div>)}
        </div>
        </>}
      </div>}

      {screen === "tournaments" && <div className="space-y-5"><button onClick={()=>nav("dashboard")} className="text-sm font-bold text-muted-foreground">← Dashboard</button><TournamentPanel userId={user?.uid ?? "guest"} profile={profile} signedIn={Boolean(user && !user.isAnonymous)} onEnterRoom={enterRoom} onWatchMatch={(game)=>enterRoom(game,"w",true)}/></div>}
      {screen === "feed" && <div className="space-y-5"><button onClick={()=>nav("dashboard")} className="text-sm font-bold text-muted-foreground">← Dashboard</button><ChessFeedPanel/></div>}
      {screen === "help" && <HelpPage onBack={()=>nav("dashboard")}/>}

      {screen === "coaches" && <div className="space-y-5"><button onClick={()=>nav("dashboard")} className="text-sm font-bold text-muted-foreground">← Dashboard</button><h1 className="text-3xl font-black">Chess Coaches</h1><CoachesPanel onPlayCoach={chooseCoach}/></div>}
      {screen === "lessons" && <div className="space-y-7"><button onClick={()=>nav("dashboard")} className="text-sm font-bold text-muted-foreground">← Dashboard</button><StudyLibrary/><div className="border-t border-border pt-6"><h2 className="mb-4 text-2xl font-black">Interactive board lessons</h2><LessonsPath/></div></div>}

      {screen === "game" && <div className="mx-auto max-w-3xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><button onClick={()=>nav(isSpectator?"tournaments":"playhub")} className="inline-flex items-center gap-2 text-sm font-bold text-muted-foreground"><ArrowLeft size={18}/> {isSpectator?"Back to tournament":"Leave game"}</button><div className="flex gap-2">{!isSpectator && roomGame && <button onClick={()=>setPremoveEnabled((value)=>!value)} className={`rounded-lg border px-3 py-2 text-xs font-bold ${premoveEnabled?"border-primary bg-primary/10 text-primary":"border-border"}`}>Premove {premoveEnabled?"On":"Off"}</button>}{!isSpectator && (roomGame?.hints_disabled ? <span className="rounded-lg border border-border px-3 py-2 text-xs font-bold text-muted-foreground">Hints disabled by host</span> : <button onClick={requestHint} disabled={isGameOver||!gameStarted||(roomGame&&turn!==myColor)||hintsRemaining===0} className="rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-xs font-black text-primary disabled:opacity-40" title="Show the engine recommended best move">Hint · {hintsRemaining}</button>)}<button onClick={()=>setMoveSound(v=>!v)} className="rounded-lg border border-border p-2" title="Toggle move sounds"><Volume2 className={moveSound?"text-primary":""}/></button></div></div>
        {isSpectator && roomGame && <div className="rounded-xl border border-primary/30 bg-primary/10 p-3 text-center text-sm font-semibold">LIVE SPECTATOR MODE · {roomGame.white_name} vs {roomGame.black_name || "Waiting for opponent"}</div>}
        {roomGame?.status === "waiting" && <div className="rounded-xl border border-primary/30 bg-primary/10 p-3 text-center text-sm font-semibold">Room {roomGame.room_code}: waiting for another player to join. Share the room code.</div>}
        <PlayerBar player={{name:isSpectator?(roomGame?.black_name||"Black"):opponent.name,elo:isSpectator?(roomGame?.black_elo??100):opponent.elo,country:isSpectator?(roomGame?.black_country||""):opponent.country,badge:isSpectator?"Black":"Opponent",playerId:roomGame?(isSpectator?roomGame.black_player_id:(myColor==="w"?roomGame.black_player_id:roomGame.white_player_id))||undefined:undefined}} capturedPieces={moveRecords.filter((move)=>move.color!==myColor&&move.captured).map((move)=>({type:move.captured!,color:myColor}))} timeMs={clockMs[myColor==="w"?"b":"w"]} isActiveTurn={!isSpectator&&turn!==myColor} isTimed={!isSpectator&&selectedTimeControl.baseMs > 0}/>
        {hintMove && !showReview && <div className="mx-auto w-full max-w-[620px] rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3"><p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Engine recommended move</p><p className="mt-1 text-lg font-black">{hintMove.san} <span className="text-sm font-semibold text-muted-foreground">({hintMove.from} → {hintMove.to})</span></p><p className="text-xs text-muted-foreground">Highlighted on the board. Play this move to follow the suggestion.</p></div>}
        <div className="mx-auto w-full max-w-[620px]"><ChessBoard fen={showReview ? (reviewIndex < 0 ? (roomGame?.initial_fen ?? getInitialFenForMode(selectedTimeControl.mode)) : (review?.[reviewIndex]?.fenAfter ?? fen)) : fen} moveGradeMarker={showReview && reviewIndex >= 0 && review?.[reviewIndex] ? { square: review[reviewIndex]!.to, grade: review[reviewIndex]!.grade } : !showReview && moveGrade ? { square: moveGrade.square, grade: moveGrade.grade } : null} hintMove={showReview ? null : hintMove} orientation={myColor} chess960={isChess960} interactive={!isSpectator&&!isGameOver&&gameStarted&&!thinking&&(!roomGame||turn===myColor||premoveEnabled)} playerColor={roomGame?myColor:"w"} lastMove={lastMove} premoveEnabled={Boolean(roomGame && premoveEnabled)} onMove={makeMove}/></div>
        <PlayerBar player={{name:isSpectator?(roomGame?.white_name||"White"):profile.display_name,elo:isSpectator?(roomGame?.white_elo??100):profile[activeRatingCategory],country:isSpectator?(roomGame?.white_country||""):profile.country,badge:isSpectator?"White":"You",...(isSpectator?{playerId:roomGame?.white_player_id??undefined}:{avatarUrl:profile.avatar_url??null,eloDelta:lastEloChange,gmBadgeEnabled:profile.gm_badge_enabled,isAdmin,isOwner,playerId:user?.uid,isGrandmaster:Math.max(profile.elo_bullet,profile.elo_blitz,profile.elo_rapid,profile.elo_classical,profile.elo_fischer)>=2500})}} capturedPieces={moveRecords.filter((move)=>move.color===myColor&&move.captured).map((move)=>({type:move.captured!,color:myColor==="w"?"b":"w"}))} timeMs={clockMs[myColor]} isActiveTurn={!isSpectator&&turn===myColor} isTimed={!isSpectator&&selectedTimeControl.baseMs > 0}/>
        <div className="flex gap-2">{!isSpectator && <button disabled={isGameOver||!gameStarted} onClick={()=>{setEndReason("resignation");setWinnerColor(myColor==="w"?"b":"w");toast.info("You resigned. The opponent wins.");}} className="flex-1 rounded-xl border border-destructive/40 px-4 py-2 font-bold text-destructive disabled:opacity-40">Resign</button>}<button onClick={()=>{const next=!showReview;setShowReview(next);if(next)setReviewIndex(Math.max(-1,moveRecords.length-1));}} disabled={!isGameOver} className="flex-1 rounded-xl border border-border px-4 py-2 font-bold disabled:opacity-40">{reviewLoading?"Reviewing…":showReview?"Hide review":"Game review"}</button></div>
        {roomGame && <SafetyCenter user={user} targetUserId={roomGame.white_player_id===user?.uid?roomGame.black_player_id:roomGame.white_player_id} targetName={opponent.name} gameId={roomGame.id}/>}
        {isGameOver && <div className="rounded-2xl border border-primary/40 bg-gradient-to-br from-[#203d2c] to-card p-6 text-center shadow-xl"><div className="flex justify-center">{resolvedWinner ? (won ? <Trophy className="h-12 w-12 text-primary"/> : <Crown className="h-12 w-12 text-muted-foreground"/>) : <Users className="h-12 w-12 text-muted-foreground"/>}</div><h2 className="mt-3 text-3xl font-black">{endReason === "timeout" ? "TIME OUT" : endReason === "resignation" ? "RESIGNED" : chess.isCheckmate() ? "CHECKMATE" : "DRAW"}</h2><p className="mt-2 text-muted-foreground">{isSpectator ? roomGame?.winner === "white" ? `${roomGame.white_name} won this match.` : roomGame?.winner === "black" ? `${roomGame.black_name} won this match.` : "The match ended in a draw." : endReason === "timeout" ? `${winnerColor === myColor ? "Your opponent" : "You"} lost on time. ${winnerColor === myColor ? "You win!" : `${opponent.name} wins.`}` : endReason === "resignation" ? (won ? "Your opponent resigned. You win!" : "You resigned. Your opponent wins.") : resolvedWinner ? (won ? "You won the game!" : `${opponent.name} wins this game.`) : "The game ended in a draw."}</p><p className="mt-2 text-sm font-bold text-primary">{isSpectator ? "Tournament spectator · result shared with everyone" : roomGame ? lastEloChange === null ? "Calculating rating…" : `ELO ${lastEloChange > 0 ? "+" : ""}${lastEloChange}` : "Bot practice · no ELO change"}</p><div className="mt-4 flex gap-2">{isSpectator ? <button onClick={()=>nav("tournaments")} className="flex-1 rounded-xl bg-primary px-4 py-3 font-bold text-primary-foreground">Back to tournament</button> : <><button onClick={()=>startNewGame(opponent)} className="flex-1 rounded-xl bg-primary px-4 py-3 font-bold text-primary-foreground">Play again</button><button onClick={()=>nav("dashboard")} className="flex-1 rounded-xl border border-border px-4 py-3 font-bold">Dashboard</button></>}</div></div>}
        <div className="rounded-2xl border border-border bg-card p-4"><div className="flex items-center justify-between"><b>{isSpectator ? (isGameOver ? roomGame?.winner === "white" ? `${roomGame.white_name} won` : roomGame?.winner === "black" ? `${roomGame.black_name} won` : "Match drawn" : `Watching ${turn === "w" ? "White" : "Black"} to move`) : isGameOver ? (endReason === "timeout" ? `${winnerColor === myColor ? opponent.name : profile.display_name} lost on time` : endReason === "resignation" ? (won ? "Opponent resigned" : "You resigned") : chess.isCheckmate() ? `Checkmate — ${won ? "You win!" : `${opponent.name} wins`}` : "Game drawn") : !gameStarted ? "Waiting for opponent…" : thinking ? `${opponent.name} is thinking…` : turn===myColor ? "Your move" : `${opponent.name}'s move`}</b><span className="text-xs text-muted-foreground">{moveHistory.length} {moveHistory.length === 1 ? "move" : "moves"}</span></div>
          {moveGrade && <div className="mt-3 rounded-xl bg-secondary p-3"><span className={`inline-flex rounded-full border px-3 py-1 text-xs font-black uppercase tracking-wide ${moveGrade.grade==="Excellent"?"border-fuchsia-500/40 bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300":moveGrade.grade==="Great"?"border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300":moveGrade.grade==="Good"?"border-green-500/40 bg-green-500/15 text-green-700 dark:text-green-300":moveGrade.grade==="Inaccuracy"?"border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300":moveGrade.grade==="Mistake"?"border-orange-500/40 bg-orange-500/15 text-orange-800 dark:text-orange-300":"border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300"}`}>{moveGrade.grade}</span><p className="mt-1 text-sm text-muted-foreground">{moveGrade.summary}</p></div>}
          {showReview && <div className="mt-3 rounded-xl border border-border bg-secondary/60 p-3"><div className="mb-2 flex items-center justify-between"><b>Game review</b><span className="text-xs text-muted-foreground">{review?.length ?? 0} / {moveRecords.length} moves</span></div>{reviewLoading && <p className="text-xs text-muted-foreground">Analyzing moves…</p>}<div className="mb-3 flex items-center gap-2"><button type="button" disabled={reviewIndex < 0} onClick={()=>setReviewIndex((index)=>Math.max(-1,index-1))} className="rounded-lg border border-border px-3 py-1.5 text-xs font-bold disabled:opacity-40">Previous</button><span className="flex-1 text-center text-xs text-muted-foreground">{reviewIndex < 0 ? "Starting position" : `After move ${reviewIndex+1}`}</span><button type="button" disabled={reviewIndex >= moveRecords.length-1} onClick={()=>setReviewIndex((index)=>Math.min(moveRecords.length-1,index+1))} className="rounded-lg border border-border px-3 py-1.5 text-xs font-bold disabled:opacity-40">Next</button></div>{review?.map((item,index)=><button type="button" key={index} onClick={()=>setReviewIndex(index)} className={`flex w-full items-start gap-3 border-t border-border py-2 text-left first:border-0 ${reviewIndex===index?"rounded-lg bg-primary/10":""}`}><span className="w-14 shrink-0 font-mono text-xs font-bold">{Math.floor(index/2)+1}{item.color==="w"?".":"…"} {item.san}</span><div className="min-w-0"><span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-black uppercase tracking-wide ${item.grade==="Excellent"?"border-fuchsia-500/40 bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300":item.grade==="Great"?"border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300":item.grade==="Good"?"border-green-500/40 bg-green-500/10 text-green-700 dark:text-green-300":item.grade==="Inaccuracy"?"border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300":item.grade==="Mistake"?"border-orange-500/40 bg-orange-500/15 text-orange-800 dark:text-orange-300":"border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300"}`}>{item.grade}</span><p className="text-xs text-muted-foreground">{item.summary}</p></div></button>)}</div>}
          <div className="mt-3 flex flex-wrap gap-2"><button onClick={()=>startNewGame(opponent)} className="rounded-xl bg-primary px-4 py-2 font-bold text-primary-foreground"><RotateCcw className="mr-1 inline h-4 w-4"/> New game</button><button onClick={()=>startNewGame(opponent)} className="rounded-xl border border-border px-4 py-2 font-bold">Restart game</button></div>
          <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">{moveHistory.length ? moveHistory.map((m,i)=><span key={i}><b className="text-foreground">{Math.floor(i/2)+1}{i%2?".":"…"}</b> {m}</span>) : "Move history will appear here."}</div>
        </div>
      </div>}
    </main>

    <nav className="chessly-bottom-nav fixed bottom-0 left-0 right-0 z-40 px-3 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 backdrop-blur">
      <div className="mx-auto grid max-w-3xl grid-cols-10 gap-1">
        {[{id:"dashboard" as Screen,label:"Home",icon:House},{id:"profile" as Screen,label:"Profile",icon:UserCircle},{id:"search" as Screen,label:"Search",icon:Search},{id:"playhub" as Screen,label:"Play",icon:Swords},{id:"friends" as Screen,label:"Friends",icon:Users},{id:"lessons" as Screen,label:"Learn",icon:GraduationCap},{id:"leaderboard" as Screen,label:"Ranks",icon:Trophy},{id:"tournaments" as Screen,label:"Events",icon:Crown},{id:"feed" as Screen,label:"Feed",icon:BookOpen},{id:"help" as Screen,label:"Help",icon:BookOpen}].map(item=><button key={item.id} onClick={()=>nav(item.id)} className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-bold ${screen===item.id?"text-primary":"text-muted-foreground"}`}><item.icon className="h-5 w-5"/>{item.label}</button>)}
      </div>
    </nav>
    <AccountModal open={accountOpen} onClose={()=>setAccountOpen(false)}/>
  </div>;
}

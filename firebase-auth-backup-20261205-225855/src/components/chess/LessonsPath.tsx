import { useEffect, useState } from "react";
import { Chess, type PieceSymbol, type Square } from "chess.js";
import { CheckCircle2, Flame, Lightbulb, Lock, Sparkles, Star, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { CHESS_LESSONS, type ChessLessonNode } from "@/lib/chess/lessons";
import { ChessBoard } from "./ChessBoard";

const STORAGE_KEY = "chessly_completed_lessons_v1";

export function LessonsPath() {
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [activeLesson, setActiveLesson] = useState<ChessLessonNode | null>(null);
  const [boardFen, setBoardFen] = useState("");
  const [solved, setSolved] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setCompletedIds(JSON.parse(raw) as string[]);
    } catch {
      // ignore storage errors
    }
  }, []);

  const totalXp = CHESS_LESSONS.filter((l) => completedIds.includes(l.id)).reduce(
    (sum, l) => sum + l.xp,
    0
  );

  const openLesson = (lesson: ChessLessonNode) => {
    setActiveLesson(lesson);
    setBoardFen(lesson.fen);
    setSolved(false);
    setShowHint(false);
    setLastMove(null);
  };

  const handleLessonMove = (from: Square, to: Square, promotion?: PieceSymbol): boolean => {
    if (!activeLesson || solved) return false;
    const chess = new Chess(boardFen);
    try {
      const move = chess.move({ from, to, promotion: promotion ?? "q" });
      if (!move) return false;
      const uci = `${from}${to}`;
      const isCorrect =
        activeLesson.acceptedMoves.includes(uci) ||
        activeLesson.acceptedMoves.includes(move.san);

      if (isCorrect) {
        setBoardFen(chess.fen());
        setLastMove({ from, to });
        setSolved(true);
        if (!completedIds.includes(activeLesson.id)) {
          const next = [...completedIds, activeLesson.id];
          setCompletedIds(next);
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
          } catch {
            // ignore
          }
        }
        toast.success(`Brilliant! +${activeLesson.xp} XP`);
        return true;
      } else {
        toast.error("Not quite! Try another move or tap Hint.");
        return false;
      }
    } catch {
      return false;
    }
  };

  if (activeLesson) {
    const hintMove =
      showHint && activeLesson.acceptedMoves[0] && activeLesson.acceptedMoves[0].length >= 4
        ? {
            from: activeLesson.acceptedMoves[0].slice(0, 2),
            to: activeLesson.acceptedMoves[0].slice(2, 4),
          }
        : null;

    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <button
          type="button"
          onClick={() => setActiveLesson(null)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Lessons Path
        </button>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,520px)_1fr] items-start">
          <ChessBoard
            fen={boardFen}
            orientation={activeLesson.orientation}
            interactive={!solved}
            lastMove={lastMove}
            hintMove={hintMove}
            onMove={handleLessonMove}
          />

          <div className="rounded-xl border border-border bg-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-bold text-primary">
                +{activeLesson.xp} XP
              </span>
              <span className="text-xs text-muted-foreground">{activeLesson.unitTitle}</span>
            </div>

            <div>
              <h2 className="font-display text-2xl font-bold text-foreground">
                {activeLesson.title}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{activeLesson.instruction}</p>
            </div>

            {showHint && !solved && (
              <div className="rounded-lg border border-gold/40 bg-gold/10 p-3 text-sm text-foreground">
                <strong className="text-gold">Hint:</strong> {activeLesson.hint}
              </div>
            )}

            {solved ? (
              <div className="space-y-3 rounded-lg border border-primary/40 bg-primary/10 p-4">
                <div className="flex items-center gap-2 font-display text-lg font-bold text-primary">
                  <CheckCircle2 className="h-5 w-5" /> Lesson Complete!
                </div>
                <p className="text-sm text-foreground">{activeLesson.explanation}</p>
                <button
                  type="button"
                  onClick={() => setActiveLesson(null)}
                  className="w-full rounded-lg bg-primary py-2.5 text-sm font-bold text-primary-foreground hover:opacity-95"
                >
                  Continue Path
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowHint(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary px-4 py-2 text-sm font-semibold text-foreground hover:bg-accent"
              >
                <Lightbulb className="h-4 w-4 text-gold" /> Show Hint
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const units = Array.from(new Set(CHESS_LESSONS.map((l) => l.unit)));

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-foreground">Chessly Lessons</h2>
          <p className="text-sm text-muted-foreground">
            Master openings, tactics, and checkmates step by step.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 rounded-lg bg-secondary px-3 py-1.5 text-sm font-bold text-gold">
            <Flame className="h-4 w-4" /> {completedIds.length} Done
          </div>
          <div className="flex items-center gap-1.5 rounded-lg bg-primary/15 px-3 py-1.5 text-sm font-bold text-primary">
            <Sparkles className="h-4 w-4" /> {totalXp} XP
          </div>
        </div>
      </div>

      {units.map((unitNum) => {
        const unitLessons = CHESS_LESSONS.filter((l) => l.unit === unitNum);
        const unitTitle = unitLessons[0]?.unitTitle ?? `Unit ${unitNum}`;
        return (
          <div key={unitNum} className="space-y-4">
            <div className="rounded-xl bg-primary px-4 py-3 text-primary-foreground shadow-md">
              <h3 className="font-display text-lg font-bold">{unitTitle}</h3>
            </div>

            <div className="flex flex-col items-center gap-4 py-2">
              {unitLessons.map((lesson, idx) => {
                const globalIdx = CHESS_LESSONS.findIndex((l) => l.id === lesson.id);
                const isDone = completedIds.includes(lesson.id);
                const isUnlocked =
                  globalIdx === 0 ||
                  isDone ||
                  completedIds.includes(CHESS_LESSONS[globalIdx - 1]?.id ?? "");
                const offsetClass =
                  idx % 3 === 1 ? "translate-x-10" : idx % 3 === 2 ? "-translate-x-10" : "";

                return (
                  <div
                    key={lesson.id}
                    className={`flex flex-col items-center gap-1.5 transition-transform ${offsetClass}`}
                  >
                    <button
                      type="button"
                      onClick={() => openLesson(lesson)}
                      className={`relative flex h-16 w-16 items-center justify-center rounded-full border-4 shadow-lg transition-transform hover:scale-105 ${
                        isDone
                          ? "border-gold bg-gold/20 text-gold"
                          : isUnlocked
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-secondary text-muted-foreground"
                      }`}
                    >
                      {isDone ? (
                        <CheckCircle2 className="h-7 w-7" />
                      ) : isUnlocked ? (
                        <Star className="h-7 w-7 fill-current" />
                      ) : (
                        <Lock className="h-6 w-6" />
                      )}
                    </button>
                    <div className="text-center">
                      <div className="text-sm font-bold text-foreground">{lesson.title}</div>
                      <div className="text-xs text-muted-foreground">{lesson.subtitle}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
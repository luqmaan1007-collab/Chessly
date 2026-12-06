import { GraduationCap, Play, Sparkles } from "lucide-react";
import { CHESS_COACHES, type ChessCoach } from "@/lib/chess/coaches";
import { getCountryFlag } from "@/lib/chess/countries";

interface CoachesPanelProps {
  onPlayCoach: (coach: ChessCoach) => void;
}

export function CoachesPanel({ onPlayCoach }: CoachesPanelProps) {
  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-display text-2xl font-bold text-foreground">Interactive Chess Coaches</h2>
        <p className="text-sm text-muted-foreground">
          Play a live coached game with real-time move grading, blunder alerts, and engine hints.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {CHESS_COACHES.map((coach) => (
          <div
            key={coach.id}
            className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 space-y-4"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15 text-primary border border-primary/30">
                    <GraduationCap className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-bold text-foreground">
                      {coach.name} {getCountryFlag(coach.country)}
                    </h3>
                    <p className="text-xs font-medium text-primary">{coach.title}</p>
                  </div>
                </div>
                <span className="rounded-md bg-secondary px-2 py-0.5 font-mono text-xs font-bold text-foreground">
                  {coach.elo} ELO
                </span>
              </div>

              <p className="text-sm text-muted-foreground">{coach.bio}</p>

              <div className="rounded-lg bg-secondary/70 p-3 text-xs italic text-foreground">
                "{coach.greeting}"
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                  <Sparkles className="h-3 w-3 text-gold" /> Key Tips
                </div>
                {coach.lessons.map((l) => (
                  <div key={l.title} className="text-xs text-muted-foreground">
                    <strong className="text-foreground">{l.title}:</strong> {l.tip}
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onPlayCoach(coach)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-2.5 text-sm font-bold text-primary-foreground hover:opacity-95"
            >
              <Play className="h-4 w-4" /> Play & Train with {coach.name}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
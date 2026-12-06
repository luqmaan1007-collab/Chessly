import { useMemo, useState } from "react";
import { Bot, Cpu, Search, Swords } from "lucide-react";
import { ALL_BOTS, BOT_TIERS, type BotTier, type ChessBot } from "@/lib/chess/bots";
import { CUSTOM_ENGINE_MODELS, type EngineProfile } from "@/lib/chess/engine";
import { getCountryFlag } from "@/lib/chess/countries";

interface BotsCatalogProps {
  onPlayBot: (bot: ChessBot) => void;
  onPlayEngine: (engine: EngineProfile) => void;
}

export function BotsCatalog({ onPlayBot, onPlayEngine }: BotsCatalogProps) {
  const [subTab, setSubTab] = useState<"bots" | "engines">("bots");
  const [selectedTier, setSelectedTier] = useState<BotTier | "All">("All");
  const [query, setQuery] = useState("");

  const filteredBots = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_BOTS.filter((b) => {
      if (selectedTier !== "All" && b.tier !== selectedTier) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.style.toLowerCase().includes(q) ||
        String(b.elo).includes(q)
      );
    });
  }, [selectedTier, query]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 rounded-lg bg-card p-1 border border-border">
          <button
            type="button"
            onClick={() => setSubTab("bots")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-sm font-bold transition-colors ${
              subTab === "bots"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Bot className="h-4 w-4" /> {ALL_BOTS.length} Bots
          </button>
          <button
            type="button"
            onClick={() => setSubTab("engines")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-sm font-bold transition-colors ${
              subTab === "engines"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Cpu className="h-4 w-4" /> Custom Chess Engines ({CUSTOM_ENGINE_MODELS.length})
          </button>
        </div>

        {subTab === "bots" && (
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search bots by name, style, Elo..."
              className="w-full rounded-lg border border-border bg-card pl-9 pr-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
            />
          </div>
        )}
      </div>

      {subTab === "bots" ? (
        <>
          <div className="flex flex-wrap gap-1.5">
            {(["All", ...BOT_TIERS] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setSelectedTier(tier)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  selectedTier === tier
                    ? "bg-primary text-primary-foreground"
                    : "bg-card border border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {tier}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredBots.map((bot) => (
              <div
                key={bot.id}
                className="flex flex-col justify-between rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/60"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary font-display text-sm font-bold text-primary border border-border">
                        {bot.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-display font-bold text-foreground">
                          {bot.name} {getCountryFlag(bot.country)}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {bot.tier} • {bot.style}
                        </div>
                      </div>
                    </div>
                    <span className="rounded-md bg-primary/15 px-2 py-0.5 font-mono text-xs font-bold text-primary">
                      {bot.elo}
                    </span>
                  </div>
                  <p className="mt-2.5 text-xs text-muted-foreground leading-relaxed">{bot.bio}</p>
                </div>

                <button
                  type="button"
                  onClick={() => onPlayBot(bot)}
                  className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary py-2 text-xs font-bold text-primary-foreground hover:opacity-95"
                >
                  <Swords className="h-3.5 w-3.5" /> Play {bot.name}
                </button>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CUSTOM_ENGINE_MODELS.map((eng) => (
            <div
              key={eng.id}
              className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/60"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="rounded-md bg-secondary px-2 py-0.5 font-mono text-[11px] font-semibold text-gold">
                    {eng.version}
                  </span>
                  <span className="rounded-md bg-primary/15 px-2 py-0.5 font-mono text-xs font-bold text-primary">
                    {eng.elo} ELO
                  </span>
                </div>
                <h3 className="font-display text-lg font-bold text-foreground">{eng.name}</h3>
                <p className="text-xs font-medium text-primary">{eng.architecture}</p>
                <p className="text-xs text-muted-foreground leading-relaxed">{eng.description}</p>
              </div>

              <button
                type="button"
                onClick={() => onPlayEngine(eng)}
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary py-2.5 text-xs font-bold text-primary-foreground hover:opacity-95"
              >
                <Cpu className="h-3.5 w-3.5" /> Challenge {eng.name}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
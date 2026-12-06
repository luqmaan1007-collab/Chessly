import { useEffect, useMemo, useState } from "react";
import { Chess, type Color, type PieceSymbol, type Square } from "chess.js";
import { ChessPiece } from "./ChessPieces";
import { KOTH_CENTER_SQUARES } from "@/lib/chess/modes";

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;
const RANKS = ["8", "7", "6", "5", "4", "3", "2", "1"] as const;

interface ChessBoardProps {
  fen: string;
  orientation: Color;
  interactive: boolean;
  playerColor?: Color;
  lastMove?: { from: string; to: string } | null;
  hintMove?: { from: string; to: string } | null;
  highlightKoth?: boolean;
  premoveEnabled?: boolean;
  onMove: (from: Square, to: Square, promotion?: PieceSymbol) => boolean;
}

export function ChessBoard({
  fen,
  orientation,
  interactive,
  playerColor,
  lastMove,
  hintMove,
  highlightKoth = false,
  premoveEnabled = false,
  onMove,
}: ChessBoardProps) {
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [pendingPremove, setPendingPremove] = useState<{ from: Square; to: Square } | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
    color: Color;
  } | null>(null);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  useEffect(() => {
    if (!pendingPremove || !playerColor || chess.turn() !== playerColor) return;
    const isLegal = chess.moves({ square: pendingPremove.from, verbose: true })
      .some((move) => move.to === pendingPremove.to);
    if (isLegal) onMove(pendingPremove.from, pendingPremove.to);
    setPendingPremove(null);
  }, [fen, pendingPremove, playerColor, chess, onMove]);

  const legalTargets = useMemo(() => {
    if (!selectedSquare) return new Map<string, boolean>();
    const moves = chess.moves({ square: selectedSquare, verbose: true });
    const map = new Map<string, boolean>();
    for (const m of moves) {
      map.set(m.to, Boolean(m.captured));
    }
    return map;
  }, [chess, selectedSquare]);

  const checkedKingSquare = useMemo(() => {
    if (!chess.inCheck()) return null;
    const turn = chess.turn();
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      const row = board[r];
      if (!row) continue;
      for (let c = 0; c < 8; c++) {
        const cell = row[c];
        if (cell && cell.type === "k" && cell.color === turn) {
          return cell.square;
        }
      }
    }
    return null;
  }, [chess]);

  const displayRanks = orientation === "w" ? RANKS : [...RANKS].reverse();
  const displayFiles = orientation === "w" ? FILES : [...FILES].reverse();

  const attemptMove = (from: Square, to: Square) => {
    if (playerColor && chess.turn() !== playerColor && premoveEnabled) {
      const piece = chess.get(from);
      const target = chess.get(to);
      if (piece?.color === playerColor && target?.color !== playerColor && from !== to) {
        setPendingPremove({ from, to });
        setSelectedSquare(null);
        return true;
      }
      return false;
    }
    const piece = chess.get(from);
    if (
      piece &&
      piece.type === "p" &&
      ((piece.color === "w" && to[1] === "8") || (piece.color === "b" && to[1] === "1"))
    ) {
      const legal = chess.moves({ square: from, verbose: true }).some((m) => m.to === to);
      if (legal) {
        setPendingPromotion({ from, to, color: piece.color });
        setSelectedSquare(null);
        return true;
      }
    }
    const ok = onMove(from, to);
    if (ok) {
      try { const AudioCtx = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (AudioCtx) { const ctx = new AudioCtx(); const osc = ctx.createOscillator(); const gain = ctx.createGain(); osc.type = "sine"; osc.frequency.setValueAtTime(620, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(390, ctx.currentTime + 0.075); gain.gain.setValueAtTime(0.055, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09); osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.095); osc.onended = () => void ctx.close(); } } catch { /* audio is optional */ }

      setSelectedSquare(null);
    }
    return ok;
  };

  const handleSquareClick = (sq: Square) => {
    if (!interactive) return;
    const piece = chess.get(sq);
    const turn = chess.turn();
    if (playerColor && turn !== playerColor) {
      if (!premoveEnabled) return;
      if (selectedSquare) {
        if (selectedSquare === sq) {
          setSelectedSquare(null);
          return;
        }
        if (piece?.color !== playerColor) {
          setPendingPremove({ from: selectedSquare, to: sq });
          setSelectedSquare(null);
          return;
        }
      }
      setSelectedSquare(piece?.color === playerColor ? sq : null);
      return;
    }

    if (selectedSquare) {
      if (selectedSquare === sq) {
        setSelectedSquare(null);
        return;
      }
      if (legalTargets.has(sq)) {
        attemptMove(selectedSquare, sq);
        return;
      }
    }

    if (piece && piece.color === turn && (!playerColor || piece.color === playerColor)) {
      setSelectedSquare(sq);
    } else {
      setSelectedSquare(null);
    }
  };

  return (
    <div className="relative w-full aspect-square select-none overflow-hidden rounded-lg border-2 border-border shadow-xl">
      <div className="grid h-full w-full grid-cols-8 grid-rows-8">
        {displayRanks.map((rank, rIdx) =>
          displayFiles.map((file, fIdx) => {
            const sq = `${file}${rank}` as Square;
            const fileIndex = FILES.indexOf(file);
            const rankIndex = RANKS.indexOf(rank);
            const isLight = (fileIndex + rankIndex) % 2 === 0;
            const piece = chess.get(sq);
            const isSelected = selectedSquare === sq;
            const isLastMove = lastMove?.from === sq || lastMove?.to === sq;
            const isHint = hintMove?.from === sq || hintMove?.to === sq;
            const isCheckedKing = checkedKingSquare === sq;
            const isLegalTarget = legalTargets.has(sq);
            const isCaptureTarget = legalTargets.get(sq) === true;
            const isKothCenter = highlightKoth && KOTH_CENTER_SQUARES.has(sq);

            return (
              <button
                key={sq}
                type="button"
                onClick={() => handleSquareClick(sq)}
                onDragOver={(e) => {
                  if (interactive) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!interactive) return;
                  const from = e.dataTransfer.getData("text/plain") as Square;
                  if (from && from !== sq) {
                    attemptMove(from, sq);
                  }
                }}
                aria-label={`Square ${sq}${piece ? ` ${piece.color === "w" ? "white" : "black"} ${piece.type}` : ""}`}
                className={`relative flex items-center justify-center p-0.5 transition-colors duration-150 focus:outline-none ${isLastMove ? "animate-piece-square" : ""} ${
                  isLight ? "bg-board-light" : "bg-board-dark"
                }`}
              >
                {pendingPremove && (pendingPremove.from === sq || pendingPremove.to === sq) && (
                  <span className="pointer-events-none absolute inset-0 ring-2 ring-inset ring-board-hint/80 bg-board-hint/15" />
                )}
                {isLastMove && (
                  <span className="pointer-events-none absolute inset-0 bg-board-highlight/45" />
                )}
                {isSelected && (
                  <span className="pointer-events-none absolute inset-0 bg-board-highlight/70" />
                )}
                {isHint && (
                  <span className="pointer-events-none absolute inset-0 ring-4 ring-inset ring-board-hint/90 bg-board-hint/20" />
                )}
                {isCheckedKing && (
                  <span className="pointer-events-none absolute inset-0 bg-destructive/65" />
                )}
                {isKothCenter && (
                  <span className="pointer-events-none absolute inset-1 rounded-sm border-2 border-dashed border-gold/80" />
                )}

                {fIdx === 0 && (
                  <span
                    className={`pointer-events-none absolute left-1 top-0.5 text-[10px] font-bold leading-none ${
                      isLight ? "text-board-dark" : "text-board-light"
                    }`}
                  >
                    {rank}
                  </span>
                )}
                {rIdx === 7 && (
                  <span
                    className={`pointer-events-none absolute bottom-0.5 right-1 text-[10px] font-bold leading-none ${
                      isLight ? "text-board-dark" : "text-board-light"
                    }`}
                  >
                    {file}
                  </span>
                )}

                {piece && (
                  <div
                    draggable={
                      interactive &&
                      (piece.color === chess.turn() || (premoveEnabled && piece.color === playerColor)) &&
                      (!playerColor || piece.color === playerColor)
                    }
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", sq);
                      setSelectedSquare(sq);
                    }}
                    className={`relative z-10 h-[90%] w-[90%] cursor-grab active:cursor-grabbing drop-shadow-sm ${lastMove?.to === sq ? "animate-piece-arrive" : ""}`}
                  >
                    <ChessPiece type={piece.type} color={piece.color} />
                  </div>
                )}

                {isLegalTarget && !isCaptureTarget && (
                  <span className="pointer-events-none relative z-20 h-3.5 w-3.5 rounded-full bg-background/35" />
                )}
                {isLegalTarget && isCaptureTarget && (
                  <span className="pointer-events-none absolute inset-1 z-20 rounded-full border-4 border-background/40" />
                )}
              </button>
            );
          })
        )}
      </div>

      {pendingPromotion && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-background/75 backdrop-blur-xs">
          <div className="rounded-xl border border-border bg-card p-4 shadow-2xl">
            <p className="mb-3 text-center text-sm font-semibold text-foreground">
              Promote pawn to
            </p>
            <div className="flex items-center gap-2">
              {(["q", "r", "b", "n"] as PieceSymbol[]).map((promo) => (
                <button
                  key={promo}
                  type="button"
                  onClick={() => {
                    onMove(pendingPromotion.from, pendingPromotion.to, promo);
                    setPendingPromotion(null);
                  }}
                  className="h-14 w-14 rounded-lg border border-border bg-secondary p-1.5 transition-colors hover:border-primary hover:bg-accent"
                >
                  <ChessPiece type={promo} color={pendingPromotion.color} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
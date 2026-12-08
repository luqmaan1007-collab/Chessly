import { memo, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { type Color, type PieceSymbol, type Square } from "chess.js";
import { createChess } from "@/lib/chess/game";
import { ChessPiece } from "./ChessPieces";
import { ArrowUpRight } from "lucide-react";
import { KOTH_CENTER_SQUARES } from "@/lib/chess/modes";

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;
const RANKS = ["8", "7", "6", "5", "4", "3", "2", "1"] as const;
type AnnotationColor = "orange" | "green" | "red" | "blue";
type ArrowAnnotation = { from: Square; to: Square; color: AnnotationColor };
type SquareAnnotation = { square: Square; color: AnnotationColor };
type AnnotationGesture = {
  pointerId: number;
  pointerType: string;
  from: Square;
  color: AnnotationColor;
  startX: number;
  startY: number;
  active: boolean;
};

const ANNOTATION_COLORS: Record<AnnotationColor, string> = {
  orange: "rgba(255, 170, 0, 0.82)",
  green: "rgba(25, 205, 85, 0.96)",
  red: "rgba(235, 55, 65, 0.78)",
  blue: "rgba(45, 135, 245, 0.78)",
};

interface ChessBoardProps {
  fen: string;
  orientation: Color;
  chess960?: boolean;
  interactive: boolean;
  playerColor?: Color;
  lastMove?: { from: string; to: string } | null;
  hintMove?: { from: string; to: string } | null;
  highlightKoth?: boolean;
  premoveEnabled?: boolean;
  moveGradeMarker?: { square: string; grade: string } | null;
  onMove: (from: Square, to: Square, promotion?: PieceSymbol, isPremove?: boolean) => boolean;
}

function ChessBoardView({
  fen,
  orientation,
  chess960 = false,
  interactive,
  playerColor,
  lastMove,
  hintMove,
  highlightKoth = false,
  premoveEnabled = false,
  moveGradeMarker = null,
  onMove,
}: ChessBoardProps) {
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [pendingPremove, setPendingPremove] = useState<{ from: Square; to: Square } | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
    color: Color;
  } | null>(null);
  const [arrows, setArrows] = useState<ArrowAnnotation[]>([]);
  const [annotationMode, setAnnotationMode] = useState(false);
  const [squareAnnotations, setSquareAnnotations] = useState<SquareAnnotation[]>([]);
  const [dragPreview, setDragPreview] = useState<{ from: Square; x: number; y: number; type: PieceSymbol; color: Color } | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const gestureRef = useRef<AnnotationGesture | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressClickRef = useRef(false);
  const touchDragRef = useRef<Square | null>(null);
  const dragStartPointRef = useRef<{ x: number; y: number } | null>(null);

  const chess = useMemo(() => {
    try {
      return createChess(fen, chess960);
    } catch {
      return createChess(undefined, chess960);
    }
  }, [fen, chess960]);

  const displayRanks = orientation === "w" ? RANKS : [...RANKS].reverse();
  const displayFiles = orientation === "w" ? FILES : [...FILES].reverse();

  useEffect(() => {
    if (!pendingPremove || !playerColor || chess.turn() !== playerColor) return;

    // Validate against the NEW position after the opponent's move. Clear first
    // so a successful premove cannot be submitted again on the next render.
    const queued = pendingPremove;
    const isLegal = chess.moves({ square: queued.from, verbose: true })
      .some((move) => move.to === queued.to);

    setPendingPremove(null);
    setSelectedSquare(null);
    if (isLegal) onMove(queued.from, queued.to, undefined, true);
  }, [fen, pendingPremove, playerColor, chess, onMove]);

  useEffect(() => () => {
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
  }, []);

  const legalTargets = useMemo(() => {
    if (!selectedSquare) return new Map<string, boolean>();
    const moves = chess.moves({ square: selectedSquare, verbose: true });
    const map = new Map<string, boolean>();
    for (const m of moves) map.set(m.to, Boolean(m.captured));
    return map;
  }, [chess, selectedSquare]);

  const checkedKingSquare = useMemo(() => {
    if (!chess.isCheck()) return null;
    const turn = chess.turn();
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      const row = board[r];
      if (!row) continue;
      for (let c = 0; c < 8; c++) {
        const cell = row[c];
        if (cell && cell.type === "k" && cell.color === turn) return cell.square;
      }
    }
    return null;
  }, [chess]);

  const clearAnnotations = () => {
    setArrows([]);
    setSquareAnnotations([]);
  };

  const squareAtPoint = (clientX: number, clientY: number): Square | null => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const col = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const row = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    return `${displayFiles[col]}${displayRanks[row]}` as Square;
  };

  // All board arrows use the same vivid green annotation style.
  const annotationColorFromEvent = (_event: ReactPointerEvent<HTMLDivElement>): AnnotationColor => "green";

  const finishAnnotation = (to: Square | null) => {
    const gesture = gestureRef.current;
    if (!gesture?.active) return;
    // Ignore the synthetic click after a primary-pointer arrow gesture.
    if (gesture.pointerType !== "right-mouse") {
      suppressClickRef.current = true;
      window.setTimeout(() => { suppressClickRef.current = false; }, 0);
    }
    if (to) {
      if (to === gesture.from) {
        setSquareAnnotations((current) => {
          const exists = current.some((item) => item.square === to && item.color === gesture.color);
          return exists
            ? current.filter((item) => !(item.square === to && item.color === gesture.color))
            : [...current, { square: to, color: gesture.color }];
        });
      } else {
        setArrows((current) => {
          const exists = current.some((item) => item.from === gesture.from && item.to === to && item.color === gesture.color);
          return exists
            ? current.filter((item) => !(item.from === gesture.from && item.to === to && item.color === gesture.color))
            : [...current, { from: gesture.from, to, color: gesture.color }];
        });
      }
    }
    gestureRef.current = null;
  };

  const handleBoardPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const isPrimaryPress = event.button === 0;
    const isRightClick = event.button === 2;

    if (isPrimaryPress) {
      const from = squareAtPoint(event.clientX, event.clientY);
      if (annotationMode) {
        if (!from) return;
        gestureRef.current = { pointerId: event.pointerId, pointerType: event.pointerType, from, color: "green", startX: event.clientX, startY: event.clientY, active: true };
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* capture may be unavailable */ }
        event.preventDefault();
        return;
      }

      clearAnnotations();
      if (!interactive || !from) return;
      const piece = chess.get(from);
      const canPickUp = Boolean(piece && ((piece.color === chess.turn() && (!playerColor || piece.color === playerColor)) || (premoveEnabled && piece.color === playerColor)));
      if (canPickUp && piece) {
        touchDragRef.current = from;
        dragStartPointRef.current = { x: event.clientX, y: event.clientY };
        setSelectedSquare(from);
        const rect = boardRef.current?.getBoundingClientRect();
        setDragPreview({ from, x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0), type: piece.type, color: piece.color });
        // Do not cancel the native click on pointer-down: taps must still select a square.
        // Pointer capture is applied only after the pointer has actually started dragging.
      }
      return;
    }

    if (!isRightClick) return;
    const from = squareAtPoint(event.clientX, event.clientY);
    if (!from) return;
    event.preventDefault();
    gestureRef.current = { pointerId: event.pointerId, pointerType: "right-mouse", from, color: "green", startX: event.clientX, startY: event.clientY, active: true };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* capture may be unavailable */ }
  };

  const handleBoardPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (touchDragRef.current) {
      const start = dragStartPointRef.current;
      if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) {
        setSelectedSquare(touchDragRef.current);
        try { if (!event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.setPointerCapture(event.pointerId); } catch { /* capture may be unavailable */ }
        const rect = boardRef.current?.getBoundingClientRect();
        if (rect) setDragPreview(current => current ? { ...current, x: event.clientX - rect.left, y: event.clientY - rect.top } : current);
        event.preventDefault();
      }
      return;
    }

    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (gesture.pointerType === "touch" && !gesture.active) {
      const distance = Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY);
      if (distance > 12) {
        if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
        gestureRef.current = null;
      }
      return;
    }
    if (gesture.active) event.preventDefault();
  };

  const handleBoardPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (touchDragRef.current) {
      const from = touchDragRef.current;
      const start = dragStartPointRef.current;
      const didDrag = Boolean(start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6);
      const to = squareAtPoint(event.clientX, event.clientY);
      touchDragRef.current = null;
      dragStartPointRef.current = null;
      setDragPreview(null);
      suppressClickRef.current = didDrag;
      if (didDrag) window.setTimeout(() => { suppressClickRef.current = false; }, 0);
      if (didDrag) {
        if (to && to !== from) attemptMove(from, to);
        else setSelectedSquare(from);
      }
      return;
    }

    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = null;
    finishAnnotation(gesture.active ? squareAtPoint(event.clientX, event.clientY) : null);
  };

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
    if (piece && piece.type === "p" &&
      ((piece.color === "w" && to[1] === "8") || (piece.color === "b" && to[1] === "1"))) {
      const legal = chess.moves({ square: from, verbose: true }).some((m) => m.to === to);
      if (legal) {
        setPendingPromotion({ from, to, color: piece.color });
        setSelectedSquare(null);
        return true;
      }
    }
    const ok = onMove(from, to);
    if (ok) setSelectedSquare(null);
    return ok;
  };

  const handleSquareClick = (sq: Square) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    clearAnnotations();
    if (!interactive) return;
    const piece = chess.get(sq);
    const turn = chess.turn();
    if (pendingPremove && sq === pendingPremove.from) {
      setPendingPremove(null);
      setSelectedSquare(null);
      return;
    }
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

  const squareCenter = (sq: Square) => {
    const col = displayFiles.indexOf(sq[0] as (typeof FILES)[number]);
    const row = displayRanks.indexOf(sq[1] as (typeof RANKS)[number]);
    return { x: (col + 0.5) * 125, y: (row + 0.5) * 125 };
  };

  return (
    <div
      ref={boardRef}
      className="relative w-full aspect-square select-none overflow-hidden rounded-lg border-2 border-border shadow-xl touch-none"
      onPointerDown={handleBoardPointerDown}
      onPointerMove={handleBoardPointerMove}
      onPointerUp={handleBoardPointerUp}
      onPointerCancel={() => {
        if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
        gestureRef.current = null;
        touchDragRef.current = null;
        dragStartPointRef.current = null;
        setDragPreview(null);
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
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
            const isPremoveFrom = pendingPremove?.from === sq;
            const isPremoveTo = pendingPremove?.to === sq;
            const isPremoveSquare = isPremoveFrom || isPremoveTo;
            const premovePiece = pendingPremove ? chess.get(pendingPremove.from) : undefined;
            const annotations = squareAnnotations.filter((item) => item.square === sq);

            return (
              <button
                key={sq}
                type="button"
                onClick={() => handleSquareClick(sq)}
                onDragOver={(e) => { if (interactive) e.preventDefault(); }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!interactive) return;
                  const from = e.dataTransfer.getData("text/plain") as Square;
                  if (from && from !== sq) attemptMove(from, sq);
                }}
                aria-label={`Square ${sq}${piece ? ` ${piece.color === "w" ? "white" : "black"} ${piece.type}` : ""}`}
                className={`relative flex items-center justify-center p-0.5 focus:outline-none ${isLight ? "bg-board-light" : "bg-board-dark"}`}
              >
                {annotations.map((item) => (
                  <span key={item.color} className="pointer-events-none absolute inset-0 z-[5]" style={{ backgroundColor: ANNOTATION_COLORS[item.color] }} />
                ))}
                {isLastMove && !isPremoveSquare && <span className="pointer-events-none absolute inset-0 bg-board-highlight/45" />}
                {isPremoveFrom && <span className="pointer-events-none absolute inset-0 z-[6] border-[3px] border-dashed border-red-500 bg-red-500/30" />}
                {isPremoveTo && <span className="pointer-events-none absolute inset-0 z-[6] border-[3px] border-dashed border-red-500 bg-red-500/30" />}
                {isSelected && <span className="pointer-events-none absolute inset-0 bg-board-highlight/70" />}
                {isHint && <span className="pointer-events-none absolute inset-0 ring-4 ring-inset ring-board-hint/90 bg-board-hint/20" />}
                {isCheckedKing && <span className="pointer-events-none absolute inset-0 bg-destructive/65" />}
                {isKothCenter && <span className="pointer-events-none absolute inset-1 rounded-sm border-2 border-dashed border-gold/80" />}
                {fIdx === 0 && (
                  <span className={`pointer-events-none absolute left-1 top-0.5 text-[10px] font-bold leading-none ${isLight ? "text-board-dark" : "text-board-light"}`}>{rank}</span>
                )}
                {rIdx === 7 && (
                  <span className={`pointer-events-none absolute bottom-0.5 right-1 text-[10px] font-bold leading-none ${isLight ? "text-board-dark" : "text-board-light"}`}>{file}</span>
                )}
                {moveGradeMarker?.square === sq && (
                  <span
                    className={`pointer-events-none absolute right-0.5 top-0.5 z-40 grid h-6 min-w-6 place-items-center rounded-full border border-white/80 px-1 text-[10px] font-black leading-none text-white shadow-lg ${moveGradeMarker.grade === "Excellent" ? "bg-fuchsia-600" : moveGradeMarker.grade === "Great" ? "bg-emerald-600" : moveGradeMarker.grade === "Good" ? "bg-green-700" : moveGradeMarker.grade === "Inaccuracy" ? "bg-amber-500" : moveGradeMarker.grade === "Mistake" ? "bg-orange-600" : "bg-red-600"}`}
                    title={moveGradeMarker.grade}
                    aria-label={moveGradeMarker.grade}
                  >
                    {moveGradeMarker.grade === "Excellent" ? "★" : moveGradeMarker.grade === "Great" ? "!" : moveGradeMarker.grade === "Good" ? "✓" : moveGradeMarker.grade === "Inaccuracy" ? "?!" : moveGradeMarker.grade === "Mistake" ? "?" : "??"}
                  </span>
                )}
                {piece && (
                  <div
                    draggable={false}
                    style={lastMove?.to === sq ? ({
                      "--piece-from-x": `${(displayFiles.indexOf(lastMove.from[0] as (typeof FILES)[number]) - fIdx) * 111.111}%`,
                      "--piece-from-y": `${(displayRanks.indexOf(lastMove.from[1] as (typeof RANKS)[number]) - rIdx) * 111.111}%`,
                    } as unknown as CSSProperties) : undefined}
                    className={`relative z-10 h-[90%] w-[90%] cursor-grab active:cursor-grabbing drop-shadow-sm ${lastMove?.to === sq ? "animate-piece-arrive" : ""} ${isPremoveFrom ? "opacity-45" : ""} ${dragPreview?.from === sq ? "opacity-30" : ""}`}
                  >
                    <ChessPiece type={piece.type} color={piece.color} />
                  </div>
                )}
                {isPremoveTo && premovePiece && (
                  <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center opacity-55">
                    <div className="h-[90%] w-[90%] scale-95"><ChessPiece type={premovePiece.type} color={premovePiece.color} /></div>
                  </div>
                )}
                {isLegalTarget && !isCaptureTarget && <span className="pointer-events-none relative z-20 h-3.5 w-3.5 rounded-full bg-background/35" />}
                {isLegalTarget && isCaptureTarget && <span className="pointer-events-none absolute inset-1 z-20 rounded-full border-4 border-background/40" />}
              </button>
            );
          })
        )}
      </div>

      {dragPreview && <div className="pointer-events-none absolute z-50 h-[12.5%] w-[12.5%] -translate-x-1/2 -translate-y-1/2 drop-shadow-2xl" style={{ left: dragPreview.x, top: dragPreview.y }}><ChessPiece type={dragPreview.type} color={dragPreview.color}/></div>}

      <div className="absolute right-2 top-2 z-40">
        <button type="button" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); setAnnotationMode((current) => !current); setSelectedSquare(null); }}
          className={"inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] font-black shadow-lg backdrop-blur " + (annotationMode ? "border-emerald-400 bg-emerald-600 text-white" : "border-white/30 bg-black/70 text-white")}
          aria-pressed={annotationMode} title={annotationMode ? "Turn arrow drawing off" : "Draw arrows"}>
          <ArrowUpRight className="h-4 w-4" /> {annotationMode ? "Draw arrows: ON" : "Draw arrows"}
        </button>
      </div>
      <svg className="pointer-events-none absolute inset-0 z-30 h-full w-full" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
        {arrows.map((arrow, index) => {
          const start = squareCenter(arrow.from);
          const end = squareCenter(arrow.to);
          const dx = end.x - start.x;
          const dy = end.y - start.y;
          const length = Math.hypot(dx, dy) || 1;
          const ux = dx / length;
          const uy = dy / length;
          const px = -uy;
          const py = ux;
          // Filled polygon: thick shaft plus a large, unmistakable arrowhead.
          const shaftHalf = 23;
          const headHalf = 76;
          const headLength = Math.min(112, length * 0.42);
          const neckX = end.x - ux * headLength;
          const neckY = end.y - uy * headLength;
          const baseX = start.x + ux * 10;
          const baseY = start.y + uy * 10;
          const points = [
            [baseX + px * shaftHalf, baseY + py * shaftHalf],
            [neckX + px * shaftHalf, neckY + py * shaftHalf],
            [neckX + px * headHalf, neckY + py * headHalf],
            [end.x, end.y],
            [neckX - px * headHalf, neckY - py * headHalf],
            [neckX - px * shaftHalf, neckY - py * shaftHalf],
            [baseX - px * shaftHalf, baseY - py * shaftHalf],
          ];
          const path = `M ${points.map(([x, y]) => `${x},${y}`).join(" L ")} Z`;
          return (
            <path
              key={`${arrow.from}-${arrow.to}-${arrow.color}-${index}`}
              d={path}
              fill={ANNOTATION_COLORS.green}
              stroke="rgba(0, 115, 38, 0.95)"
              strokeWidth="5"
              strokeLinejoin="round"
            />
          );
        })}
      </svg>

      {pendingPremove && (
        <div className="absolute bottom-2 left-1/2 z-40 -translate-x-1/2">
          <button type="button" onClick={(event) => { event.stopPropagation(); setPendingPremove(null); setSelectedSquare(null); }} className="rounded-full border border-red-400/70 bg-black/85 px-4 py-2 text-xs font-bold text-white shadow-lg">Cancel premove</button>
        </div>
      )}

      {pendingPromotion && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-background/75 backdrop-blur-xs">
          <div className="rounded-xl border border-border bg-card p-4 shadow-2xl">
            <p className="mb-3 text-center text-sm font-semibold text-foreground">Promote pawn to</p>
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

export const ChessBoard = memo(ChessBoardView);

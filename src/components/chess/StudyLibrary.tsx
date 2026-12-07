import { useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { BookOpen, CheckCircle2, GraduationCap, Lightbulb, Puzzle, RotateCcw, Trophy, ChevronRight, RefreshCw, Zap } from "lucide-react";
import lessonData from "@/data/chessly-lessons.json";
import puzzleData from "@/data/chessly-puzzles.json";

type Lesson = { id:string; group:string; title:string; body:string; task:string; example:string };
type Puzzle = { id:string; fen:string; moves:string; rating:number; themes:string[] };
const LESSONS = lessonData as Lesson[];
const PUZZLES = puzzleData as Puzzle[];
const LESSON_KEY = "chessly_study_lessons_v3";
const PUZZLE_KEY = "chessly_study_puzzles_v2";
const GLYPHS: Record<string,string> = {
  wk:"♔",wq:"♕",wr:"♖",wb:"♗",wn:"♘",wp:"♙",
  bk:"♚",bq:"♛",br:"♜",bb:"♝",bn:"♞",bp:"♟",
};
const THEME_NAMES: Record<string,string> = {
  fork:"Fork",pin:"Pin",skewer:"Skewer",mate:"Checkmate",mateIn1:"Mate in 1",mateIn2:"Mate in 2",
  discoveredAttack:"Discovered attack",discoveredCheck:"Discovered check",doubleCheck:"Double check",
  hangingPiece:"Hanging piece",trappedPiece:"Trapped piece",sacrifice:"Sacrifice",deflection:"Deflection",
  attraction:"Attraction",clearance:"Clearance",interference:"Interference",intermezzo:"Intermediate move",
  endgame:"Endgame",rookEndgame:"Rook endgame",pawnEndgame:"Pawn endgame",opening:"Opening",middlegame:"Middlegame",
  kingsideAttack:"Kingside attack",queensideAttack:"Queenside attack",promotion:"Promotion",quietMove:"Quiet move",
  defensiveMove:"Defensive move",backRankMate:"Back-rank mate",smotheredMate:"Smothered mate",advantage:"Win an advantage",
  crushing:"Crushing",equality:"Equalize",exposedKing:"Exposed king",capturingDefender:"Capture the defender",
};
function playUci(chess:Chess, uci:string) {
  if (!uci || uci.length < 4) return null;
  try { return chess.move({ from:uci.slice(0,2), to:uci.slice(2,4), promotion:uci[4] || "q" }); }
  catch { return null; }
}
function makePuzzle(puzzle:Puzzle) {
  const chess = new Chess(puzzle.fen);
  const [setup,...solution] = puzzle.moves.trim().split(/\s+/);
  if (!setup || !playUci(chess,setup) || solution.length===0) return null;
  return { chess, solution, orientation:chess.turn() as "w"|"b" };
}
function pieceGlyph(piece:{type:string;color:string}|null) {
  return piece ? GLYPHS[piece.color+piece.type] || "" : "";
}
function labelThemes(themes:string[]) {
  return themes.filter(t=>THEME_NAMES[t]).slice(0,3).map(t=>THEME_NAMES[t]).join(" · ") || "Tactics";
}

export function StudyLibrary() {
  const { profile, awardStudyXp } = useAuth();
  const [tab,setTab] = useState<"lessons"|"puzzles">("lessons");
  const [completedLessons,setCompletedLessons] = useState<string[]>([]);
  const [solvedPuzzles,setSolvedPuzzles] = useState<string[]>([]);
  const [activeLessonId,setActiveLessonId] = useState<string|null>(null);
  const [puzzleIndex,setPuzzleIndex] = useState(0);
  const [game,setGame] = useState<Chess|null>(null);
  const [solution,setSolution] = useState<string[]>([]);
  const [orientation,setOrientation] = useState<"w"|"b">("w");
  const [step,setStep] = useState(0);
  const [selected,setSelected] = useState<string|null>(null);
  const [feedback,setFeedback] = useState<"idle"|"wrong"|"correct"|"solved">("idle");

  useEffect(()=>{
    try {
      setCompletedLessons(JSON.parse(localStorage.getItem(LESSON_KEY)||"[]") as string[]);
      setSolvedPuzzles(JSON.parse(localStorage.getItem(PUZZLE_KEY)||"[]") as string[]);
    } catch { /* Local study progress is optional. */ }
  },[]);

  const activeLesson = useMemo(()=>LESSONS.find(x=>x.id===activeLessonId)||null,[activeLessonId]);
  const groups = useMemo(()=>Array.from(new Set(LESSONS.map(x=>x.group))),[]);
  const activePuzzle = PUZZLES[puzzleIndex]!;

  const loadPuzzle = (index:number) => {
    const nextIndex=(index+PUZZLES.length)%PUZZLES.length;
    const p=PUZZLES[nextIndex]!;
    const prepared=makePuzzle(p);
    setPuzzleIndex(nextIndex);
    setSelected(null);
    setStep(0);
    setFeedback("idle");
    if(!prepared){setGame(null);setSolution([]);return;}
    setGame(prepared.chess);
    setSolution(prepared.solution);
    setOrientation(prepared.orientation);
  };


  const markSolved = () => {
    const id=activePuzzle.id;
    if (!solvedPuzzles.includes(id) && awardStudyXp(`puzzle:${id}`, 10)) toast.success("+10 XP · Puzzle solved");
    setSolvedPuzzles(old=>{
      const next=[...new Set([...old,id])];
      try{localStorage.setItem(PUZZLE_KEY,JSON.stringify(next));}catch{/* ignore */}
      return next;
    });
    setFeedback("solved");
  };

  const attemptMove = (from:string,to:string) => {
    if(!game||feedback==="solved"||feedback==="correct") return;
    const expected=solution[step];
    const uci=from+to;
    const expectedFrom=expected?.slice(0,2);
    const expectedTo=expected?.slice(2,4);
    const expectedPromotion=expected?.[4]||"";
    if(from!==expectedFrom||to!==expectedTo) { setFeedback("wrong");setSelected(null);return; }
    const next=new Chess(game.fen());
    const move=next.move({from,to,promotion:expectedPromotion||"q"});
    if(!move){setFeedback("wrong");return;}
    let nextStep=step+1;
    if(nextStep<solution.length){
      const reply=playUci(next,solution[nextStep]!);
      if(!reply){setFeedback("wrong");return;}
      nextStep++;
    }
    setGame(next);
    setStep(nextStep);
    setSelected(null);
    setFeedback("correct");
    if(nextStep>=solution.length) markSolved();
    else {
      window.setTimeout(()=>setFeedback(current=>current==="correct"?"idle":current),650);
    }
  };

  const onSquareClick=(square:string)=>{
    if(!game||feedback==="solved") return;
    const piece=game.get(square as never);
    if(selected){
      const legal=game.moves({square:selected as never,verbose:true}).some(m=>m.to===square);
      if(legal){attemptMove(selected,square);return;}
    }
    if(piece&&piece.color===game.turn()){
      setSelected(square);
      setFeedback("idle");
    } else {
      setSelected(null);
      if(feedback==="wrong")setFeedback("idle");
    }
  };

  const boardRows = orientation==="w" ? [8,7,6,5,4,3,2,1] : [1,2,3,4,5,6,7,8];
  const boardFiles = orientation==="w" ? ["a","b","c","d","e","f","g","h"] : ["h","g","f","e","d","c","b","a"];
  const legalTargets=selected&&game?game.moves({square:selected as never,verbose:true}).map(m=>m.to):[];

  const completeLesson=(id:string)=>{
    if (completedLessons.includes(id)) return;
    if (awardStudyXp(`lesson:${id}`, 25)) toast.success("+25 XP · Lesson completed");
    setCompletedLessons(old=>{
      const next=[...new Set([...old,id])];
      try{localStorage.setItem(LESSON_KEY,JSON.stringify(next));}catch{/* ignore */}
      return next;
    });
  };

  return <div className="space-y-5">
    <section className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-xs font-black uppercase tracking-widest text-primary">Chessly academy</p><h2 className="text-2xl font-black">Lessons & Puzzles</h2><p className="text-sm text-muted-foreground">Individual topics and playable positions, bundled for offline use.</p><p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-primary/10 px-2.5 py-1 text-sm font-black text-primary"><Zap className="h-4 w-4"/> {profile.xp} XP</p></div>
        <Trophy className="h-8 w-8 text-primary"/>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-secondary p-3"><div className="flex items-center gap-2 text-sm font-bold"><GraduationCap className="h-4 w-4 text-primary"/> Lessons</div><div className="mt-1 text-2xl font-black">{LESSONS.length}</div><p className="text-xs text-muted-foreground">{completedLessons.length} completed</p></div>
        <div className="rounded-xl bg-secondary p-3"><div className="flex items-center gap-2 text-sm font-bold"><Puzzle className="h-4 w-4 text-primary"/> Puzzles</div><div className="mt-1 text-2xl font-black">{PUZZLES.length}</div><p className="text-xs text-muted-foreground">{solvedPuzzles.length} solved</p></div>
      </div>
    </section>
    <div className="grid grid-cols-2 gap-2 rounded-xl bg-secondary p-1">
      <button onClick={()=>{setTab("lessons");setActiveLessonId(null);}} className={`rounded-lg px-3 py-2.5 text-sm font-black ${tab==="lessons"?"bg-card text-primary shadow":"text-muted-foreground"}`}><BookOpen className="mr-1 inline h-4 w-4"/> Lessons ({LESSONS.length})</button>
      <button onClick={()=>{setTab("puzzles");if(!game)loadPuzzle(puzzleIndex);}} className={`rounded-lg px-3 py-2.5 text-sm font-black ${tab==="puzzles"?"bg-card text-primary shadow":"text-muted-foreground"}`}><Puzzle className="mr-1 inline h-4 w-4"/> Puzzles ({PUZZLES.length})</button>
    </div>

    {tab==="lessons" && (activeLesson ? <section className="rounded-2xl border border-border bg-card p-5">
      <button onClick={()=>setActiveLessonId(null)} className="mb-4 text-sm font-bold text-muted-foreground">← All lessons</button>
      <p className="text-xs font-black uppercase tracking-widest text-primary">{activeLesson.group} · Lesson {LESSONS.findIndex(x=>x.id===activeLesson.id)+1} of {LESSONS.length}</p>
      <h3 className="mt-2 text-2xl font-black">{activeLesson.title}</h3>
      <p className="mt-4 leading-relaxed">{activeLesson.body}</p>
      <div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 p-4"><div className="flex items-center gap-2 font-bold"><Lightbulb className="h-4 w-4 text-primary"/> Worked example / reminder</div><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{activeLesson.example}</p></div>
      <div className="mt-4 rounded-xl bg-secondary p-4"><p className="text-xs font-black uppercase tracking-widest text-primary">Your practice task</p><p className="mt-2 font-semibold">{activeLesson.task}</p></div>
      <button onClick={()=>completeLesson(activeLesson.id)} disabled={completedLessons.includes(activeLesson.id)} className="mt-4 w-full rounded-xl bg-primary px-4 py-3 font-black text-primary-foreground disabled:opacity-50">{completedLessons.includes(activeLesson.id)?"Lesson completed":"Mark lesson complete"}</button>
    </section> : <div className="space-y-4">
      {groups.map(group=><section key={group} className="rounded-2xl border border-border bg-card p-4"><h3 className="mb-3 font-black">{group}</h3><div className="grid gap-2 sm:grid-cols-2">{LESSONS.filter(x=>x.group===group).map((lesson)=> <button key={lesson.id} onClick={()=>setActiveLessonId(lesson.id)} className="flex items-center gap-3 rounded-xl border border-border bg-secondary/60 p-3 text-left hover:border-primary"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">{completedLessons.includes(lesson.id)?<CheckCircle2 className="h-5 w-5"/>:<BookOpen className="h-5 w-5"/>}</span><span className="min-w-0 flex-1"><span className="block text-sm font-bold">{lesson.title}</span><span className="block text-xs text-muted-foreground">{lesson.task}</span></span><ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground"/></button>)}</div></section>)}
    </div>)}

    {tab==="puzzles" && <section className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-widest text-primary">Puzzle {puzzleIndex+1} of {PUZZLES.length}</p><h3 className="text-xl font-black">Find the best move</h3><p className="text-xs text-muted-foreground">Rating {activePuzzle.rating} · {labelThemes(activePuzzle.themes)}</p></div><button onClick={()=>{const remaining=PUZZLES.map((p,i)=>i).filter(i=>!solvedPuzzles.includes(PUZZLES[i]!.id)&&i!==puzzleIndex);const pool=remaining.length?remaining:PUZZLES.map((_,i)=>i).filter(i=>i!==puzzleIndex);loadPuzzle(pool[Math.floor(Math.random()*pool.length)]??0);}} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-bold"><RefreshCw className="h-4 w-4"/> Random</button></div>
      {game ? <div className="mx-auto mt-4 w-full max-w-[480px]">
        <div className="grid grid-cols-8 overflow-hidden rounded-xl border border-border">
          {boardRows.flatMap((rank,row)=>boardFiles.map((file,col)=>{
            const square=file+rank;
            const piece=game.get(square as never);
            const isLight=((file.charCodeAt(0)-97)+rank)%2===0;
            const isSelected=selected===square;
            const isTarget=legalTargets.includes(square as never);
            return <button key={square} onClick={()=>onSquareClick(square)} aria-label={square} className={`relative flex aspect-square items-center justify-center text-[clamp(22px,6.7vw,42px)] leading-none ${isLight?"bg-[#e9dfc9]":"bg-[#769656]"} ${isSelected?"ring-4 ring-inset ring-yellow-400":""}`}>
              {piece && <span className={piece.color==="w"?"text-white [text-shadow:0_1px_3px_#222,1px_1px_2px_#222]":"text-[#171717] [text-shadow:0_1px_1px_#eee]"}>{pieceGlyph(piece)}</span>}
              {isTarget && <span className={`absolute h-[28%] w-[28%] rounded-full ${piece?"border-[4px] border-black/25":"bg-black/25"}`}/>}
              {col===0&&<span className={`absolute left-1 top-0.5 text-[9px] font-black ${isLight?"text-[#769656]":"text-[#e9dfc9]"}`}>{rank}</span>}
              {row===7&&<span className={`absolute bottom-0 right-1 text-[9px] font-black ${isLight?"text-[#769656]":"text-[#e9dfc9]"}`}>{file}</span>}
            </button>;
          }))}
        </div>
        <p className="mt-2 text-center text-xs text-muted-foreground">{orientation==="w"?"White to move":"Black to move"} · Tap a piece, then tap its destination square.</p>
      </div> : <p className="py-8 text-center text-sm text-muted-foreground">This puzzle position could not be loaded. Skip to another puzzle.</p>}
      <div className={`mt-4 rounded-xl p-3 text-sm font-semibold ${feedback==="wrong"?"bg-destructive/10 text-destructive":feedback==="solved"?"bg-emerald-500/10 text-emerald-700":"bg-secondary text-muted-foreground"}`}>
        {feedback==="wrong"?"That move is not the puzzle solution. Try another move.":feedback==="solved"?"Correct! Puzzle solved.":feedback==="correct"?"Good move — continue the combination.":"Find the strongest move for the side to move."}
      </div>
      <div className="mt-4 flex flex-wrap gap-2"><button onClick={()=>loadPuzzle(puzzleIndex+1)} className="flex-1 rounded-xl bg-primary px-4 py-3 font-black text-primary-foreground">Next puzzle <ChevronRight className="ml-1 inline h-4 w-4"/></button><button onClick={()=>loadPuzzle(puzzleIndex)} className="rounded-xl border border-border px-4 py-3 font-bold"><RotateCcw className="mr-1 inline h-4 w-4"/> Retry</button></div>
      <p className="mt-3 text-center text-[11px] text-muted-foreground">Puzzle positions and solution lines are bundled locally. Source: Lichess open puzzle database (CC0).</p>
    </section>}
    <button onClick={()=>{if(tab==="lessons"){setCompletedLessons([]);localStorage.removeItem(LESSON_KEY);}else{setSolvedPuzzles([]);localStorage.removeItem(PUZZLE_KEY);}}} className="inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground"><RotateCcw className="h-3.5 w-3.5"/> Reset {tab} progress</button>
  </div>;
}

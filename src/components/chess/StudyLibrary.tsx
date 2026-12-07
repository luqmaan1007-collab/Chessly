import { useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import type { Square } from "chess.js";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { BookOpen, CheckCircle2, GraduationCap, Lightbulb, Puzzle, RotateCcw, Trophy, ChevronRight, RefreshCw, Zap, Crown, ArrowLeft, Target } from "lucide-react";
import { ChessPiece } from "./ChessPieces";
import { CHESS_COACHES } from "@/lib/chess/coaches";
import lessonData from "@/data/chessly-lessons.json";
import puzzleData from "@/data/chessly-puzzles.json";

type Lesson = { id:string; group:string; title:string; body:string; task:string; example:string; fen:string; setup:string; solution:string[]; coachTip:string; positionLabel:string; themes?:string[] };
type Puzzle = { id:string; fen:string; moves:string; rating:number; themes:string[]; title:string; coachTip:string; objective:string };
const LESSONS = lessonData as Lesson[];
const PUZZLES = puzzleData as Puzzle[];
const LESSON_KEY = "chessly_study_lessons_v4";
const PUZZLE_KEY = "chessly_study_puzzles_v3";
const GM_COACHES = CHESS_COACHES.filter((coach) => coach.title.includes("GM"));
const FILES = ["a","b","c","d","e","f","g","h"];
const RANKS = [8,7,6,5,4,3,2,1];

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
function labelThemes(themes:string[]) {
  return themes.map(t=>t.replace(/([A-Z])/g," $1").replace(/^./,c=>c.toUpperCase())).slice(0,3).join(" · ") || "Chess tactics";
}
function StudyBoard({ chess, orientation, selected, disabled, onSquareClick }: { chess:Chess; orientation:"w"|"b"; selected:string|null; disabled:boolean; onSquareClick:(square:Square)=>void }) {
  const rows = orientation==="w" ? RANKS : [...RANKS].reverse();
  const files = orientation==="w" ? FILES : [...FILES].reverse();
  const legalTargets = selected ? chess.moves({square:selected as Square,verbose:true}).map(move=>move.to) : [];
  return <div className="mx-auto mt-4 w-full max-w-[480px] overflow-hidden rounded-xl border border-border shadow-lg">
    <div className="grid grid-cols-8 grid-rows-8">
      {rows.flatMap((rank,row)=>files.map((file,col)=>{
        const square=(file+rank) as Square;
        const piece=chess.get(square);
        const light=((FILES.indexOf(file)+rank)%2)===0;
        const isSelected=selected===square;
        const isTarget=legalTargets.includes(square);
        return <button key={square} type="button" disabled={disabled} onClick={()=>onSquareClick(square)} aria-label={`Square ${square}${piece?` ${piece.color==="w"?"white":"black"} ${piece.type}`:""}`} className={`relative flex aspect-square items-center justify-center p-0.5 disabled:cursor-default ${light?"bg-[#e9dfc9]":"bg-[#769656]"} ${isSelected?"ring-4 ring-inset ring-yellow-400":""}`}>
          {piece && <div className="h-[90%] w-[90%]"><ChessPiece type={piece.type} color={piece.color}/></div>}
          {isTarget && <span className={`pointer-events-none absolute z-10 h-[27%] w-[27%] rounded-full ${piece?"border-[4px] border-black/30":"bg-black/25"}`}/>}
          {col===0 && <span className={`absolute left-1 top-0.5 text-[9px] font-black ${light?"text-[#769656]":"text-[#e9dfc9]"}`}>{rank}</span>}
          {row===7 && <span className={`absolute bottom-0 right-1 text-[9px] font-black ${light?"text-[#769656]":"text-[#e9dfc9]"}`}>{file}</span>}
        </button>;
      }))}
    </div>
  </div>;
}

export function StudyLibrary() {
  const { profile, awardStudyXp } = useAuth();
  const [tab,setTab] = useState<"lessons"|"puzzles">("lessons");
  const [coachId,setCoachId] = useState(GM_COACHES[0]?.id ?? "coach-priya");
  const coach = useMemo(()=>GM_COACHES.find(item=>item.id===coachId) ?? GM_COACHES[0]!,[coachId]);
  const [completedLessons,setCompletedLessons] = useState<string[]>([]);
  const [solvedPuzzles,setSolvedPuzzles] = useState<string[]>([]);
  const [activeLessonId,setActiveLessonId] = useState<string|null>(null);
  const [lessonGame,setLessonGame] = useState<Chess|null>(null);
  const [lessonSolution,setLessonSolution] = useState<string[]>([]);
  const [lessonStep,setLessonStep] = useState(0);
  const [lessonSelected,setLessonSelected] = useState<string|null>(null);
  const [lessonFeedback,setLessonFeedback] = useState<"idle"|"wrong"|"correct"|"solved">("idle");
  const [lessonOrientation,setLessonOrientation] = useState<"w"|"b">("w");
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

  const openLesson = (lesson:Lesson) => {
    const next = new Chess(lesson.fen);
    if (lesson.setup && !playUci(next,lesson.setup)) {
      toast.error("This lesson's setup move is invalid. Please report this position.");
      return;
    }
    setActiveLessonId(lesson.id);
    setLessonGame(next);
    setLessonSolution(lesson.solution);
    setLessonStep(0);
    setLessonSelected(null);
    setLessonFeedback("idle");
    setLessonOrientation(next.turn() as "w"|"b");
  };

  const completeLesson = (id:string) => {
    if (completedLessons.includes(id)) return;
    if (awardStudyXp(`lesson:${id}`,25)) toast.success("+25 XP · Lesson completed");
    setCompletedLessons(old=>{
      const next=[...new Set([...old,id])];
      try{localStorage.setItem(LESSON_KEY,JSON.stringify(next));}catch{/* ignore */}
      return next;
    });
  };

  const attemptLessonMove = (from:string,to:string) => {
    if(!activeLesson||!lessonGame||lessonFeedback==="solved"||lessonFeedback==="correct") return;
    const expected=lessonSolution[lessonStep];
    if(from!==expected?.slice(0,2)||to!==expected?.slice(2,4)){
      setLessonFeedback("wrong");setLessonSelected(null);return;
    }
    const next=new Chess(lessonGame.fen());
    const played=playUci(next,expected);
    if(!played){setLessonFeedback("wrong");return;}
    let nextStep=lessonStep+1;
    if(nextStep<lessonSolution.length){
      const reply=playUci(next,lessonSolution[nextStep]!);
      if(!reply){toast.error("This lesson line failed validation. Please report it.");setLessonFeedback("wrong");return;}
      nextStep++;
    }
    setLessonGame(next);
    setLessonStep(nextStep);
    setLessonSelected(null);
    if(nextStep>=lessonSolution.length){
      setLessonFeedback("solved");
      completeLesson(activeLesson.id);
    } else {
      setLessonFeedback("correct");
      window.setTimeout(()=>setLessonFeedback(current=>current==="correct"?"idle":current),700);
    }
  };

  const onLessonSquareClick=(square:Square)=>{
    if(!lessonGame||lessonFeedback==="solved") return;
    const piece=lessonGame.get(square);
    if(lessonSelected){
      const legal=lessonGame.moves({square:lessonSelected as Square,verbose:true}).some(move=>move.to===square);
      if(legal){attemptLessonMove(lessonSelected,square);return;}
    }
    if(piece&&piece.color===lessonGame.turn()){
      setLessonSelected(square);
      if(lessonFeedback==="wrong")setLessonFeedback("idle");
    } else {
      setLessonSelected(null);
    }
  };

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
    if (!solvedPuzzles.includes(id) && awardStudyXp(`puzzle:${id}`,10)) toast.success("+10 XP · Puzzle solved");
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
    if(from!==expected?.slice(0,2)||to!==expected?.slice(2,4)) { setFeedback("wrong");setSelected(null);return; }
    const next=new Chess(game.fen());
    if(!playUci(next,expected)){setFeedback("wrong");return;}
    let nextStep=step+1;
    if(nextStep<solution.length){
      if(!playUci(next,solution[nextStep]!)){setFeedback("wrong");return;}
      nextStep++;
    }
    setGame(next);
    setStep(nextStep);
    setSelected(null);
    setFeedback("correct");
    if(nextStep>=solution.length) markSolved();
    else window.setTimeout(()=>setFeedback(current=>current==="correct"?"idle":current),650);
  };

  const onSquareClick=(square:Square)=>{
    if(!game||feedback==="solved") return;
    const piece=game.get(square);
    if(selected){
      const legal=game.moves({square:selected as Square,verbose:true}).some(move=>move.to===square);
      if(legal){attemptMove(selected,square);return;}
    }
    if(piece&&piece.color===game.turn()){
      setSelected(square);
      if(feedback==="wrong")setFeedback("idle");
    } else {
      setSelected(null);
      if(feedback==="wrong")setFeedback("idle");
    }
  };

  const coachPicker = <div className="rounded-xl border border-primary/25 bg-primary/5 p-3">
    <div className="flex items-center gap-2 text-sm font-black"><Crown className="h-4 w-4 text-primary"/> Choose your GM coach</div>
    <select value={coach.id} onChange={event=>setCoachId(event.target.value)} className="mt-2 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm font-semibold">
      {GM_COACHES.map(item=><option key={item.id} value={item.id}>{item.name} — {item.title}</option>)}
    </select>
    <p className="mt-2 text-xs text-muted-foreground">{coach.specialty} · {coach.elo} rating</p>
  </div>;

  return <div className="space-y-5">
    <section className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-xs font-black uppercase tracking-widest text-primary">Chessly academy · works offline</p><h2 className="text-2xl font-black">Lessons & Puzzles</h2><p className="text-sm text-muted-foreground">164 original lesson cards and 164 separate training positions, bundled in the app. No internet connection is needed.</p><p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-primary/10 px-2.5 py-1 text-sm font-black text-primary"><Zap className="h-4 w-4"/> {profile.xp} XP</p></div>
        <Trophy className="h-8 w-8 text-primary"/>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-secondary p-3"><div className="flex items-center gap-2 text-sm font-bold"><GraduationCap className="h-4 w-4 text-primary"/> Lessons</div><div className="mt-1 text-2xl font-black">{LESSONS.length}</div><p className="text-xs text-muted-foreground">{completedLessons.length} completed</p></div>
        <div className="rounded-xl bg-secondary p-3"><div className="flex items-center gap-2 text-sm font-bold"><Puzzle className="h-4 w-4 text-primary"/> Puzzles</div><div className="mt-1 text-2xl font-black">{PUZZLES.length}</div><p className="text-xs text-muted-foreground">{solvedPuzzles.length} solved</p></div>
      </div>
    </section>
    {coachPicker}
    <div className="grid grid-cols-2 gap-2 rounded-xl bg-secondary p-1">
      <button onClick={()=>{setTab("lessons");setActiveLessonId(null);}} className={`rounded-lg px-3 py-2.5 text-sm font-black ${tab==="lessons"?"bg-card text-primary shadow":"text-muted-foreground"}`}><BookOpen className="mr-1 inline h-4 w-4"/> Lessons ({LESSONS.length})</button>
      <button onClick={()=>{setTab("puzzles");if(!game)loadPuzzle(puzzleIndex);}} className={`rounded-lg px-3 py-2.5 text-sm font-black ${tab==="puzzles"?"bg-card text-primary shadow":"text-muted-foreground"}`}><Puzzle className="mr-1 inline h-4 w-4"/> Puzzles ({PUZZLES.length})</button>
    </div>

    {tab==="lessons" && (activeLesson ? <section className="rounded-2xl border border-border bg-card p-5">
      <button onClick={()=>setActiveLessonId(null)} className="mb-4 inline-flex items-center gap-2 text-sm font-bold text-muted-foreground"><ArrowLeft className="h-4 w-4"/> All lessons</button>
      <p className="text-xs font-black uppercase tracking-widest text-primary">{activeLesson.group} · Lesson {LESSONS.findIndex(x=>x.id===activeLesson.id)+1} of {LESSONS.length}</p>
      <h3 className="mt-2 text-2xl font-black">{activeLesson.title}</h3>
      <p className="mt-3 leading-relaxed">{activeLesson.body}</p>
      <div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 p-4">
        <div className="flex items-center gap-2 font-bold"><Crown className="h-4 w-4 text-primary"/> {coach.name} · {coach.title}</div>
        <p className="mt-2 text-sm leading-relaxed">{coach.greeting}</p>
        <p className="mt-2 text-sm text-muted-foreground">{activeLesson.coachTip}</p>
      </div>
      {lessonGame && <div className="mt-4 rounded-xl border border-border bg-background p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs font-black uppercase tracking-widest text-primary">{activeLesson.positionLabel}</p><p className="font-bold">{lessonOrientation==="w"?"White":"Black"} to move</p></div><span className="rounded-full bg-secondary px-3 py-1 text-xs font-bold">Move {Math.floor(lessonStep/2)+1}</span></div>
        <StudyBoard chess={lessonGame} orientation={lessonOrientation} selected={lessonSelected} disabled={lessonFeedback==="solved"} onSquareClick={onLessonSquareClick}/>
        <p className="mt-2 text-center text-xs text-muted-foreground">Tap one of your pieces, then tap its destination. The coach automatically plays the reply.</p>
        <div className={`mt-3 rounded-xl p-3 text-sm font-semibold ${lessonFeedback==="wrong"?"bg-destructive/10 text-destructive":lessonFeedback==="solved"?"bg-emerald-500/10 text-emerald-700":lessonFeedback==="correct"?"bg-primary/10 text-primary":"bg-secondary text-muted-foreground"}`}>
          {lessonFeedback==="wrong"?"That move does not solve this position. Check the coach's hint and try again.":lessonFeedback==="solved"?"Excellent. You completed the full line and earned 25 XP if this was your first solve.":lessonFeedback==="correct"?"Good move. Your GM coach has played the reply; find the next move.":"Play the best move in the position to begin the lesson exercise."}
        </div>
        {lessonFeedback==="solved" && <div className="mt-3 rounded-xl border border-primary/20 bg-primary/5 p-3"><p className="flex items-center gap-2 font-bold"><Lightbulb className="h-4 w-4 text-primary"/> Worked line</p><p className="mt-1 text-sm text-muted-foreground">{activeLesson.example}</p></div>}
      </div>}
      <div className="mt-4 rounded-xl bg-secondary p-4"><p className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-primary"><Target className="h-4 w-4"/> Your task</p><p className="mt-2 text-sm font-semibold">{activeLesson.task}</p></div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button onClick={()=>openLesson(activeLesson)} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-bold"><RotateCcw className="h-4 w-4"/> Replay lesson</button>
        <button onClick={()=>{const index=LESSONS.findIndex(x=>x.id===activeLesson.id);openLesson(LESSONS[(index+1)%LESSONS.length]!);}} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-black text-primary-foreground">Next lesson <ChevronRight className="h-4 w-4"/></button>
      </div>
    </section> : <div className="space-y-4">
      {groups.map(group=><section key={group} className="rounded-2xl border border-border bg-card p-4"><h3 className="mb-3 font-black">{group}</h3><div className="grid gap-2 sm:grid-cols-2">{LESSONS.filter(x=>x.group===group).map(lesson=><button key={lesson.id} onClick={()=>openLesson(lesson)} className="flex items-center gap-3 rounded-xl border border-border bg-secondary/60 p-3 text-left hover:border-primary"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">{completedLessons.includes(lesson.id)?<CheckCircle2 className="h-5 w-5"/>:<BookOpen className="h-5 w-5"/>}</span><span className="min-w-0 flex-1"><span className="block text-sm font-bold">{lesson.title}</span><span className="block text-xs text-muted-foreground">{lesson.themes?.slice(0,2).join(" · ") || lesson.positionLabel}</span></span><ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground"/></button>)}</div></section>)}
    </div>)}

    {tab==="puzzles" && <section className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-widest text-primary">Puzzle {puzzleIndex+1} of {PUZZLES.length}</p><h3 className="text-xl font-black">{activePuzzle.title}</h3><p className="text-xs text-muted-foreground">Rating {activePuzzle.rating} · {labelThemes(activePuzzle.themes)}</p></div><button onClick={()=>{const remaining=PUZZLES.map((p,i)=>i).filter(i=>!solvedPuzzles.includes(PUZZLES[i]!.id)&&i!==puzzleIndex);const pool=remaining.length?remaining:PUZZLES.map((_,i)=>i).filter(i=>i!==puzzleIndex);loadPuzzle(pool[Math.floor(Math.random()*pool.length)]??0);}} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-bold"><RefreshCw className="h-4 w-4"/> Random</button></div>
      <p className="mt-3 text-sm text-muted-foreground">{activePuzzle.objective}</p>
      <div className="mt-3 rounded-xl border border-primary/20 bg-primary/5 p-3"><p className="flex items-center gap-2 text-sm font-bold"><Crown className="h-4 w-4 text-primary"/> {coach.name} says</p><p className="mt-1 text-sm text-muted-foreground">{activePuzzle.coachTip}</p></div>
      {game ? <div>
        <StudyBoard chess={game} orientation={orientation} selected={selected} disabled={feedback==="solved"} onSquareClick={onSquareClick}/>
        <p className="mt-2 text-center text-xs text-muted-foreground">{orientation==="w"?"White to move":"Black to move"} · Tap a piece, then tap its destination square.</p>
      </div> : <p className="py-8 text-center text-sm text-muted-foreground">This puzzle position could not be loaded. Skip to another puzzle.</p>}
      <div className={`mt-4 rounded-xl p-3 text-sm font-semibold ${feedback==="wrong"?"bg-destructive/10 text-destructive":feedback==="solved"?"bg-emerald-500/10 text-emerald-700":"bg-secondary text-muted-foreground"}`}>
        {feedback==="wrong"?"That move is not the puzzle solution. Try another move.":feedback==="solved"?"Correct! Puzzle solved.":feedback==="correct"?"Good move — continue the combination.":"Find the strongest move for the side to move."}
      </div>
      <div className="mt-4 flex flex-wrap gap-2"><button onClick={()=>loadPuzzle(puzzleIndex+1)} className="flex-1 rounded-xl bg-primary px-4 py-3 font-black text-primary-foreground">Next puzzle <ChevronRight className="ml-1 inline h-4 w-4"/></button><button onClick={()=>loadPuzzle(puzzleIndex)} className="rounded-xl border border-border px-4 py-3 font-bold"><RotateCcw className="mr-1 inline h-4 w-4"/> Retry</button></div>
      <p className="mt-3 text-center text-[11px] text-muted-foreground">All 164 puzzle positions and move lines are bundled locally and are separate from the lesson positions.</p>
    </section>}
    <button onClick={()=>{if(tab==="lessons"){setCompletedLessons([]);localStorage.removeItem(LESSON_KEY);}else{setSolvedPuzzles([]);localStorage.removeItem(PUZZLE_KEY);}}} className="inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground"><RotateCcw className="h-3.5 w-3.5"/> Reset {tab} progress</button>
  </div>;
}

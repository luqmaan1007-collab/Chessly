import { useEffect, useMemo, useState } from "react";
import { BookOpen, CheckCircle2, GraduationCap, Lightbulb, Puzzle, RotateCcw, Trophy } from "lucide-react";

type Topic = { title: string; group: string; principle: string; practice: string; answer: string; wrongA: string; wrongB: string; why: string };

const TOPICS: Topic[] = [
  { title:"Control the center",group:"Opening principles",principle:"Central squares give your pieces more routes and influence. Fight for e4, d4, e5 and d5 with pawns and pieces.",practice:"Develop toward the center and avoid moving the same piece repeatedly without a reason.",answer:"Claim or influence the central squares",wrongA:"Move a rook before developing",wrongB:"Push every edge pawn",why:"Central control gives pieces space and makes it easier to reach both sides of the board." },
  { title:"Develop minor pieces",group:"Opening principles",principle:"Bring knights and bishops into the game early so they influence useful squares.",practice:"Look for natural developing squares that support the center and prepare castling.",answer:"Develop knights and bishops to active squares",wrongA:"Keep every minor piece on its starting square",wrongB:"Bring the queen out on every move",why:"Developed pieces contribute to the position; undeveloped pieces cannot help defend or attack." },
  { title:"King safety",group:"Opening principles",principle:"A king exposed in the center can become a target when files and diagonals open.",practice:"Castle when it is safe and useful, and avoid weakening the pawns around your king without a reason.",answer:"Improve king safety, often by castling",wrongA:"Open the files around your own king",wrongB:"Chase pawns while leaving the king in the center",why:"A safer king reduces tactical threats and helps connect the rooks." },
  { title:"Connect the rooks",group:"Opening principles",principle:"After developing the minor pieces and moving the queen, castling often helps rooks protect one another.",practice:"Clear the back rank and place rooks on useful open or semi-open files.",answer:"Develop pieces and clear the back rank",wrongA:"Move a rook to a blocked file",wrongB:"Trade both rooks immediately",why:"Connected rooks coordinate and can contest files together." },
  { title:"Avoid early queen adventures",group:"Opening principles",principle:"An early queen sortie can lose time if the opponent attacks it while developing.",practice:"Before moving the queen, check whether the move creates a concrete threat or solves a real problem.",answer:"Develop pieces before unnecessary queen moves",wrongA:"Move the queen repeatedly to collect pawns",wrongB:"Leave pieces undeveloped to protect the queen",why:"The opponent can gain tempi by attacking a queen that has moved too early." },
  { title:"Use open files",group:"Rook strategy",principle:"An open file has no pawns. Rooks are powerful there because they can travel along the file.",practice:"Place a rook on an open file and look for ways to invade the seventh rank.",answer:"Place a rook on an open file",wrongA:"Block your rook behind your own pawns",wrongB:"Move the king onto the file in the opening",why:"Rooks become active when they control files with few or no pawn blockers." },
  { title:"Outposts for knights",group:"Piece activity",principle:"A protected square in enemy territory that cannot be chased by a pawn can be an excellent knight outpost.",practice:"Find a central square supported by a pawn and check whether enemy pawns can attack it.",answer:"Use a protected square that enemy pawns cannot chase",wrongA:"Put the knight on an attacked edge square",wrongB:"Trade the knight for a pawn without reason",why:"A stable outpost lets a knight pressure important squares for a long time." },
  { title:"Bishop pair",group:"Piece activity",principle:"Two bishops can control both color complexes and become especially strong in open positions.",practice:"Keep both bishops when the position is open unless a concrete tactic or positional reason says otherwise.",answer:"Value both bishops in open positions",wrongA:"Block both bishops behind locked pawns forever",wrongB:"Give away a bishop for no compensation",why:"The bishop pair can cover long diagonals and work together across the board." },
  { title:"Bad bishop",group:"Piece activity",principle:"A bishop can be restricted by its own pawns on the same color squares.",practice:"Consider opening the pawn structure or trading the restricted bishop for a more active enemy piece.",answer:"Improve its scope by changing the pawn structure or trading it",wrongA:"Place more friendly pawns on its diagonals",wrongB:"Ignore the bishop for the rest of the game",why:"A bishop blocked by its own pawns may have little influence." },
  { title:"Rook on the seventh",group:"Rook strategy",principle:"A rook on the opponent's seventh rank can attack pawns and restrict the enemy king.",practice:"Look for safe entry squares on the seventh rank, especially when the opponent's king is on the back rank.",answer:"Invade the seventh rank when it is safe",wrongA:"Retreat the rook to defend a harmless pawn",wrongB:"Trade the active rook automatically",why:"A seventh-rank rook can create multiple threats against pawns and king." },
  { title:"The fork",group:"Tactics",principle:"A fork is one move that attacks two or more targets at once.",practice:"Look for a knight check that also attacks a queen or rook.",answer:"Attack two targets with one move",wrongA:"Defend two pawns with one move",wrongB:"Exchange equal pieces without a threat",why:"The opponent often cannot save every attacked target." },
  { title:"The pin",group:"Tactics",principle:"A pin restricts a piece because moving it would expose a more valuable piece or the king behind it.",practice:"Line up a bishop, rook or queen with an enemy piece and a valuable target behind it.",answer:"A piece is restricted because moving exposes something behind it",wrongA:"A pawn attacks two pieces at once",wrongB:"A king moves into check",why:"The pinned piece may be unable or unwise to move." },
  { title:"The skewer",group:"Tactics",principle:"A skewer attacks a valuable piece first; when it moves, a less valuable piece behind it can be captured.",practice:"Search for a line attack with the king or queen in front of a rook or other target.",answer:"Attack the valuable front piece to win the target behind it",wrongA:"Attack a piece that has no piece behind it",wrongB:"Move a pinned pawn one square",why:"The front piece must move out of danger, exposing the rear target." },
  { title:"Discovered attack",group:"Tactics",principle:"Moving one piece can uncover an attack from a rook, bishop or queen behind it.",practice:"Before moving a piece on a line, check what the piece behind it will attack.",answer:"Move a piece to uncover an attack from a line piece",wrongA:"Move a piece to block your own rook",wrongB:"Trade queens without checking the position",why:"One move can create two threats: the moving piece's threat and the revealed line attack." },
  { title:"Double check",group:"Tactics",principle:"A double check gives check from two pieces at once. The king must move because blocking or capturing only one checker is not enough.",practice:"When facing double check, search for a legal king move rather than a routine block.",answer:"The king must move out of both checks",wrongA:"Capture any pawn",wrongB:"Block just one checking line",why:"Two checking pieces attack the king simultaneously." },
  { title:"Remove the defender",group:"Tactics",principle:"A defender may be the only piece protecting an important square or target.",practice:"Identify which enemy piece protects the target, then consider trading, deflecting or attacking that defender.",answer:"Eliminate or distract the piece guarding the target",wrongA:"Ignore the defender and hope",wrongB:"Move your own king away from the center",why:"Removing the key defender can make a previously protected target vulnerable." },
  { title:"Deflection",group:"Tactics",principle:"A deflection lures a defending piece away from an important duty.",practice:"Find a tempting capture or threat that pulls a defender away from a critical square.",answer:"Lure a defender away from its important task",wrongA:"Add another defender to the same square",wrongB:"Trade an unrelated pawn",why:"Once the defender leaves, the original target may fall." },
  { title:"Decoy",group:"Tactics",principle:"A decoy tempts an enemy piece onto a square where a tactic becomes possible.",practice:"Look for a forcing move that draws the king or queen to a vulnerable square.",answer:"Lure an enemy piece onto a vulnerable square",wrongA:"Retreat every active piece",wrongB:"Move a pawn without changing the position",why:"The target is drawn to a square where a follow-up tactic works." },
  { title:"Zwischenzug",group:"Tactics",principle:"An intermediate move is a forcing move played before the expected recapture or reply.",practice:"Before recapturing, check for a stronger check, capture or threat.",answer:"Play a stronger forcing move before the expected recapture",wrongA:"Make the expected recapture automatically",wrongB:"Pass a turn",why:"A check or threat can change the order of exchanges in your favor." },
  { title:"Back-rank weakness",group:"Checkmate patterns",principle:"A king trapped behind its own pawns can be vulnerable to a rook or queen on the back rank.",practice:"Check whether the king has a flight square before invading the back rank.",answer:"Exploit a trapped king with a back-rank attack",wrongA:"Open a flight square for the enemy king",wrongB:"Move a rook away from the open file",why:"The king's own pawn shield can remove its escape squares." },
  { title:"The mating net",group:"Checkmate patterns",principle:"A mating net restricts the king's escape squares so a final check can become checkmate.",practice:"Coordinate multiple pieces to cover escape squares before delivering the final check.",answer:"Restrict escape squares with coordinated pieces",wrongA:"Give checks without improving piece placement",wrongB:"Trade every attacking piece",why:"Checkmate requires the king to have no legal escape or defense." },
  { title:"Queen and king mate",group:"Checkmate patterns",principle:"A queen and king can force a lone king to the edge and deliver mate with support from your king.",practice:"Use the queen to cut off space, bring your king closer, then finish safely.",answer:"Use the queen to restrict space and the king to support mate",wrongA:"Keep your king far away forever",wrongB:"Stalemate the opponent intentionally",why:"The queen controls escape squares while the king protects the mating net." },
  { title:"Rook and king mate",group:"Checkmate patterns",principle:"A rook can drive a lone king to the edge while your king takes away escape squares.",practice:"Use the rook to make a safe barrier and bring your king closer.",answer:"Cut off the king with the rook and approach with your king",wrongA:"Put the rook where the king can capture it",wrongB:"Chase the king with only your king",why:"The rook controls a rank or file while the king supports the final mate." },
  { title:"Smothered mate",group:"Checkmate patterns",principle:"A smothered mate is delivered by a knight when the enemy king is boxed in by its own pieces.",practice:"Look for a knight check where the king's own pieces block every escape square.",answer:"A knight checkmates a king trapped by its own pieces",wrongA:"A rook mates an open king from far away",wrongB:"A pawn promotes with check",why:"The knight can give check without needing a clear line, while friendly pieces trap the king." },
  { title:"Stalemate awareness",group:"Endgames",principle:"Stalemate occurs when the player to move is not in check but has no legal move.",practice:"Before making a winning move, check whether the opponent will have at least one legal move.",answer:"No legal move while not in check",wrongA:"The king is in check with no escape",wrongB:"Both players have only kings",why:"Stalemate is a draw, so avoid removing every legal move when the king is not checked." },
  { title:"Opposition",group:"Pawn endgames",principle:"In king and pawn endings, opposition helps one king control key squares and make progress.",practice:"Place the kings on the same file or rank with an odd number of squares between them when the position calls for direct opposition.",answer:"Use king placement to control key squares",wrongA:"Keep your king behind your own rook pawn",wrongB:"Move the king away from the passed pawn",why:"The opposition can force the defending king to give ground." },
  { title:"Rule of the square",group:"Pawn endgames",principle:"The rule of the square helps determine whether a king can catch a passed pawn without calculating every move.",practice:"Imagine a square from the pawn to its promotion rank; if the king can enter it in time, it may catch the pawn.",answer:"Use the imaginary square to judge whether the king catches the pawn",wrongA:"Count the number of bishops",wrongB:"Compare the queenside pawn majority",why:"The square summarizes the pawn's remaining distance and the king's catching route." },
  { title:"Passed pawns",group:"Pawn endgames",principle:"A passed pawn has no enemy pawn in front of it on its file or adjacent files that can stop it.",practice:"Advance a passed pawn when it is safe, but support it with your king or pieces.",answer:"Create and support a pawn with no opposing pawn able to stop it",wrongA:"Trade it for a blocked pawn automatically",wrongB:"Leave it undefended on a square where it can be captured",why:"A passed pawn can force the opponent to spend pieces or king moves stopping promotion." },
  { title:"Outside passed pawn",group:"Pawn endgames",principle:"An outside passed pawn is far from the other pawns and can distract the enemy king.",practice:"Use the distant pawn to pull the enemy king away while your king attacks pawns elsewhere.",answer:"Use the distant passer to distract the opposing king",wrongA:"Keep all pawns on one file",wrongB:"Move your king away from every pawn",why:"The enemy king may be unable to stop the passer and defend the other wing." },
  { title:"Pawn promotion",group:"Pawn endgames",principle:"A pawn reaching the final rank promotes to a queen, rook, bishop or knight.",practice:"Calculate whether the pawn can reach the last rank safely and whether promotion creates check or a fork.",answer:"Advance a pawn to the last rank and choose a piece",wrongA:"Move the pawn backward",wrongB:"Promote to a king",why:"Promotion can create a powerful new piece and decide the game." },
  { title:"Opposite-colored bishops",group:"Endgames",principle:"Opposite-colored bishop endings can have strong drawing tendencies because each bishop controls squares the other cannot.",practice:"When ahead, create additional weaknesses or passed pawns; when defending, build a blockade on the color your bishop controls.",answer:"Use color-complex differences to create or hold a blockade",wrongA:"Assume the side with a pawn always wins",wrongB:"Trade the bishops without considering the position",why:"Each bishop operates on a different color complex, making some positions difficult to convert." },
  { title:"Good exchanges",group:"Strategy",principle:"A good exchange improves your position by removing an active enemy piece or simplifying into a favorable ending.",practice:"Compare piece activity, king safety and pawn structure before trading.",answer:"Exchange when it improves your position or removes a key enemy piece",wrongA:"Trade whenever a capture is available",wrongB:"Never exchange any pieces",why:"The value of an exchange depends on the resulting position, not just material count." },
  { title:"Pawn structure",group:"Strategy",principle:"Doubled, isolated and backward pawns can become targets, while connected pawns may support one another.",practice:"Look for pawn weaknesses that cannot be defended easily and avoid creating them without compensation.",answer:"Identify and target lasting pawn weaknesses",wrongA:"Push every pawn as far as possible",wrongB:"Ignore pawn structure completely",why:"Pawn weaknesses can remain vulnerable throughout the game." },
  { title:"Weak squares",group:"Strategy",principle:"A weak square cannot be protected by a pawn and may become a permanent outpost for an enemy piece.",practice:"Identify holes in the pawn structure and occupy them with a piece that cannot be chased.",answer:"Occupy a square that enemy pawns cannot defend or chase from",wrongA:"Place a piece where an enemy pawn can win it",wrongB:"Move a pawn that protects your king for no reason",why:"A stable weak square can give an enemy piece a lasting home." },
  { title:"Space advantage",group:"Strategy",principle:"More space can give pieces extra squares and restrict the opponent, but advanced pawns can also become targets.",practice:"Use space to improve pieces and avoid overextending pawns that cannot be supported.",answer:"Use extra space to improve pieces while keeping pawns supported",wrongA:"Advance every pawn without backup",wrongB:"Trade all pieces automatically",why:"Space matters when it creates useful squares and limits the opponent." },
  { title:"Open the position for bishops",group:"Strategy",principle:"Bishops thrive on open diagonals, while knights can be strong in closed positions with stable outposts.",practice:"Consider pawn breaks that open diagonals for your bishops when it is safe.",answer:"Open diagonals when it benefits your bishops",wrongA:"Lock every diagonal forever",wrongB:"Exchange your active bishop for a passive pawn",why:"Long-range bishops become stronger when their diagonals are clear." },
  { title:"Knight outposts in closed positions",group:"Strategy",principle:"Knights can maneuver through blocked positions and occupy protected squares that pawns cannot attack.",practice:"Find a stable central square for a knight and prepare to support it with a pawn.",answer:"Establish a protected central knight outpost",wrongA:"Put the knight on the rim without a plan",wrongB:"Open the position while your opponent's bishops dominate",why:"A stable knight can be stronger than a bishop when the position is closed." },
  { title:"Calculate forcing moves",group:"Calculation",principle:"Checks, captures and direct threats are forcing moves because they limit the opponent's replies.",practice:"Start calculation with legal checks, captures and threats, then evaluate the opponent's best response.",answer:"Examine checks, captures and threats first",wrongA:"Choose a random quiet move immediately",wrongB:"Assume the opponent will make the weakest reply",why:"Forcing moves reduce the number of plausible replies and make calculation more reliable." },
  { title:"Look for opponent threats",group:"Calculation",principle:"Before choosing your move, ask what the opponent is threatening and whether your move allows it.",practice:"Use a quick blunder check: what changed, what is attacked, and what can be captured?",answer:"Identify and address the opponent's strongest threat",wrongA:"Ignore the opponent and only follow your plan",wrongB:"Move the same pawn every turn",why:"A sound move must account for the opponent's ideas." },
  { title:"Evaluate material",group:"Calculation",principle:"Count the pieces and pawns, but also consider king safety, activity and passed pawns.",practice:"Compare material after every forcing sequence and check whether the remaining pieces are active.",answer:"Combine material count with king safety and piece activity",wrongA:"Count only pawns",wrongB:"Assume a queen is always worth more than every positional factor",why:"Material is important, but the position also depends on activity and king safety." },
  { title:"Use your time",group:"Practical play",principle:"Spend time on critical decisions and avoid using too much time on routine recaptures.",practice:"Pause when the position changes tactically, and check your intended move before playing it.",answer:"Spend more time on critical positions and blunder checks",wrongA:"Move instantly in every position",wrongB:"Use all your time on the first move",why:"Good time management helps preserve calculation time for the hardest decisions." },
  { title:"Stay calm after a mistake",group:"Practical play",principle:"One mistake does not decide every game. Look for the best practical defense and new chances.",practice:"Reassess the position objectively instead of making a second impulsive move.",answer:"Reassess and choose the strongest practical continuation",wrongA:"Make another risky move immediately",wrongB:"Stop looking for opponent mistakes",why:"A calm response gives you the best chance to recover." },
];

const STAGES = [
  { label:"Learn", task:"Understand the idea", suffix:"Study the principle and remember the key idea." },
  { label:"Recognize", task:"Spot it on the board", suffix:"Identify the feature in your own games before choosing a move." },
  { label:"Apply", task:"Use it in a game", suffix:"Look for a safe opportunity to apply the idea in a real position." },
  { label:"Review", task:"Check your understanding", suffix:"Explain why the idea works and what the opponent can do in reply." },
];
const PUZZLE_PROMPTS = [
  "Which plan best matches this chess idea?",
  "You are reviewing a position. What should you look for first?",
  "Which choice uses the principle correctly?",
  "What is the strongest general lesson to take from this position?",
];

type StudyItem = { id: string; title: string; group: string; stage: string; body: string; prompt: string; answer: string; choices: string[]; explanation: string };

const LESSONS: StudyItem[] = TOPICS.slice(0, 41).flatMap((topic, topicIndex) => STAGES.map((stage, stageIndex) => ({
  id: `lesson-${topicIndex * 4 + stageIndex + 1}`,
  title: `${topic.title}: ${stage.label}`,
  group: topic.group,
  stage: stage.task,
  body: `${topic.principle} ${stage.suffix}`,
  prompt: "",
  answer: "",
  choices: [],
  explanation: topic.why,
})));

const PUZZLES: StudyItem[] = TOPICS.slice(0, 41).flatMap((topic, topicIndex) => STAGES.map((stage, stageIndex) => ({
  id: `puzzle-${topicIndex * 4 + stageIndex + 1}`,
  title: `${topic.title} challenge ${stageIndex + 1}`,
  group: topic.group,
  stage: stage.task,
  body: topic.practice,
  prompt: PUZZLE_PROMPTS[stageIndex]!,
  answer: topic.answer,
  choices: [topic.answer, topic.wrongA, topic.wrongB].sort((a, b) => ((topicIndex + stageIndex + a.length) % 3) - ((topicIndex + stageIndex + b.length) % 3)),
  explanation: topic.why,
})));

const LESSON_KEY = "chessly_study_lessons_v1";
const PUZZLE_KEY = "chessly_study_puzzles_v1";

export function StudyLibrary() {
  const [tab, setTab] = useState<"lessons" | "puzzles">("lessons");
  const [completedLessons, setCompletedLessons] = useState<string[]>([]);
  const [solvedPuzzles, setSolvedPuzzles] = useState<string[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);

  useEffect(() => {
    try {
      setCompletedLessons(JSON.parse(localStorage.getItem(LESSON_KEY) || "[]") as string[]);
      setSolvedPuzzles(JSON.parse(localStorage.getItem(PUZZLE_KEY) || "[]") as string[]);
    } catch { /* local progress is optional */ }
  }, []);

  const items = tab === "lessons" ? LESSONS : PUZZLES;
  const active = useMemo(() => items.find((item) => item.id === activeId) ?? null, [items, activeId]);
  const progress = tab === "lessons" ? completedLessons : solvedPuzzles;
  const complete = (id: string) => {
    if (tab === "lessons") {
      const next = [...new Set([...completedLessons, id])];
      setCompletedLessons(next);
      try { localStorage.setItem(LESSON_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    } else {
      const next = [...new Set([...solvedPuzzles, id])];
      setSolvedPuzzles(next);
      try { localStorage.setItem(PUZZLE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    }
  };

  return <div className="space-y-5">
    <section className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-xs font-black uppercase tracking-widest text-primary">Chessly academy</p><h2 className="text-2xl font-black">Lessons & Puzzles</h2><p className="text-sm text-muted-foreground">Offline-ready chess study with saved progress on this device.</p></div>
        <Trophy className="h-8 w-8 text-primary"/>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-secondary p-3"><div className="flex items-center gap-2 text-sm font-bold"><GraduationCap className="h-4 w-4 text-primary"/> Lessons</div><div className="mt-1 text-2xl font-black">164</div><p className="text-xs text-muted-foreground">{completedLessons.length} completed</p></div>
        <div className="rounded-xl bg-secondary p-3"><div className="flex items-center gap-2 text-sm font-bold"><Puzzle className="h-4 w-4 text-primary"/> Puzzles</div><div className="mt-1 text-2xl font-black">164</div><p className="text-xs text-muted-foreground">{solvedPuzzles.length} solved</p></div>
      </div>
    </section>
    <div className="grid grid-cols-2 gap-2 rounded-xl bg-secondary p-1">
      <button onClick={()=>{setTab("lessons");setActiveId(null);setAnswer(null);}} className={`rounded-lg px-3 py-2.5 text-sm font-black ${tab==="lessons"?"bg-card text-primary shadow":"text-muted-foreground"}`}><BookOpen className="mr-1 inline h-4 w-4"/> Lessons (164)</button>
      <button onClick={()=>{setTab("puzzles");setActiveId(null);setAnswer(null);}} className={`rounded-lg px-3 py-2.5 text-sm font-black ${tab==="puzzles"?"bg-card text-primary shadow":"text-muted-foreground"}`}><Puzzle className="mr-1 inline h-4 w-4"/> Puzzles (164)</button>
    </div>
    {active ? <section className="rounded-2xl border border-border bg-card p-5">
      <button onClick={()=>{setActiveId(null);setAnswer(null);}} className="mb-4 text-sm font-bold text-muted-foreground">← Back to {tab}</button>
      <p className="text-xs font-black uppercase tracking-widest text-primary">{active.group} · {active.stage}</p>
      <h3 className="mt-2 text-2xl font-black">{active.title}</h3>
      <p className="mt-3 leading-relaxed text-muted-foreground">{active.body}</p>
      {tab==="puzzles" && <>
        <div className="mt-5 rounded-xl border border-primary/25 bg-primary/5 p-4"><p className="text-xs font-black uppercase tracking-widest text-primary">Puzzle question</p><p className="mt-2 font-bold">{active.prompt}</p></div>
        <div className="mt-3 grid gap-2">{active.choices.map((choice,index)=><button key={choice} disabled={answer!==null} onClick={()=>{setAnswer(choice);if(choice===active.answer)complete(active.id);}} className={`rounded-xl border p-3 text-left text-sm font-semibold ${answer===choice?(choice===active.answer?"border-emerald-500 bg-emerald-500/10":"border-destructive bg-destructive/10"):"border-border bg-secondary hover:border-primary"}`}>{String.fromCharCode(65+index)}. {choice}</button>)}</div>
        {answer!==null && <div className="mt-4 rounded-xl bg-secondary p-4"><p className={`font-black ${answer===active.answer?"text-emerald-600":"text-destructive"}`}>{answer===active.answer?"Correct!":"Not quite — review the idea."}</p><p className="mt-1 text-sm text-muted-foreground">{active.explanation}</p><button onClick={()=>{setAnswer(null);setActiveId(null);}} className="mt-3 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">Continue</button></div>}
      </>}
      {tab==="lessons" && <><div className="mt-4 rounded-xl bg-secondary p-4"><div className="flex items-center gap-2 font-bold"><Lightbulb className="h-4 w-4 text-primary"/> Key takeaway</div><p className="mt-2 text-sm text-muted-foreground">{active.explanation}</p></div><button onClick={()=>{complete(active.id);setActiveId(null);}} disabled={completedLessons.includes(active.id)} className="mt-4 w-full rounded-xl bg-primary px-4 py-3 font-black text-primary-foreground disabled:opacity-50">{completedLessons.includes(active.id)?"Completed":"Mark lesson complete"}</button></>}
    </section> : <div className="space-y-4">
      {Array.from(new Set(items.map(item=>item.group))).map(group=><section key={group} className="rounded-2xl border border-border bg-card p-4"><h3 className="mb-3 font-black">{group}</h3><div className="grid gap-2 sm:grid-cols-2">{items.filter(item=>item.group===group).map(item=><button key={item.id} onClick={()=>{setActiveId(item.id);setAnswer(null);}} className="flex items-center gap-3 rounded-xl border border-border bg-secondary/60 p-3 text-left hover:border-primary"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">{progress.includes(item.id)?<CheckCircle2 className="h-5 w-5"/>:tab==="lessons"?<BookOpen className="h-5 w-5"/>:<Puzzle className="h-5 w-5"/>}</span><span className="min-w-0 flex-1"><span className="block text-sm font-bold">{item.title}</span><span className="block text-xs text-muted-foreground">{item.stage}</span></span><span className="text-xs font-bold text-muted-foreground">{progress.includes(item.id)?"Done":"Open"}</span></button>)}</div></section>)}
    </div>}
    <button onClick={()=>{if(tab==="lessons"){setCompletedLessons([]);localStorage.removeItem(LESSON_KEY);}else{setSolvedPuzzles([]);localStorage.removeItem(PUZZLE_KEY);}}} className="inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground"><RotateCcw className="h-3.5 w-3.5"/> Reset {tab} progress</button>
  </div>;
}

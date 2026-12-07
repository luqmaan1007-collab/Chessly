import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";

const root = new URL("../src/data/", import.meta.url);
const lessons = JSON.parse(readFileSync(new URL("chessly-lessons.json", root), "utf8"));
const puzzles = JSON.parse(readFileSync(new URL("chessly-puzzles.json", root), "utf8"));

assert.equal(lessons.length, 164, "Expected exactly 164 lessons");
assert.equal(new Set(lessons.map((item) => item.id)).size, 164, "Lesson IDs must be unique");
assert.equal(new Set(lessons.map((item) => item.title)).size, 164, "Lesson titles must be unique");
assert.equal(new Set(lessons.map((item) => item.fen)).size, 164, "Lesson board positions must be unique");
for (const field of ["body", "task", "example"]) {
  assert.equal(new Set(lessons.map((item) => item[field])).size, 164, `Lesson ${field} content must be unique`);
}
assert.ok(lessons.every((item) => item.fen && item.solution?.length), "Every lesson needs a board and a playable line");
assert.equal(puzzles.length, 164, "Expected exactly 164 puzzles");
assert.equal(new Set(puzzles.map((item) => item.id)).size, 164, "Puzzle IDs must be unique");
assert.equal(new Set(puzzles.map((item) => item.title)).size, 164, "Puzzle titles must be unique");
assert.equal(new Set(puzzles.map((item) => item.fen)).size, 164, "Puzzle positions must be unique");
assert.equal(new Set(puzzles.map((item) => item.moves)).size, 164, "Puzzle solutions must be unique");
const lessonFens = new Set(lessons.map((item) => item.fen));
assert.ok(puzzles.every((item) => !lessonFens.has(item.fen)), "Puzzle positions must not be reused as lesson positions");

function playUci(chess, uci) {
  if (!uci || uci.length < 4) return null;
  try {
    return chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4] || "q",
    });
  } catch {
    return null;
  }
}

for (const lesson of lessons) {
  const chess = new Chess(lesson.fen);
  if (lesson.setup) {
    assert.ok(playUci(chess, lesson.setup), `Illegal setup move ${lesson.setup} in lesson ${lesson.id}`);
  }
  for (const [index, uci] of lesson.solution.entries()) {
    assert.ok(playUci(chess, uci), `Illegal move ${uci} at ply ${index + 1} in lesson ${lesson.id}`);
  }
}

for (const puzzle of puzzles) {
  const chess = new Chess(puzzle.fen);
  const moves = puzzle.moves.trim().split(/\s+/);
  assert.ok(moves.length >= 2, `Puzzle ${puzzle.id} must have a setup move and solution`);
  for (const [index, uci] of moves.entries()) {
    assert.ok(playUci(chess, uci), `Illegal move ${uci} at ply ${index + 1} in puzzle ${puzzle.id}`);
  }
}

const skewer = lessons.find((item) => item.id === "lesson-001");
assert.equal(skewer?.title, "Bishop skewer: force the king off the diagonal");
assert.deepEqual(skewer?.solution, ["a6b7", "f3e2", "b7g2"], "The bishop skewer must check first, then legally capture the rook");
console.log("Chessly study data verified: 164 distinct playable lessons, 164 separate puzzles, and the bishop skewer line is legal.");

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";

const root = new URL("../src/data/", import.meta.url);
const lessons = JSON.parse(readFileSync(new URL("chessly-lessons.json", root), "utf8"));
const puzzles = JSON.parse(readFileSync(new URL("chessly-puzzles.json", root), "utf8"));

assert.equal(lessons.length, 164, "Expected exactly 164 lessons");
assert.equal(new Set(lessons.map((item) => item.id)).size, 164, "Lesson IDs must be unique");
assert.equal(new Set(lessons.map((item) => item.title)).size, 164, "Lesson topics must be unique");
for (const field of ["body", "task", "example"]) {
  assert.equal(new Set(lessons.map((item) => item[field])).size, 164, `Lesson ${field} content must be unique`);
}
assert.ok(lessons.every((item) => !/(understand the idea|recognize the pattern|calculate the continuation|practical decision)$/i.test(item.title)), "Lessons must not be four repeated stages of the same topic");
assert.equal(puzzles.length, 164, "Expected exactly 164 puzzles");
assert.equal(new Set(puzzles.map((item) => item.id)).size, 164, "Puzzle IDs must be unique");
assert.equal(new Set(puzzles.map((item) => item.fen)).size, 164, "Puzzle positions must be unique");
assert.equal(new Set(puzzles.map((item) => item.moves)).size, 164, "Puzzle solutions must be unique");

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

for (const puzzle of puzzles) {
  const chess = new Chess(puzzle.fen);
  const moves = puzzle.moves.trim().split(/\s+/);
  assert.ok(moves.length >= 2, `Puzzle ${puzzle.id} must have a setup move and solution`);
  for (const [index, uci] of moves.entries()) {
    assert.ok(playUci(chess, uci), `Illegal move ${uci} at ply ${index + 1} in puzzle ${puzzle.id}`);
  }
}

console.log("Chessly study data verified: 164 distinct lessons and 164 unique legal puzzle positions and solutions.");

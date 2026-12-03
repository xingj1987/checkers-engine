"use strict";
const assert = require("node:assert");
const C = require("../engine.js");

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("  ok -", name);
}

function emptyBoard() { return new Array(32).fill(C.EMPTY); }
function sq(r, c) { return C.indexOf(r, c); }

console.log("Rules tests");

test("initial position: Black has 7 legal moves", () => {
  const b = C.initialBoard();
  assert.strictEqual(C.legalMoves(b, C.BLACK).length, 7);
  assert.strictEqual(C.legalMoves(b, C.WHITE).length, 7);
});

test("quiet move advances one diagonal square", () => {
  const b = C.initialBoard();
  const moves = C.legalMoves(b, C.BLACK);
  const m = moves.find((x) => x.path[0] === sq(2, 1));
  assert.ok(m);
  const nb = C.applyMove(b, m);
  assert.strictEqual(nb[sq(2, 1)], C.EMPTY);
  assert.strictEqual(nb[m.path[1]], C.BLACK_MAN);
});

test("mandatory capture: quiet moves are excluded when a capture exists", () => {
  const b = emptyBoard();
  b[sq(2, 1)] = C.BLACK_MAN; // can capture
  b[sq(3, 2)] = C.WHITE_MAN;
  b[sq(2, 5)] = C.BLACK_MAN; // could move quietly
  const moves = C.legalMoves(b, C.BLACK);
  assert.ok(moves.length >= 1);
  assert.ok(moves.every((m) => m.captures.length > 0), "only captures allowed");
});

test("single capture removes the jumped piece", () => {
  const b = emptyBoard();
  b[sq(2, 1)] = C.BLACK_MAN;
  b[sq(3, 2)] = C.WHITE_MAN;
  const moves = C.legalMoves(b, C.BLACK);
  assert.strictEqual(moves.length, 1);
  const nb = C.applyMove(b, moves[0]);
  assert.strictEqual(nb[sq(3, 2)], C.EMPTY);
  assert.strictEqual(nb[sq(4, 3)], C.BLACK_MAN);
});

test("multi-jump: chained captures are one move and mandatory", () => {
  const b = emptyBoard();
  b[sq(1, 0)] = C.BLACK_MAN;
  b[sq(2, 1)] = C.WHITE_MAN;
  b[sq(4, 3)] = C.WHITE_MAN;
  const moves = C.legalMoves(b, C.BLACK);
  assert.strictEqual(moves.length, 1, "only the double jump");
  assert.strictEqual(moves[0].captures.length, 2);
  assert.strictEqual(moves[0].path.length, 3);
  const nb = C.applyMove(b, moves[0]);
  assert.strictEqual(nb[sq(5, 4)], C.BLACK_MAN);
  assert.strictEqual(nb[sq(2, 1)], C.EMPTY);
  assert.strictEqual(nb[sq(4, 3)], C.EMPTY);
});

test("men cannot capture backwards (English draughts)", () => {
  const b = emptyBoard();
  b[sq(4, 3)] = C.BLACK_MAN;
  b[sq(3, 2)] = C.WHITE_MAN; // behind the black man
  const moves = C.legalMoves(b, C.BLACK);
  assert.ok(moves.every((m) => m.captures.length === 0));
});

test("king moves and captures in all diagonal directions", () => {
  const b = emptyBoard();
  b[sq(4, 3)] = C.BLACK_KING;
  b[sq(3, 2)] = C.WHITE_MAN;
  const moves = C.legalMoves(b, C.BLACK);
  assert.ok(moves.some((m) => m.captures.length === 1 && m.path[1] === sq(2, 1)));
});

test("crowning: man reaching the far rank becomes a king", () => {
  const b = emptyBoard();
  b[sq(6, 1)] = C.BLACK_MAN;
  const moves = C.legalMoves(b, C.BLACK);
  const m = moves.find((x) => C.rowOf(x.path[1]) === 7);
  assert.ok(m);
  const nb = C.applyMove(b, m);
  assert.strictEqual(nb[m.path[1]], C.BLACK_KING);
});

test("crowning during a jump ends the turn (no continued king jump)", () => {
  const b = emptyBoard();
  b[sq(5, 2)] = C.BLACK_MAN;
  b[sq(6, 3)] = C.WHITE_MAN; // jump lands on row 7 -> crowned
  b[sq(6, 5)] = C.WHITE_MAN; // would be capturable by a fresh king going back
  const moves = C.legalMoves(b, C.BLACK);
  assert.strictEqual(moves.length, 1);
  assert.strictEqual(moves[0].captures.length, 1, "jump stops at crowning");
  const nb = C.applyMove(b, moves[0]);
  assert.strictEqual(nb[sq(7, 4)], C.BLACK_KING);
  assert.strictEqual(nb[sq(6, 5)], C.WHITE_MAN, "second white piece survives");
});

test("win by capturing all opposing pieces", () => {
  const b = emptyBoard();
  b[sq(2, 1)] = C.BLACK_MAN;
  b[sq(3, 2)] = C.WHITE_MAN;
  const nb = C.applyMove(b, C.legalMoves(b, C.BLACK)[0]);
  assert.strictEqual(C.winner(nb, C.WHITE), C.BLACK);
});

test("win by blocking: side to move with no legal moves loses", () => {
  const b = emptyBoard();
  // White man on row 0 corner area fully blocked by black pieces.
  b[sq(1, 0)] = C.WHITE_MAN;
  b[sq(0, 1)] = C.BLACK_MAN;
  // White to move: forward is row 0; (0,1) occupied, capture landing off-board.
  assert.strictEqual(C.legalMoves(b, C.WHITE).length, 0);
  assert.strictEqual(C.winner(b, C.WHITE), C.BLACK);
});

test("no winner in the initial position", () => {
  assert.strictEqual(C.winner(C.initialBoard(), C.BLACK), 0);
});

test("legalMovesFor respects mandatory capture for other pieces", () => {
  const b = emptyBoard();
  b[sq(2, 1)] = C.BLACK_MAN;
  b[sq(3, 2)] = C.WHITE_MAN;
  b[sq(2, 5)] = C.BLACK_MAN;
  assert.strictEqual(C.legalMovesFor(b, C.BLACK, sq(2, 5)).length, 0);
  assert.strictEqual(C.legalMovesFor(b, C.BLACK, sq(2, 1)).length, 1);
});

console.log("Engine tests");

test("engine finds the winning capture", () => {
  const b = emptyBoard();
  b[sq(2, 1)] = C.BLACK_MAN;
  b[sq(3, 2)] = C.WHITE_MAN; // last white piece
  const res = C.findBestMove(b, C.BLACK, { maxDepth: 4, timeMs: 500 });
  assert.ok(res);
  assert.strictEqual(res.move.captures.length, 1);
});

test("engine takes a free piece instead of ignoring it", () => {
  const b = emptyBoard();
  b[sq(3, 0)] = C.BLACK_MAN;
  b[sq(4, 1)] = C.WHITE_MAN;
  b[sq(0, 7)] = C.WHITE_MAN;
  const res = C.findBestMove(b, C.BLACK, { maxDepth: 3, timeMs: 500 });
  assert.ok(res.move.captures.length >= 1);
});

test("engine avoids hanging its piece when a safe move exists", () => {
  // Black man at (3,2). Moving to (4,1) or (4,3)... set up: white at (5,4)
  // would capture a black piece landing on (4,3); (4,1) is safe.
  const b = emptyBoard();
  b[sq(3, 2)] = C.BLACK_MAN;
  b[sq(5, 4)] = C.WHITE_MAN;
  b[sq(0, 1)] = C.WHITE_MAN;
  const res = C.findBestMove(b, C.BLACK, { maxDepth: 4, timeMs: 500 });
  assert.strictEqual(res.move.path[1], sq(4, 1), "engine should choose the safe square");
});

test("findBestMove returns null when no moves exist", () => {
  const b = emptyBoard();
  b[sq(1, 0)] = C.WHITE_MAN;
  b[sq(0, 1)] = C.BLACK_MAN;
  assert.strictEqual(C.findBestMove(b, C.WHITE, { maxDepth: 2, timeMs: 100 }), null);
});

console.log(`\nAll ${passed} tests passed.`);

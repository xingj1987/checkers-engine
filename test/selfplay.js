"use strict";
const C = require("../engine.js");

function randomMove(board, color) {
  const moves = C.legalMoves(board, color);
  return moves[Math.floor(Math.random() * moves.length)];
}

function playGame(engineColor, depth, timeMs, maxPlies) {
  let board = C.initialBoard();
  let turn = C.BLACK;
  let plies = 0;
  let quietStreak = 0;
  while (plies < maxPlies) {
    const w = C.winner(board, turn);
    if (w !== 0) return w;
    let move;
    if (turn === engineColor) {
      const res = C.findBestMove(board, turn, { maxDepth: depth, timeMs });
      move = res.move;
    } else {
      move = randomMove(board, turn);
    }
    quietStreak = move.captures.length ? 0 : quietStreak + 1;
    board = C.applyMove(board, move);
    turn = -turn;
    plies++;
    if (quietStreak >= 80) return 0; // draw by no-progress
  }
  return 0;
}

const GAMES = 20;
const DEPTH = 6;
const TIME_MS = 300;

let engineWins = 0, randomWins = 0, draws = 0;
const started = Date.now();
for (let g = 0; g < GAMES; g++) {
  const engineColor = g % 2 === 0 ? C.BLACK : C.WHITE;
  const result = playGame(engineColor, DEPTH, TIME_MS, 400);
  if (result === engineColor) engineWins++;
  else if (result === 0) draws++;
  else randomWins++;
  console.log(`game ${g + 1}: engine as ${engineColor === C.BLACK ? "Black" : "White"} -> ${result === engineColor ? "engine win" : result === 0 ? "draw" : "random win"}`);
}
const secs = ((Date.now() - started) / 1000).toFixed(1);
console.log(`\nEngine (depth ${DEPTH}) vs random mover, ${GAMES} games in ${secs}s`);
console.log(`Engine wins: ${engineWins}  Draws: ${draws}  Random wins: ${randomWins}`);
console.log(`Engine win rate: ${((engineWins / GAMES) * 100).toFixed(0)}% (score rate ${(((engineWins + draws / 2) / GAMES) * 100).toFixed(0)}%)`);

if (engineWins < GAMES * 0.8) {
  console.error("FAIL: engine win rate below 80% against random play");
  process.exit(1);
}
console.log("PASS");

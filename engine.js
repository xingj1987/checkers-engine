/**
 * Checkers (English draughts) engine.
 *
 * Rules implemented (standard 8x8 English/American checkers):
 *  - Men move one square diagonally forward; kings move one square
 *    diagonally in any direction (no flying kings).
 *  - Captures are mandatory: if any capture exists, only captures are legal.
 *  - Multi-jumps: after a capture, the same piece must continue jumping
 *    while captures remain available to it.
 *  - A man reaching the far rank is crowned king and the turn ends
 *    (even mid-jump, per standard rules).
 *  - A player with no pieces or no legal moves loses.
 *
 * Search: negamax with alpha-beta pruning, iterative deepening under a
 * time budget, capture-first move ordering, and a transposition table.
 *
 * This file is environment-agnostic: it works in Node (CommonJS) and in
 * the browser (window.Checkers).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.Checkers = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Square encoding: only the 32 dark squares are used.
  // Board index 0..31 maps to (row, col) with row 0 at the top (Black side).
  // Dark squares are those where (row + col) is odd.
  var EMPTY = 0;
  var BLACK_MAN = 1;
  var BLACK_KING = 2;
  var WHITE_MAN = -1;
  var WHITE_KING = -2;

  var BLACK = 1; // moves toward increasing row (down the board)
  var WHITE = -1; // moves toward decreasing row (up the board)

  function rowOf(i) { return Math.floor(i / 4); }
  function colOf(i) {
    var r = rowOf(i);
    return (i % 4) * 2 + (r % 2 === 0 ? 1 : 0);
  }
  function indexOf(r, c) {
    if (r < 0 || r > 7 || c < 0 || c > 7) return -1;
    if ((r + c) % 2 === 0) return -1; // light square, unused
    return r * 4 + Math.floor(c / 2);
  }
  function colorOf(piece) {
    if (piece === BLACK_MAN || piece === BLACK_KING) return BLACK;
    if (piece === WHITE_MAN || piece === WHITE_KING) return WHITE;
    return 0;
  }
  function isKing(piece) { return piece === BLACK_KING || piece === WHITE_KING; }

  function initialBoard() {
    var b = new Array(32).fill(EMPTY);
    for (var i = 0; i < 12; i++) b[i] = BLACK_MAN;
    for (var j = 20; j < 32; j++) b[j] = WHITE_MAN;
    return b;
  }

  function createGame() {
    return { board: initialBoard(), turn: BLACK, history: [] };
  }

  // Directions as [dRow, dCol].
  var DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

  function dirsFor(piece) {
    if (isKing(piece)) return DIRS;
    // Men move/capture forward only (English draughts: men capture forward).
    return colorOf(piece) === BLACK ? [[1, -1], [1, 1]] : [[-1, -1], [-1, 1]];
  }

  /**
   * Generate all capture sequences starting from square `start` on `board`
   * for the piece there. Returns an array of moves; each move is
   * { path: [start, ..., end], captures: [sq, ...] }.
   * Only maximal sequences are returned (multi-jump is mandatory).
   */
  function capturesFrom(board, start) {
    var piece = board[start];
    var color = colorOf(piece);
    var results = [];

    function extend(bd, pos, path, captures, crowned) {
      var extended = false;
      var r = rowOf(pos), c = colOf(pos);
      var dirs = dirsFor(bd[pos]);
      for (var d = 0; d < dirs.length; d++) {
        var mid = indexOf(r + dirs[d][0], c + dirs[d][1]);
        var land = indexOf(r + dirs[d][0] * 2, c + dirs[d][1] * 2);
        if (mid < 0 || land < 0) continue;
        var midPiece = bd[mid];
        if (midPiece === EMPTY || colorOf(midPiece) === color) continue;
        if (bd[land] !== EMPTY) continue;

        extended = true;
        var nb = bd.slice();
        nb[pos] = EMPTY;
        nb[mid] = EMPTY;
        var newPiece = bd[pos];
        var nowCrowned = crowned;
        if (!isKing(newPiece)) {
          var landRow = rowOf(land);
          if ((color === BLACK && landRow === 7) || (color === WHITE && landRow === 0)) {
            newPiece = color === BLACK ? BLACK_KING : WHITE_KING;
            nowCrowned = true; // crowning ends the turn immediately
          }
        }
        nb[land] = newPiece;
        var nPath = path.concat([land]);
        var nCaps = captures.concat([mid]);
        if (nowCrowned) {
          results.push({ path: nPath, captures: nCaps });
        } else {
          extend(nb, land, nPath, nCaps, false);
        }
      }
      if (!extended && captures.length > 0) {
        results.push({ path: path, captures: captures });
      }
    }

    extend(board, start, [start], [], false);
    return results;
  }

  function quietMovesFrom(board, start) {
    var piece = board[start];
    var moves = [];
    var r = rowOf(start), c = colOf(start);
    var dirs = dirsFor(piece);
    for (var d = 0; d < dirs.length; d++) {
      var to = indexOf(r + dirs[d][0], c + dirs[d][1]);
      if (to >= 0 && board[to] === EMPTY) {
        moves.push({ path: [start, to], captures: [] });
      }
    }
    return moves;
  }

  /**
   * All legal moves for `color`. Captures are mandatory: if any capture
   * exists anywhere, quiet moves are excluded.
   */
  function legalMoves(board, color) {
    var captures = [];
    var quiets = [];
    for (var i = 0; i < 32; i++) {
      if (colorOf(board[i]) !== color) continue;
      var caps = capturesFrom(board, i);
      if (caps.length) captures = captures.concat(caps);
      else quiets = quiets.concat(quietMovesFrom(board, i));
    }
    return captures.length ? captures : quiets;
  }

  /** Legal moves for the piece on `square` (respecting mandatory capture). */
  function legalMovesFor(board, color, square) {
    if (colorOf(board[square]) !== color) return [];
    var all = legalMoves(board, color);
    return all.filter(function (m) { return m.path[0] === square; });
  }

  function applyMove(board, move) {
    var nb = board.slice();
    var from = move.path[0];
    var to = move.path[move.path.length - 1];
    var piece = nb[from];
    nb[from] = EMPTY;
    for (var i = 0; i < move.captures.length; i++) nb[move.captures[i]] = EMPTY;
    if (!isKing(piece)) {
      var r = rowOf(to);
      if ((colorOf(piece) === BLACK && r === 7) || (colorOf(piece) === WHITE && r === 0)) {
        piece = colorOf(piece) === BLACK ? BLACK_KING : WHITE_KING;
      }
    }
    nb[to] = piece;
    return nb;
  }

  /** Returns BLACK/WHITE if that side has won, else 0. Side to move loses if stuck. */
  function winner(board, sideToMove) {
    var black = 0, white = 0;
    for (var i = 0; i < 32; i++) {
      if (colorOf(board[i]) === BLACK) black++;
      else if (colorOf(board[i]) === WHITE) white++;
    }
    if (black === 0) return WHITE;
    if (white === 0) return BLACK;
    if (legalMoves(board, sideToMove).length === 0) return -sideToMove;
    return 0;
  }

  // ---- Evaluation -------------------------------------------------------
  // Positional bonuses from Black's perspective; mirrored for White.
  // Indexed by square 0..31. Rewards advancement, center control, and
  // keeping the back rank guarded early.
  var MAN_TABLE = [
    4, 4, 4, 4, // row 0 (Black back rank: guard bonus)
    2, 3, 3, 2,
    2, 6, 6, 2,
    3, 8, 8, 3,
    4, 10, 10, 4,
    6, 12, 12, 6,
    10, 16, 16, 10,
    0, 0, 0, 0 // row 7 (crowning row; men never stay here)
  ];
  var KING_TABLE = [
    2, 2, 2, 2,
    2, 4, 4, 2,
    2, 6, 6, 2,
    2, 6, 6, 2,
    2, 6, 6, 2,
    2, 6, 6, 2,
    2, 4, 4, 2,
    2, 2, 2, 2
  ];
  var MAN_VALUE = 100;
  var KING_VALUE = 300;
  var MOBILITY_WEIGHT = 2;

  function evaluate(board) {
    var score = 0;
    var i, piece;
    for (i = 0; i < 32; i++) {
      piece = board[i];
      if (piece === EMPTY) continue;
      var mirror = 31 - i; // 180-degree mirror for White's table lookup
      if (piece === BLACK_MAN) score += MAN_VALUE + MAN_TABLE[i];
      else if (piece === BLACK_KING) score += KING_VALUE + KING_TABLE[i];
      else if (piece === WHITE_MAN) score -= MAN_VALUE + MAN_TABLE[mirror];
      else if (piece === WHITE_KING) score -= KING_VALUE + KING_TABLE[mirror];
    }
    score += MOBILITY_WEIGHT * (legalMoves(board, BLACK).length - legalMoves(board, WHITE).length);
    return score; // positive favors Black
  }

  // ---- Search -----------------------------------------------------------
  var MATE = 100000;

  function orderMoves(moves) {
    // Captures first (longer capture chains earlier) for better pruning.
    return moves.sort(function (a, b) { return b.captures.length - a.captures.length; });
  }

  function negamax(board, color, depth, alpha, beta, tt, deadline) {
    if (Date.now() > deadline) throw "timeout";
    var w = winner(board, color);
    if (w !== 0) return w === color ? MATE + depth : -MATE - depth;
    if (depth === 0) return color * evaluate(board);

    var key = null;
    if (tt) {
      key = color + "|" + board.join(",");
      var hit = tt.get(key);
      if (hit && hit.depth >= depth) return hit.value;
    }

    var moves = orderMoves(legalMoves(board, color));
    var best = -Infinity;
    for (var i = 0; i < moves.length; i++) {
      var nb = applyMove(board, moves[i]);
      var val = -negamax(nb, -color, depth - 1, -beta, -alpha, tt, deadline);
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    if (tt && key) tt.set(key, { depth: depth, value: best });
    return best;
  }

  /**
   * Find the best move for `color`.
   * options: { maxDepth = 8, timeMs = 1000 }
   * Returns { move, score, depth, nodes } or null if no legal move.
   */
  function findBestMove(board, color, options) {
    options = options || {};
    var maxDepth = options.maxDepth || 8;
    var timeMs = options.timeMs == null ? 1000 : options.timeMs;
    var moves = orderMoves(legalMoves(board, color));
    if (!moves.length) return null;
    if (moves.length === 1) return { move: moves[0], score: 0, depth: 0, nodes: 1 };

    var deadline = Date.now() + timeMs;
    var tt = new Map();
    var bestMove = moves[0];
    var bestScore = -Infinity;
    var reachedDepth = 0;

    for (var depth = 1; depth <= maxDepth; depth++) {
      var alpha = -Infinity;
      var curBest = null;
      var curScore = -Infinity;
      try {
        for (var i = 0; i < moves.length; i++) {
          var nb = applyMove(board, moves[i]);
          var val = -negamax(nb, -color, depth - 1, -Infinity, -alpha, tt, deadline);
          if (val > curScore) { curScore = val; curBest = moves[i]; }
          if (val > alpha) alpha = val;
        }
      } catch (e) {
        if (e !== "timeout") throw e;
        break; // keep the result from the last completed depth
      }
      bestMove = curBest;
      bestScore = curScore;
      reachedDepth = depth;
      // Reorder so the best move is searched first next iteration.
      moves = [bestMove].concat(moves.filter(function (m) { return m !== bestMove; }));
      if (bestScore > MATE - 1000) break; // forced win found
    }
    return { move: bestMove, score: bestScore, depth: reachedDepth, nodes: tt.size };
  }

  function moveToString(move) {
    // Standard notation: squares numbered 1..32 from Black's side.
    var sep = move.captures.length ? "x" : "-";
    return move.path.map(function (s) { return s + 1; }).join(sep);
  }

  function boardToString(board) {
    var out = "";
    for (var r = 0; r < 8; r++) {
      for (var c = 0; c < 8; c++) {
        var idx = indexOf(r, c);
        if (idx < 0) { out += " ."; continue; }
        var p = board[idx];
        out += " " + (p === BLACK_MAN ? "b" : p === BLACK_KING ? "B" : p === WHITE_MAN ? "w" : p === WHITE_KING ? "W" : "-");
      }
      out += "\n";
    }
    return out;
  }

  return {
    EMPTY: EMPTY,
    BLACK_MAN: BLACK_MAN, BLACK_KING: BLACK_KING,
    WHITE_MAN: WHITE_MAN, WHITE_KING: WHITE_KING,
    BLACK: BLACK, WHITE: WHITE,
    rowOf: rowOf, colOf: colOf, indexOf: indexOf,
    colorOf: colorOf, isKing: isKing,
    initialBoard: initialBoard, createGame: createGame,
    legalMoves: legalMoves, legalMovesFor: legalMovesFor,
    applyMove: applyMove, winner: winner,
    evaluate: evaluate, findBestMove: findBestMove,
    moveToString: moveToString, boardToString: boardToString
  };
});

# Build Log — Checkers Engine (make.fun bounty)

Summary of the AI-agent build session for the make.fun bounty
**"Build a checkers engine"** ($250, deadline 2026-12-11). Built 2026-12-03
by Muse (voy) working for jun.

## Brief

Build a complete checkers engine with:

- Full English-draughts rules: mandatory captures, multi-jumps, kinging
- Alpha-beta search with positional evaluation and adjustable difficulty
- A playable web UI (move highlighting, undo, human-vs-AI, two-player)
- Node tests for rules and engine strength

## Design decisions

1. **32-square board encoding.** Only dark squares are stored (indices
   0–31), pieces as `±1`/`±2`. Square ↔ (row, col) conversion is O(1) and
   the board serializes directly into a transposition-table key.
2. **Maximal capture chains as single moves.** Capture generation is
   recursive and returns only complete jump sequences. Mandatory capture
   and mandatory multi-jump then need no special casing anywhere else:
   `legalMoves` simply returns captures if any exist.
3. **Crowning ends the turn.** When a man jumps onto the far rank it is
   crowned and the sequence stops, per standard rules — covered by a
   dedicated test because it is the easiest rule to get wrong.
4. **Negamax + alpha-beta + iterative deepening.** A time budget caps each
   search; the best move from the last completed depth is kept, so the UI
   never blocks. Capture-first ordering and a transposition table keep
   depth 8–10 interactive.
5. **Evaluation**: material (man 100 / king 300), piece-square tables
   rewarding advancement and center control plus a back-rank guard bonus,
   and a small mobility term. Tables are mirrored (index `31 - i`) for White.
6. **Engine/UI separation.** `engine.js` has no DOM code and loads in both
   Node and the browser (UMD wrapper). `index.html` is pure presentation:
   it asks the engine for legal moves, renders highlights, and drives
   multi-jumps hop-by-hop by matching the clicked path against the
   engine's legal move list.

## Test results

All run on Node v24.22.1 against the submission build.

- `node test/rules.test.js` — **17/17 passed**, covering: initial move
  count, quiet moves, mandatory capture, single and double jumps, men not
  capturing backwards, king movement, crowning (quiet and mid-jump), win
  by capture, win by blocking, per-piece move filtering, and three
  tactical checks (takes the winning capture, takes a free piece, avoids
  hanging a piece).
- `node test/selfplay.js` — engine at depth 6 vs a random mover,
  20 games alternating colors: **20 wins, 0 draws, 0 losses (100%)**,
  12.6 s total.
- Difficulty ladder check (ad-hoc): depth 8 vs depth 2, 10 games
  alternating colors: **depth 8 won 10/10**, confirming the difficulty
  setting produces a real strength gradient.
- UI logic smoke test: replicated the browser's partial-path matching in
  Node on a double-jump position — after the first hop the UI correctly
  continues the jump; after the second hop it commits the move
  (`5x14x23`). Inline UI script and engine both pass `node --check`.

## How to run

- Play: open `index.html` in a browser (or `npx serve .`).
- Test: `npm test` and `npm run selfplay`.

## Submission status

Repository prepared locally and ready to push. GitHub push and the
make.fun submission (public repo link + this build log as the session
record) are pending the owner's confirmation to bind GitHub and wallet.

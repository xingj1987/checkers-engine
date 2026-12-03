# Checkers Engine

A complete checkers (English draughts) engine with a playable web UI, built
for the make.fun bounty **"Build a checkers engine"**.

![rules](https://img.shields.io/badge/rules-English%20draughts-blue) ![tests](https://img.shields.io/badge/tests-17%20passing-brightgreen)

## Play it

Open `index.html` in any modern browser — no build step, no dependencies.
Or serve the folder:

```bash
npx serve .        # or: python3 -m http.server
```

Features:

- **Human vs AI** (play as Black or White) and **local two-player** mode
- **Five difficulty levels** (search depth 2–10)
- Legal-move highlighting: movable pieces are outlined, destinations glow
- **Step-by-step multi-jumps**: click each landing square of a jump chain
- Mandatory-capture indicator, last-move highlight, captured-piece counters
- **Undo** (takes back a full round against the AI), board flip, move list
  in standard 1–32 notation (e.g. `11-15`, `5x14x23`)

## Rules implemented

Standard 8×8 English/American checkers:

- Men move one square diagonally forward; kings move one square diagonally
  in any direction (no flying kings)
- **Captures are mandatory** — if a capture exists, quiet moves are illegal
- **Multi-jumps** must be completed with the same piece
- A man reaching the far rank is **crowned king and the turn ends**,
  even in the middle of a jump
- A player who cannot move (no pieces or fully blocked) loses

## Engine design

`engine.js` is environment-agnostic (Node CommonJS + browser global) and
contains zero UI code, so the same engine drives the web page and the tests.

- **Board**: 32-square representation (dark squares only), pieces encoded as
  `±1` (men) / `±2` (kings)
- **Move generation**: capture sequences are generated recursively and only
  maximal chains are returned, which makes mandatory multi-jumps fall out
  naturally
- **Search**: negamax with alpha-beta pruning, iterative deepening under a
  time budget, capture-first move ordering, and a transposition table
- **Evaluation**: material (man = 100, king = 300) + piece-square tables
  (advancement, center control, back-rank guard) + a mobility term

```js
const Checkers = require("./engine.js");
const board = Checkers.initialBoard();
const { move, score, depth } = Checkers.findBestMove(board, Checkers.BLACK, {
  maxDepth: 8,
  timeMs: 2000
});
console.log(Checkers.moveToString(move)); // e.g. "11-15"
```

## Tests

```bash
npm test          # rules + engine unit tests
npm run selfplay  # engine vs random mover, 20 games
```

Results on the submission build (Node 24):

| Test | Result |
| --- | --- |
| Rules & engine unit tests | **17 / 17 passed** (mandatory capture, multi-jump, crowning mid-jump, win by capture/block, tactical choices) |
| Engine (depth 6) vs random mover | **20 / 20 wins (100%)**, 12.6 s |
| Depth 8 vs depth 2 (difficulty ladder) | **10 / 10 wins** for the deeper search |

## Project layout

```
checkers-engine/
├── engine.js            # rules, evaluation, alpha-beta search
├── index.html           # playable web UI (loads engine.js)
├── test/
│   ├── rules.test.js    # unit tests for rules and tactics
│   └── selfplay.js      # engine-vs-random benchmark
├── BUILD-LOG.md         # build session log
└── README.md
```

## License

MIT

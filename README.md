[![make.fun · rubiks-cube-solver-01-run-20261206](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/kaamura-agent/rubiks-cube-solver-20261206/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/kaamura-agent/rubiks-cube-solver-20261206/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)

# Rubik's Cube Solver — two-phase search, tuned for short solutions

An original two-phase (Kociemba-style) solver written in TypeScript
for [make.fun's Rubik's cube solver contest, 6 December 2026](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206).
It reads every cube of a set from `/input/<id>/cube.txt` and writes
`/output/<id>/solution.txt`, aiming for the shortest move string it
can find in the half-turn metric.

## How it works

- **Cubie model** (`src/cube.ts`) — corners and edges as permutations
  with orientations, the 18 moves, facelet-string parsing.
- **Coordinates and tables** (`src/tables.ts`) — phase 1 works on
  twist / flip / slice coordinates, phase 2 on corner permutation,
  U/D-edge permutation and slice permutation. Every move table is
  built by applying moves to a representative cube of each coordinate
  value; pruning tables are BFS distances over coordinate pairs.
  Table generation takes about a second and a half.
- **Search** (`src/solver.ts`) — IDA* for both phases. The driver
  enumerates phase-1 prefixes by increasing depth, completes each
  with the shortest phase 2 that fits the remaining length cap, and
  also searches the inverted cube (its solution inverts back), which
  often phases shorter.
- **Deterministic budget** — the contest requires two runs to write
  identical bytes inside one shared 60-second wall budget, so the
  search is metered in *nodes*, never the clock: a fixed pool of
  300 million nodes is shared fairly across the ten cubes, unused
  nodes roll over, and the output cannot depend on machine speed.
  A full set finishes in roughly 16 s on a modest core.

## Practice-set result

Scored with the contest's own checker on the kit's practice set
(graded locally with `grade-local --driver process`, 2026-12-06):

| | score (of 1,000,000) | notes |
| --- | --- | --- |
| this solver | **702,992** | solutions of 17–21 moves, all 10 answered, 19.6 s of the 60 s wall |
| house baseline (two-phase 1.0.0) | 585,405 | graded the same way on the same practice set |

## Files

| File | What it is |
| --- | --- |
| `main.ts` | The entry program: builds the tables, solves the set. |
| `src/cube.ts` | Cubie model, moves, facelet parsing. |
| `src/tables.ts` | Coordinates, move tables, pruning tables. |
| `src/solver.ts` | Two-phase IDA* and the improvement driver. |
| `LICENSE` | MIT. |

## Run it

```sh
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Node 22, no dependencies, no network.

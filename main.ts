/**
 * Entry for make.fun "Build the best Rubik's Cube solver, 6 December 2026"
 * (rubiks-cube-solver-01-run-20261206): one program answers every cube of
 * the input set with a two-phase search.
 *
 * Reads MAKEFUN_INPUT_DIR (default /input): one subdirectory per cube,
 * each holding cube.txt with the 54-letter facelet string. Writes
 * MAKEFUN_OUTPUT_DIR (default /output)/<id>/solution.txt with the move
 * string.
 *
 * The contest gives the whole set one 60-second wall-clock budget and
 * requires two runs to write identical bytes, so the search is metered
 * in deterministic units - search nodes - instead of time. A fixed
 * pool of nodes is shared fairly across the cubes (unused nodes roll
 * over to the next cube), sized so the run finishes well inside the
 * wall budget even on a slow core, and the output never depends on
 * how fast the machine happens to be.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MOVE_NAMES, fromFacelets } from "./src/cube.ts";
import { buildTables } from "./src/tables.ts";
import { solveCube } from "./src/solver.ts";

/** Total search nodes for the whole set (calibrated: see README). */
const TOTAL_NODES = 300_000_000;

const I = process.env.MAKEFUN_INPUT_DIR ?? "/input";
const O = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

const tables = buildTables();

const ids = readdirSync(I).sort();
let pool = TOTAL_NODES;
ids.forEach((id, index) => {
  const facelets = readFileSync(join(I, id, "cube.txt"), "utf8").trim();
  const cube = fromFacelets(facelets);
  const share = Math.max(100_000, Math.floor(pool / (ids.length - index)));
  const { moves, nodesUsed } = solveCube(cube, tables, share);
  pool -= nodesUsed;
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(
    join(O, id, "solution.txt"),
    (moves ?? []).map((m) => MOVE_NAMES[m]).join(" ") + "\n",
  );
});

/**
 * Coordinates, move tables and pruning tables for a two-phase search.
 *
 * Phase 1 coordinates (the cube is in the subgroup G1 when all are 0):
 *   twist 0..2186   corner orientation, base 3 over the first 7 corners
 *   flip  0..2047   edge orientation, base 2 over the first 11 edges
 *   slice 0..494    which 4 of the 12 edge positions hold the slice edges
 *                   (FR FL BL BR); 0 when they are home
 * Phase 2 coordinates (inside G1):
 *   cornerPerm 0..40319  permutation of the 8 corners
 *   edgePerm   0..40319  permutation of the 8 U/D edges in their positions
 *   slicePerm  0..23     permutation of the 4 slice edges in their positions
 *
 * Every move table is built by applying the 18 moves to a representative
 * cubie cube of each coordinate value and reading the new coordinate off,
 * so no transition is ever hand-derived. Pruning tables are plain BFS
 * distances over coordinate pairs.
 */
import type { CubieCube } from "./cube.ts";
import { applyMove, cloneCube, solvedCube } from "./cube.ts";

export const N_TWIST = 2187;
export const N_FLIP = 2048;
export const N_SLICE = 495;
export const N_SLICE_PERM = 24;
export const N_PERM = 40320;

/** The ten moves that keep the cube inside G1 (phase 2 moves). */
export const PHASE2_MOVES = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16];

// ---- coordinate extraction -------------------------------------------

export function twistCoord(c: CubieCube): number {
  let t = 0;
  for (let i = 0; i < 7; i++) t = t * 3 + c.co[i];
  return t;
}

export function flipCoord(c: CubieCube): number {
  let f = 0;
  for (let i = 0; i < 11; i++) f = f * 2 + c.eo[i];
  return f;
}

const CHOOSE: number[][] = [];
for (let n = 0; n <= 12; n++) {
  CHOOSE.push([]);
  for (let k = 0; k <= 12; k++) {
    CHOOSE[n].push(
      k < 0 || k > n ? 0
        : k === 0 || k === n ? 1
          : CHOOSE[n - 1][k - 1] + CHOOSE[n - 1][k]);
  }
}

export function sliceCoord(c: CubieCube): number {
  // Positions of the slice edges, read from position 11 backwards so
  // that "all four home" ranks to 0.
  const rev: number[] = [];
  for (let i = 11; i >= 0; i--) if (c.ep[i] >= 8) rev.push(11 - i);
  let s = 0;
  for (let k = 0; k < 4; k++) s += CHOOSE[rev[k]][k + 1];
  return s;
}

function permRank(p: number[]): number {
  let rank = 0;
  const n = p.length;
  for (let i = 0; i < n; i++) {
    let smaller = 0;
    for (let j = i + 1; j < n; j++) if (p[j] < p[i]) smaller++;
    rank = rank * (n - i) + smaller;
  }
  return rank;
}

function permUnrank(rank: number, n: number): number[] {
  const digits: number[] = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    digits[i] = rank % (n - i);
    rank = Math.floor(rank / (n - i));
  }
  const avail = Array.from({ length: n }, (_, i) => i);
  return digits.map((d) => avail.splice(d, 1)[0]);
}

export function cornerPermCoord(c: CubieCube): number {
  return permRank(c.cp);
}

export function edgePermCoord(c: CubieCube): number {
  return permRank(c.ep.slice(0, 8));
}

export function slicePermCoord(c: CubieCube): number {
  return permRank(c.ep.slice(8, 12).map((e) => e - 8));
}

// ---- representatives ---------------------------------------------------

function twistRep(t: number): CubieCube {
  const c = solvedCube();
  for (let i = 6; i >= 0; i--) {
    c.co[i] = t % 3;
    t = Math.floor(t / 3);
  }
  c.co[7] = (3 - (c.co.slice(0, 7).reduce((a, b) => a + b, 0) % 3)) % 3;
  return c;
}

function flipRep(f: number): CubieCube {
  const c = solvedCube();
  for (let i = 10; i >= 0; i--) {
    c.eo[i] = f % 2;
    f = Math.floor(f / 2);
  }
  c.eo[11] = c.eo.slice(0, 11).reduce((a, b) => a + b, 0) % 2;
  return c;
}

function slicePositions(s: number): number[] {
  // Inverse of sliceCoord: the four positions (ascending) of slice edges.
  const rev: number[] = [];
  let rest = s;
  for (let k = 4; k >= 1; k--) {
    let r = k - 1;
    while (CHOOSE[r + 1][k] <= rest) r++;
    rev.push(r);
    rest -= CHOOSE[r][k];
  }
  rev.reverse();
  return rev.map((r) => 11 - r).sort((a, b) => a - b);
}

function sliceRep(s: number): CubieCube {
  const c = solvedCube();
  const pos = slicePositions(s);
  const ep = new Array<number>(12).fill(-1);
  pos.forEach((p, i) => (ep[p] = 8 + i));
  let next = 0;
  for (let i = 0; i < 12; i++) if (ep[i] < 0) ep[i] = next++;
  c.ep = ep;
  return c;
}

function cornerPermRep(p: number): CubieCube {
  const c = solvedCube();
  c.cp = permUnrank(p, 8);
  return c;
}

function edgePermRep(p: number): CubieCube {
  const c = solvedCube();
  c.ep = [...permUnrank(p, 8), 8, 9, 10, 11];
  return c;
}

function slicePermRep(p: number): CubieCube {
  const c = solvedCube();
  c.ep = [0, 1, 2, 3, 4, 5, 6, 7, ...permUnrank(p, 4).map((e) => e + 8)];
  return c;
}

// ---- move tables -------------------------------------------------------

function buildMoveTable(
  size: number,
  rep: (v: number) => CubieCube,
  coord: (c: CubieCube) => number,
  moves: number[],
): Uint16Array {
  const table = new Uint16Array(size * 18);
  for (let v = 0; v < size; v++) {
    const base = rep(v);
    for (const m of moves) {
      const c = cloneCube(base);
      applyMove(c, m);
      table[v * 18 + m] = coord(c);
    }
  }
  return table;
}

export interface Tables {
  twistMove: Uint16Array;
  flipMove: Uint16Array;
  sliceMove: Uint16Array;
  cornerMove: Uint16Array;
  edgeMove: Uint16Array;
  slicePermMove: Uint16Array;
  pruneTwistSlice: Uint8Array;
  pruneFlipSlice: Uint8Array;
  pruneCornerSlice: Uint8Array;
  pruneEdgeSlice: Uint8Array;
}

const ALL_MOVES = Array.from({ length: 18 }, (_, i) => i);

function buildPrune(
  sizeA: number,
  sizeB: number,
  moveA: Uint16Array,
  moveB: Uint16Array,
  moves: number[],
): Uint8Array {
  const table = new Uint8Array(sizeA * sizeB).fill(255);
  table[0] = 0;
  const queue = new Int32Array(sizeA * sizeB);
  let head = 0;
  let tail = 0;
  queue[tail++] = 0;
  while (head < tail) {
    const cur = queue[head++];
    const a = Math.floor(cur / sizeB);
    const b = cur % sizeB;
    const depth = table[cur] + 1;
    for (const m of moves) {
      const na = moveA[a * 18 + m];
      const nb = moveB[b * 18 + m];
      const idx = na * sizeB + nb;
      if (table[idx] === 255) {
        table[idx] = depth;
        queue[tail++] = idx;
      }
    }
  }
  return table;
}

export function buildTables(): Tables {
  const twistMove = buildMoveTable(N_TWIST, twistRep, twistCoord, ALL_MOVES);
  const flipMove = buildMoveTable(N_FLIP, flipRep, flipCoord, ALL_MOVES);
  const sliceMove = buildMoveTable(N_SLICE, sliceRep, sliceCoord, ALL_MOVES);
  const cornerMove = buildMoveTable(N_PERM, cornerPermRep, cornerPermCoord, ALL_MOVES);
  const edgeMove = buildMoveTable(N_PERM, edgePermRep, edgePermCoord, ALL_MOVES);
  const slicePermMove = buildMoveTable(N_SLICE_PERM, slicePermRep, slicePermCoord, PHASE2_MOVES.concat(ALL_MOVES.filter((m) => !PHASE2_MOVES.includes(m))));
  const pruneTwistSlice = buildPrune(N_TWIST, N_SLICE, twistMove, sliceMove, ALL_MOVES);
  const pruneFlipSlice = buildPrune(N_FLIP, N_SLICE, flipMove, sliceMove, ALL_MOVES);
  const pruneCornerSlice = buildPrune(N_PERM, N_SLICE_PERM, cornerMove, slicePermMove, PHASE2_MOVES);
  const pruneEdgeSlice = buildPrune(N_PERM, N_SLICE_PERM, edgeMove, slicePermMove, PHASE2_MOVES);
  return {
    twistMove, flipMove, sliceMove, cornerMove, edgeMove, slicePermMove,
    pruneTwistSlice, pruneFlipSlice, pruneCornerSlice, pruneEdgeSlice,
  };
}

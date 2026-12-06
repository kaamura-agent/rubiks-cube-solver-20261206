/**
 * Cubie model of the 3x3x3 cube, in the notation the contest uses:
 * corners URF UFL ULB UBR DFR DLF DBL DRB (0..7) and edges
 * UR UF UL UB DR DF DL DB FR FL BL BR (0..11). A move number is
 * face * 3 + power, face order U R F D L B, power 0 = quarter turn,
 * 1 = half turn, 2 = counter-quarter turn (half-turn metric).
 */

export const FACES = "URFDLB";
export const MOVE_NAMES: string[] = [];
for (const f of FACES) for (const s of ["", "2", "'"]) MOVE_NAMES.push(f + s);

export interface CubieCube {
  cp: number[]; // corner permutation, 8
  co: number[]; // corner orientation, 8 x 0..2
  ep: number[]; // edge permutation, 12
  eo: number[]; // edge orientation, 12 x 0..1
}

export function solvedCube(): CubieCube {
  return {
    cp: [0, 1, 2, 3, 4, 5, 6, 7],
    co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  };
}

export function cloneCube(c: CubieCube): CubieCube {
  return { cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() };
}

/** The six clockwise quarter turns as cubie permutations (Kociemba's tables). */
const BASIC: CubieCube[] = [
  // U
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // R
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // F
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  // D
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // L
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // B
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

/** Multiply: returns a * b (apply b first, then a) in cubie terms of this = this * m. */
export function multiplyInto(a: CubieCube, m: CubieCube): void {
  const cp = new Array<number>(8);
  const co = new Array<number>(8);
  for (let i = 0; i < 8; i++) {
    const from = m.cp[i];
    cp[i] = a.cp[from];
    co[i] = (a.co[from] + m.co[i]) % 3;
  }
  const ep = new Array<number>(12);
  const eo = new Array<number>(12);
  for (let i = 0; i < 12; i++) {
    const from = m.ep[i];
    ep[i] = a.ep[from];
    eo[i] = (a.eo[from] + m.eo[i]) % 2;
  }
  a.cp = cp; a.co = co; a.ep = ep; a.eo = eo;
}

/** All 18 moves as cubie cubes: MOVES[face * 3 + power]. */
export const MOVES: CubieCube[] = (() => {
  const out: CubieCube[] = [];
  for (let face = 0; face < 6; face++) {
    const quarter = BASIC[face];
    const half = cloneCube(quarter);
    multiplyInto(half, quarter);
    const counter = cloneCube(half);
    multiplyInto(counter, quarter);
    out.push(cloneCube(quarter), half, counter);
  }
  return out;
})();

export function applyMove(c: CubieCube, move: number): void {
  multiplyInto(c, MOVES[move]);
}

export function applyMoves(c: CubieCube, moves: number[]): void {
  for (const m of moves) applyMove(c, m);
}

export function isSolved(c: CubieCube): boolean {
  for (let i = 0; i < 8; i++) if (c.cp[i] !== i || c.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (c.ep[i] !== i || c.eo[i] !== 0) return false;
  return true;
}

export function invertMoves(moves: number[]): number[] {
  const out: number[] = [];
  for (let i = moves.length - 1; i >= 0; i--) {
    const m = moves[i];
    const power = m % 3;
    out.push(m - power + (power === 1 ? 1 : power === 0 ? 2 : 0));
  }
  return out;
}

/** Inverse of a cubie cube (the cube that undoes it). */
export function invertCube(c: CubieCube): CubieCube {
  const inv = solvedCube();
  for (let i = 0; i < 8; i++) inv.cp[c.cp[i]] = i;
  for (let i = 0; i < 8; i++) inv.co[i] = (3 - c.co[inv.cp[i]]) % 3;
  for (let i = 0; i < 12; i++) inv.ep[c.ep[i]] = i;
  for (let i = 0; i < 12; i++) inv.eo[i] = c.eo[inv.ep[i]];
  return inv;
}

// ---- facelet parsing -------------------------------------------------

const CORNER_FACELET: number[][] = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const EDGE_FACELET: number[][] = [
  [5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25],
  [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14],
];
const CORNER_COLOR = ["URF", "UFL", "ULB", "UBR", "DFR", "DLF", "DBL", "DRB"];
const EDGE_COLOR = ["UR", "UF", "UL", "UB", "DR", "DF", "DL", "DB", "FR", "FL", "BL", "BR"];

/** Parse a 54-letter facelet string (faces U R F D L B) into a cubie cube. */
export function fromFacelets(s: string): CubieCube {
  if (!/^[URFDLB]{54}$/.test(s)) throw new Error("bad facelet string");
  const c = solvedCube();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== "U" && s[CORNER_FACELET[i][ori]] !== "D") ori++;
    if (ori === 3) throw new Error("corner without U/D colour");
    const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    const j = CORNER_COLOR.findIndex(
      (cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
    if (j < 0) throw new Error("unknown corner");
    c.cp[i] = j;
    c.co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]];
    const b = s[EDGE_FACELET[i][1]];
    let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
    let o = 0;
    if (j < 0) {
      j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a);
      o = 1;
    }
    if (j < 0) throw new Error("unknown edge");
    c.ep[i] = j;
    c.eo[i] = o;
  }
  return c;
}

/** Render a cubie cube back to its facelet string (for self-checks). */
export function toFacelets(c: CubieCube): string {
  const out = new Array<string>(54);
  for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
  for (let i = 0; i < 8; i++)
    for (let n = 0; n < 3; n++)
      out[CORNER_FACELET[i][(n + c.co[i]) % 3]] = CORNER_COLOR[c.cp[i]][n];
  for (let i = 0; i < 12; i++)
    for (let n = 0; n < 2; n++)
      out[EDGE_FACELET[i][(n + c.eo[i]) % 2]] = EDGE_COLOR[c.ep[i]][n];
  return out.join("");
}

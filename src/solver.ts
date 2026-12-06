/**
 * Two-phase IDA* search over the coordinate tables.
 *
 * Phase 1 drives (twist, flip, slice) to zero, which puts the cube in
 * the subgroup G1 (orientations solved, slice edges home). Phase 2
 * then solves inside G1 with its ten moves. The driver first grabs any
 * solution up to a generous cap, then keeps re-searching under a
 * shrinking cap - and on the inverted cube as well - until the node
 * budget runs out, keeping the shortest solution seen.
 */
import type { CubieCube } from "./cube.ts";
import {
  applyMoves, cloneCube, invertCube, invertMoves, isSolved,
} from "./cube.ts";
import type { Tables } from "./tables.ts";
import {
  PHASE2_MOVES, N_SLICE, N_SLICE_PERM,
  twistCoord, flipCoord, sliceCoord,
  cornerPermCoord, edgePermCoord, slicePermCoord,
} from "./tables.ts";

const FACE_OF = (m: number) => (m / 3) | 0;
const OPPOSITE = [3, 4, 5, 0, 1, 2]; // U<->D, R<->L, F<->B

interface Budget {
  nodeLimit: number; // deterministic: counts search nodes, never the clock
  nodes: number;
  aborted: boolean;
}

function checkBudget(b: Budget): boolean {
  if (b.aborted) return true;
  if (++b.nodes >= b.nodeLimit) b.aborted = true;
  return b.aborted;
}

/** Merge adjacent same-face turns and drop full turns, to a fixpoint. */
export function tidy(moves: number[]): number[] {
  const out = moves.slice();
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i + 1 < out.length; i++) {
      if (FACE_OF(out[i]) === FACE_OF(out[i + 1])) {
        const total = ((out[i] % 3 + 1) + (out[i + 1] % 3 + 1)) % 4; // quarter turns
        out.splice(i, 2);
        if (total !== 0) out.splice(i, 0, FACE_OF(out[i]) * 3 + (total - 1));
        changed = true;
        break;
      }
    }
  }
  return out;
}

class Search {
  private path1: number[] = [];
  private path2: number[] = [];
  best: number[] | null = null;
  private cube: CubieCube;
  private t: Tables;
  private budget: Budget;

  constructor(cube: CubieCube, t: Tables, budget: Budget) {
    this.cube = cube;
    this.t = t;
    this.budget = budget;
  }

  private h1(twist: number, flip: number, slice: number): number {
    const a = this.t.pruneTwistSlice[twist * N_SLICE + slice];
    const b = this.t.pruneFlipSlice[flip * N_SLICE + slice];
    return a > b ? a : b;
  }

  private h2(cp: number, ep: number, sp: number): number {
    const a = this.t.pruneCornerSlice[cp * N_SLICE_PERM + sp];
    const b = this.t.pruneEdgeSlice[ep * N_SLICE_PERM + sp];
    return a > b ? a : b;
  }

  /** Improve on this.best for this cube orientation until cap/deadline. */
  run(cap: number): void {
    const c = this.cube;
    const twist0 = twistCoord(c);
    const flip0 = flipCoord(c);
    const slice0 = sliceCoord(c);
    const startBound = this.h1(twist0, flip0, slice0);
    for (let bound = startBound; bound <= cap; bound++) {
      if (this.best && bound >= this.best.length) break;
      this.path1 = [];
      this.dfs1(twist0, flip0, slice0, 0, bound, cap, -1);
      if (this.budget.aborted) return;
    }
  }

  private dfs1(
    twist: number, flip: number, slice: number,
    g: number, bound: number, cap: number, lastFace: number,
  ): void {
    if (this.budget.aborted || checkBudget(this.budget)) return;
    if (twist === 0 && flip === 0 && slice === 0) {
      if (g === bound) this.tryPhase2(cap);
      return;
    }
    if (g >= bound) return;
    if (g + this.h1(twist, flip, slice) > bound) return;
    const t = this.t;
    for (let m = 0; m < 18; m++) {
      const face = FACE_OF(m);
      if (face === lastFace) continue;
      if (lastFace >= 0 && face === OPPOSITE[lastFace] && face < lastFace) continue;
      this.path1.push(m);
      this.dfs1(
        t.twistMove[twist * 18 + m],
        t.flipMove[flip * 18 + m],
        t.sliceMove[slice * 18 + m],
        g + 1, bound, cap, face,
      );
      this.path1.pop();
      if (this.budget.aborted) return;
      if (this.best && bound >= this.best.length) return;
    }
  }

  private tryPhase2(cap: number): void {
    const after = cloneCube(this.cube);
    applyMoves(after, this.path1);
    const cp = cornerPermCoord(after);
    const ep = edgePermCoord(after);
    const sp = slicePermCoord(after);
    const room = (this.best ? Math.min(cap, this.best.length - 1) : cap) - this.path1.length;
    if (room < 0) return;
    const start = this.h2(cp, ep, sp);
    for (let bound = start; bound <= room; bound++) {
      this.path2 = [];
      if (this.dfs2(cp, ep, sp, 0, bound, -1)) {
        const solution = tidy([...this.path1, ...this.path2]);
        const check = cloneCube(this.cube);
        applyMoves(check, solution);
        if (isSolved(check) && (!this.best || solution.length < this.best.length)) {
          this.best = solution;
        }
        return;
      }
      if (this.budget.aborted) return;
    }
  }

  private dfs2(
    cp: number, ep: number, sp: number,
    g: number, bound: number, lastFace: number,
  ): boolean {
    if (this.budget.aborted || checkBudget(this.budget)) return false;
    if (cp === 0 && ep === 0 && sp === 0) return g <= bound;
    if (g >= bound) return false;
    if (g + this.h2(cp, ep, sp) > bound) return false;
    const t = this.t;
    for (const m of PHASE2_MOVES) {
      const face = FACE_OF(m);
      if (face === lastFace) continue;
      if (lastFace >= 0 && face === OPPOSITE[lastFace] && face < lastFace) continue;
      this.path2.push(m);
      if (this.dfs2(
        t.cornerMove[cp * 18 + m],
        t.edgeMove[ep * 18 + m],
        t.slicePermMove[sp * 18 + m],
        g + 1, bound, face,
      )) return true;
      this.path2.pop();
      if (this.budget.aborted) return false;
    }
    return false;
  }
}

/**
 * Solve one cube as well as the node budget allows. The budget counts
 * search nodes, so two runs of this program on the same input always
 * produce byte-identical solutions regardless of machine speed.
 */
export function solveCube(
  cube: CubieCube,
  t: Tables,
  nodeLimit: number,
): { moves: number[] | null; nodesUsed: number } {
  // Split the budget: three fifths on the cube as given, the rest
  // (plus whatever the first search did not use) on the inverted cube,
  // which often phases shorter; its solution inverts back.
  const firstBudget: Budget = {
    nodeLimit: Math.floor(nodeLimit * 0.6),
    nodes: 0,
    aborted: false,
  };
  const first = new Search(cube, t, firstBudget);
  first.run(24);
  let best = first.best;
  if (!best) return { moves: null, nodesUsed: firstBudget.nodes };

  const invBudget: Budget = {
    nodeLimit: nodeLimit - firstBudget.nodes,
    nodes: 0,
    aborted: false,
  };
  const inv = invertCube(cube);
  const invSearch = new Search(inv, t, invBudget);
  invSearch.run(best.length - 1);
  if (invSearch.best) {
    const mapped = tidy(invertMoves(invSearch.best));
    const check = cloneCube(cube);
    applyMoves(check, mapped);
    if (isSolved(check) && mapped.length < best.length) best = mapped;
  }
  return { moves: best, nodesUsed: firstBudget.nodes + invBudget.nodes };
}

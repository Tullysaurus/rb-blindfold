import { CENTERS, PIECE_OF, TYPE_OF, isSolved, pieceStickers, samePiece, solved, type PieceType, type State } from "./model";
import { algPerm, applyPerm, composePerm, effectKey, identity, invertPerm, type Perm } from "./moves";
import {
  M2_PERM, METHOD_KIND, MethodError, customAlgFor, hasCustomPair, rawCustomAlg, m2Helper, m2OpAlg, opTargetAlg, orozcoHalves, pairAlg, threeStylePair,
  type Alg, type BufferConfig, type MethodConfig, type MethodId,
} from "./methods";
import { findConjugate, lookupEffect } from "./search";
import { applySwap, swapPerm, trace } from "./trace";

export interface Step {
  kind: "edge" | "corner" | "parity";
  /** target stickers this step solves (for highlighting / letters) */
  targets: number[];
  buffer: number;
  alg: string; // parseable
  display: string; // bracket notation, may name perms
  title?: string;
  /** memo pair this step belongs to (steps sharing it form one pair); absent for parity */
  pair?: number;
  /** for split pairs: which half of the pair this is */
  half?: "first" | "second";
}
export interface Phase {
  kind: "edge" | "corner" | "parity";
  method: MethodId | "parity";
  steps: Step[];
  /** parity phases: the effect the steps must have */
  want?: number[];
}
export interface Solution {
  memo: { edges: number[]; corners: number[] };
  phases: Phase[];
  steps: Step[];
  /** states[i] = cube state before step i; states[steps.length] = final */
  states: State[];
  solved: boolean;
  edgeBuffer: number;
  cornerBuffer: number;
}

const bufferCfg = (cfg: MethodConfig, type: PieceType): [MethodId, BufferConfig] =>
  type === "edge" ? [cfg.edgeMethod, cfg.edges[cfg.edgeMethod]] : [cfg.cornerMethod, cfg.corners[cfg.cornerMethod]];

/** Steps executing a natural memo with a method. Returns leftover single target (pair methods, odd). */
function methodSteps(type: PieceType, method: MethodId, cfg: BufferConfig, targets: number[]): { steps: Step[]; leftover: number | null } {
  const kind = type;
  const b = cfg.buffer;
  const steps: Step[] = [];
  if (method === "op") {
    for (const t of targets) {
      const a = opTargetAlg(type, b, cfg.helper!, t);
      steps.push({ kind, targets: [t], buffer: b, alg: a.alg, display: a.display, pair: steps.length >> 1 });
    }
    return { steps, leftover: null };
  }
  if (method === "m2") {
    // required op i = (SW_{i-1} Z^{i-1})^-1 (SW_i Z^i), Z = M2 without the buffer/helper swap
    const h = m2Helper(b);
    const Z = composePerm(invertPerm(swapPerm(b, h)), M2_PERM);
    let prefix: number[] = identity();
    let sw: number[] = identity();
    let zpow: number[] = identity();
    for (const t of targets) {
      sw = composePerm(sw, swapPerm(b, t));
      zpow = composePerm(zpow, Z);
      const next = composePerm(sw, zpow);
      const op = composePerm(invertPerm(prefix), next);
      const a = m2OpAlg(b, t, op);
      steps.push({ kind, targets: [t], buffer: b, alg: a.alg, display: a.display, pair: steps.length >> 1 });
      prefix = next;
    }
    return { steps, leftover: null };
  }
  let i = 0;
  for (; i + 1 < targets.length; i += 2) {
    const [x, y] = [targets[i], targets[i + 1]];
    const pair = i >> 1;
    // Orozco pairs are two algs (into the helper, out of it): keep them as two steps
    if (method === "orozco" && !hasCustomPair(method, type, cfg, x, y)) {
      const hv = orozcoHalves(b, cfg.helper!, x, y);
      if (hv) {
        steps.push({ kind, targets: [x], buffer: b, alg: hv.first.alg, display: hv.first.display, pair, half: "first" });
        steps.push({ kind, targets: [y], buffer: b, alg: hv.second.alg, display: hv.second.display, pair, half: "second" });
        continue;
      }
    }
    const a = pairAlg(method, cfg, x, y);
    if (!a) throw new MethodError("Missing alg for a pair.");
    steps.push({ kind, targets: [x, y], buffer: b, alg: a.alg, display: a.display, pair });
  }
  return { steps, leftover: i < targets.length ? targets[i] : null };
}

/** Pull perm P with applyPerm(from, P) = to. */
function permBetween(from: State, to: State): number[] {
  const where = new Array(54);
  from.forEach((label, i) => (where[label] = i));
  return to.map((label) => where[label]);
}

const permParity = (p: Perm, type: PieceType) => {
  // parity of the piece permutation of one type
  const f = new Map<number, number>();
  for (let i = 0; i < 54; i++) if (TYPE_OF[i] === type) f.set(PIECE_OF[i], PIECE_OF[p[i]]);
  const seen = new Set<number>();
  let swaps = 0;
  for (const start of f.keys()) {
    if (seen.has(start)) continue;
    let x = start, len = 0;
    while (!seen.has(x)) { seen.add(x); x = f.get(x)!; len++; }
    swaps += len - 1;
  }
  return swaps % 2;
};

/**
 * Steps whose combined effect is exactly P (P must keep centers fixed or be fixable by a slice move).
 * Uses one parity alg if needed, then commutators from the given buffers.
 */
export function realize(P: number[], edgeBuffer: number, cornerBuffer: number, title = "Parity", useCustom = true): Step[] {
  const steps: Step[] = [];
  let R = P;
  if (effectKey(R) === "") return steps;
  const one = (a: { alg: string; display: string }): Step[] => [{ kind: "parity", targets: [], buffer: -1, alg: a.alg, display: a.display, title }];
  // the user's alg for exactly this parity case
  const mine = useCustom ? customAlgFor(parityCaseKey(R), R) : null;
  if (mine) return one(mine);
  const mySwap = useCustom ? customParitySwap(edgeBuffer, cornerBuffer) : null;
  // exact match first: a single conjugated parity alg / perm
  const direct = mySwap ? null : findConjugate(R);
  if (direct) return one(direct);
  // centers displaced (M2 residue): undo with the slice move
  if (CENTERS.some((c) => R[c] !== c)) {
    for (const m of ["M2", "M", "M'", "E2", "S2", "E", "E'", "S", "S'"]) {
      const mp = algPerm(m);
      const rest = composePerm(invertPerm(mp), R);
      if (CENTERS.every((c) => rest[c] === c)) {
        steps.push({ kind: "parity", targets: [], buffer: -1, alg: m, display: m, title });
        R = rest;
        break;
      }
    }
  }
  if (permParity(R, "edge") === 1) {
    // a parity alg that swaps the edge buffer with something and the corner buffer with something
    const pi = mySwap ?? findParitySwap(edgeBuffer, cornerBuffer);
    steps.push({ kind: "parity", targets: [], buffer: -1, alg: pi.alg, display: pi.display, title });
    R = composePerm(invertPerm(algPerm(pi.alg)), R);
  }
  // remaining even perms per type: trace the state that R solves
  const Y = applyPerm(solved(), invertPerm(R));
  for (const [type, b] of [["edge", edgeBuffer], ["corner", cornerBuffer]] as [PieceType, number][]) {
    const t = trace(Y, type, b).targets;
    for (let i = 0; i + 1 < t.length; i += 2) {
      const a = threeStylePair(b, t[i], t[i + 1]);
      if (!a) throw new MethodError("Missing commutator while fixing parity.");
      steps.push({ kind: "parity", targets: [t[i], t[i + 1]], buffer: b, alg: a.alg, display: a.display, title });
    }
  }
  return steps;
}

/** Custom-alg key for one parity case (the exact effect the parity step must have). */
export const parityCaseKey = (want: Perm) => "parity|" + effectKey(want);
/** Custom-alg key for the parity swap used when parity isn't accounted for in the memo. */
export const paritySwapKey = (eb: number, cb: number) => `parity-swap|${eb}|${cb}`;

/** Error message for a parity swap alg, or null if it can stand in for the default. */
export function checkParitySwap(alg: string): string | null {
  let p: number[];
  try {
    p = algPerm(alg);
  } catch (e) {
    return (e as Error).message;
  }
  if (CENTERS.some((c) => p[c] !== c)) return "It must not move the centers.";
  if (permParity(p, "edge") !== 1 || permParity(p, "corner") !== 1) return "It must swap an odd number of edges and of corners (e.g. one edge swap and one corner swap).";
  return null;
}
function customParitySwap(eb: number, cb: number): { alg: string; display: string } | null {
  const a = rawCustomAlg(paritySwapKey(eb, cb));
  if (!a || checkParitySwap(a)) return null;
  return { alg: a, display: a };
}
/** The built-in parity swap for these buffers. */
export const defaultParitySwap = (eb: number, cb: number) => findParitySwap(eb, cb);

const paritySwapCache = new Map<string, { alg: string; display: string }>();
function findParitySwap(eb: number, cb: number) {
  const k = `${eb}-${cb}`;
  const c = paritySwapCache.get(k);
  if (c) return c;
  // try each partner pair until a conjugated two-swap alg is found
  for (const e of pieceNeighbors(eb)) {
    for (const cc of pieceNeighbors(cb)) {
      const want = composePerm(swapPerm(eb, e), swapPerm(cb, cc));
      const f = findConjugate(want);
      if (f) {
        paritySwapCache.set(k, f);
        return f;
      }
    }
  }
  throw new MethodError("No parity alg found for these buffers.");
}
function pieceNeighbors(b: number): number[] {
  // stickers on the same face as the buffer sticker, other pieces first
  const type = TYPE_OF[b];
  const face = Math.floor(b / 9);
  const same = Array.from({ length: 9 }, (_, i) => face * 9 + i).filter((i) => TYPE_OF[i] === type && !samePiece(i, b));
  const rest = Array.from({ length: 54 }, (_, i) => i).filter((i) => TYPE_OF[i] === type && !samePiece(i, b) && !same.includes(i));
  return [...same, ...rest];
}

/** The state with the labels of two pieces exchanged: tracing it treats those pieces as swapped. */
export function relabelSwap(state: State, a: number, b: number): State {
  const s = swapPerm(a, b);
  return state.map((label) => s[label]);
}

/** The parity swap in use for one piece type, if parity is accounted for in that memo. */
export function paritySwapFor(cfg: MethodConfig, type: PieceType): [number, number] | null {
  const p = type === "edge" ? cfg.edgeParity?.[cfg.edgeMethod] : cfg.cornerParity?.[cfg.cornerMethod];
  if (!p?.account || TYPE_OF[p.swap[0]] !== type || TYPE_OF[p.swap[1]] !== type || samePiece(p.swap[0], p.swap[1])) return null;
  return p.swap;
}

/**
 * The memo the solver uses: the natural trace, except that with parity accounted for
 * a piece type is traced as if its method's two parity pieces were swapped.
 */
export function defaultMemo(state: State, cfg: MethodConfig, breakOrder?: number[]): { edges: number[]; corners: number[] } {
  const one = (type: PieceType) => {
    const b = type === "edge" ? cfg.edges[cfg.edgeMethod].buffer : cfg.corners[cfg.cornerMethod].buffer;
    const t = trace(state, type, b, breakOrder).targets;
    const sw = paritySwapFor(cfg, type);
    return sw && t.length % 2 === 1 ? trace(relabelSwap(state, sw[0], sw[1]), type, b, breakOrder).targets : t;
  };
  return { edges: one("edge"), corners: one("corner") };
}

export interface ParityCase {
  /** last targets (of `type`) that lead to this case; empty when there's a single case */
  targets: number[];
  type: PieceType | null;
  want: number[];
  key: string;
  /** the generated steps (ignoring custom algs) */
  def: Step[];
}
/**
 * Every parity case the current methods can produce with parity accounted for in the memo.
 * Edges swapped: one per last corner target. Corners swapped: one per last edge target.
 * Both: a single case. Cases needing the same alg are merged. Empty if nothing is accounted for.
 */
export function parityCases(cfg: MethodConfig): ParityCase[] {
  const eb = cfg.edges[cfg.edgeMethod].buffer;
  const cb = cfg.corners[cfg.cornerMethod].buffer;
  const es = paritySwapFor(cfg, "edge"), cs = paritySwapFor(cfg, "corner");
  if (!es && !cs) return [];
  const out = new Map<string, ParityCase>();
  const add = (st: State, type: PieceType | null, x: number | null) => {
    const ph = buildSolution(st, cfg, { skipCustomParity: true }).phases.find((p) => p.kind === "parity");
    if (!ph?.want) return;
    const key = parityCaseKey(ph.want);
    const c = out.get(key);
    if (c) { if (x !== null) c.targets.push(x); }
    else out.set(key, { targets: x === null ? [] : [x], type, want: ph.want, key, def: ph.steps });
  };
  if (es && cs) {
    add(applySwap(applySwap(solved(), cs[0], cs[1]), es[0], es[1]), null, null);
  } else if (es) {
    // corners: one swap of the buffer with x; edges: the two parity edges swapped
    for (let x = 0; x < 54; x++) if (TYPE_OF[x] === "corner" && !samePiece(x, cb)) add(applySwap(applySwap(solved(), cb, x), es[0], es[1]), "corner", x);
  } else if (cs) {
    for (let x = 0; x < 54; x++) if (TYPE_OF[x] === "edge" && !samePiece(x, eb)) add(applySwap(applySwap(solved(), eb, x), cs[0], cs[1]), "edge", x);
  }
  return [...out.values()];
}

export interface SolveOptions {
  /** build parity steps from the generated algs only (for listing defaults) */
  skipCustomParity?: boolean;
  breakOrder?: number[];
  /** use this memo instead of the natural trace (must be valid for the state) */
  memo?: { edges: number[]; corners: number[] };
}

/** Build the full step-by-step solution for a scrambled state (already in standard orientation). */
export function buildSolution(state: State, cfg: MethodConfig, opts: SolveOptions = {}): Solution {
  const [em, ecfg] = bufferCfg(cfg, "edge");
  const [cm, ccfg] = bufferCfg(cfg, "corner");
  const memo = opts.memo ?? defaultMemo(state, cfg, opts.breakOrder);
  const useCustom = !opts.skipCustomParity;
  // order: OP corners last (its side effects hit edges); else OP edges last; else edges first
  const edgesFirst = cm === "op" ? true : em === "op" ? false : true;
  const first: PieceType = edgesFirst ? "edge" : "corner";
  const second: PieceType = edgesFirst ? "corner" : "edge";
  const cfgOf = (t: PieceType) => (t === "edge" ? ([em, ecfg] as const) : ([cm, ccfg] as const));
  const memoOf = (t: PieceType) => (t === "edge" ? memo.edges : memo.corners);

  const phases: Phase[] = [];
  const steps: Step[] = [];
  let st = state;
  const run = (ss: Step[]) => { for (const s of ss) { steps.push(s); st = applyPerm(st, algPerm(s.alg)); } };

  const p1 = methodSteps(first, cfgOf(first)[0], cfgOf(first)[1], memoOf(first));
  phases.push({ kind: first, method: cfgOf(first)[0], steps: p1.steps });
  run(p1.steps);

  const [m2id, m2cfg] = cfgOf(second);
  const p2 = methodSteps(second, m2id, m2cfg, memoOf(second));
  // a target-based second phase (OP) needs the cube in exactly the state its natural memo expects
  if (METHOD_KIND[m2id] === "target") {
    const A2 = p2.steps.reduce<number[]>((acc, s) => composePerm(acc, algPerm(s.alg)), identity());
    const T = applyPerm(solved(), invertPerm(A2));
    const P = permBetween(st, T);
    if (effectKey(P) !== "") {
      const ps = realize(P, ecfg.buffer, ccfg.buffer, "Parity", useCustom);
      phases.push({ kind: "parity", method: "parity", steps: ps, want: P });
      run(ps);
    }
  }
  phases.push({ kind: second, method: m2id, steps: p2.steps });
  run(p2.steps);

  if (!isSolved(st)) {
    const P = permBetween(st, solved());
    const ps = realize(P, ecfg.buffer, ccfg.buffer, "Parity", useCustom);
    phases.push({ kind: "parity", method: "parity", steps: ps, want: P });
    run(ps);
  }
  const states: State[] = [state];
  let s2 = state;
  for (const s of steps) { s2 = applyPerm(s2, algPerm(s.alg)); states.push(s2); }
  return {
    memo,
    phases: phases.filter((p) => p.steps.length),
    steps,
    states,
    solved: isSolved(s2),
    edgeBuffer: ecfg.buffer,
    cornerBuffer: ccfg.buffer,
  };
}

export { pieceStickers, lookupEffect, type Alg };

import { CENTERS, PIECE_OF, TYPE_OF, pieceStickers, type PieceType } from "./model";
import { registerBuiltinNamedAlgs, algPerm, composePerm, effectKey, identity, invertPerm, movePerm, moveToString, parseMove, simplify, type Move, type Perm } from "./moves";
import { swapPerm } from "./trace";
import LIB from "@/data/comm-library.json";

// ---------- setup table ----------
const FACE = ["U", "D", "R", "L", "F", "B"];
const SLICE = ["M", "E", "S"];
const WIDE = ["r", "l", "u", "d", "f", "b"];
const AXIS: Record<string, number> = { U: 0, D: 0, E: 0, u: 0, d: 0, R: 1, L: 1, M: 1, r: 1, l: 1, F: 2, B: 2, S: 2, f: 2, b: 2 };
const PEN: Record<string, number> = { U: 0, R: 0, D: 0.1, L: 0.2, F: 0.4, B: 1.2, M: 0.6, E: 1.2, S: 1.4, r: 0.5, l: 0.5, d: 0.6, u: 0.8, f: 1, b: 1.4 };

export interface SetupEntry {
  moves: Move[];
  text: string;
  perm: Int8Array;
  inv: Int8Array;
  cost: number;
  faceOnly: boolean;
}

let TABLE: SetupEntry[] | null = null;
/** All move sequences up to 3 moves (faces, slices, wide), sorted by cost. */
export function setupTable(): SetupEntry[] {
  if (TABLE) return TABLE;
  const moves: Move[] = [...FACE, ...SLICE, ...WIDE].flatMap((b) => [parseMove(b), parseMove(b + "'"), parseMove(b + "2")]);
  const out: SetupEntry[] = [{ moves: [], text: "", perm: Int8Array.from(identity()), inv: Int8Array.from(identity()), cost: 0, faceOnly: true }];
  const rec = (ms: Move[], perm: number[], cost: number) => {
    if (ms.length >= 3) return;
    for (const m of moves) {
      const last = ms[ms.length - 1];
      if (last && AXIS[last.base] === AXIS[m.base] && (last.base === m.base || last.base > m.base)) continue;
      const p = composePerm(perm, movePerm(m));
      const nm = [...ms, m];
      const c = cost + 1 + PEN[m.base] + (m.amount === 2 ? 0.1 : 0);
      out.push({ moves: nm, text: nm.map(moveToString).join(" "), perm: Int8Array.from(p), inv: Int8Array.from(invertPerm(p)), cost: c, faceOnly: nm.every((x) => FACE.includes(x.base)) });
      rec(nm, p, c);
    }
  };
  rec([], identity(), 0);
  out.sort((a, b) => a.cost - b.cost);
  TABLE = out;
  return out;
}

export interface SetupQuery {
  /** [from, to]: the sticker at `from` must end up at position `to`. */
  map: [number, number][];
  /** positions whose sticker must not move */
  fixed?: number[];
  faceOnly?: boolean;
  /** extra predicate */
  accept?: (e: SetupEntry) => boolean;
}
/** Cheapest setup satisfying the query. In pull form: perm[to] === from. */
export function findSetup(q: SetupQuery): SetupEntry | null {
  for (const e of setupTable()) {
    if (q.faceOnly && !e.faceOnly) continue;
    let ok = true;
    for (const [from, to] of q.map) if (e.perm[to] !== from) { ok = false; break; }
    if (!ok) continue;
    if (q.fixed) for (const f of q.fixed) if (e.perm[f] !== f) { ok = false; break; }
    if (!ok) continue;
    if (q.accept && !q.accept(e)) continue;
    return e;
  }
  return findSetup4(q);
}

/** Fallback: 4-move setups (a 3-move table entry plus one move), checked without building perms. */
function findSetup4(q: SetupQuery): SetupEntry | null {
  const moves: Move[] = [...FACE, ...SLICE, ...WIDE].flatMap((b) => [parseMove(b), parseMove(b + "'"), parseMove(b + "2")]);
  let best: { e: SetupEntry; m: Move; cost: number } | null = null;
  for (const e of setupTable()) {
    if (e.moves.length !== 3) continue;
    if (q.faceOnly && !e.faceOnly) continue;
    const last = e.moves[2];
    for (const m of moves) {
      if (AXIS[last.base] === AXIS[m.base]) continue;
      if (q.faceOnly && !FACE.includes(m.base)) continue;
      const cost = e.cost + 1 + PEN[m.base];
      if (best && cost >= best.cost) continue;
      const mp = movePerm(m);
      let ok = true;
      for (const [from, to] of q.map) if (e.perm[mp[to]] !== from) { ok = false; break; }
      if (!ok) continue;
      if (q.fixed) for (const f of q.fixed) if (e.perm[mp[f]] !== f) { ok = false; break; }
      if (!ok) continue;
      const perm = Int8Array.from(composePerm(Array.from(e.perm), mp));
      const full: SetupEntry = { moves: [...e.moves, m], text: e.text + " " + moveToString(m), perm, inv: Int8Array.from(invertPerm(Array.from(perm))), cost, faceOnly: e.faceOnly && FACE.includes(m.base) };
      if (q.accept && !q.accept(full)) continue;
      best = { e: full, m, cost };
    }
  }
  return best ? best.e : null;
}

// ---------- commutator library ----------
let LIBMAP: Map<string, string> | null = null;
function lib(): Map<string, string> {
  if (LIBMAP) return LIBMAP;
  LIBMAP = new Map();
  for (const a of LIB as string[]) LIBMAP.set(effectKey(algPerm(a)), a);
  return LIBMAP;
}
/** A verified alg with exactly this effect (3-cycle, 2-flip, 2-twist), if known. */
export function lookupEffect(p: Perm): string | null {
  return lib().get(effectKey(p)) ?? null;
}

/** Effect of executing targets x then y from buffer b in the swap model. */
export const pairEffect = (b: number, x: number, y: number) => composePerm(swapPerm(b, x), swapPerm(b, y));

// ---------- conjugate search for arbitrary effects (parity etc.) ----------
const BASE_PENALTY: Record<string, number> = { T: 0, Jb: 0.3, Ja: 0.6, Ra: 0.3, Rb: 0.6, Y: 1, F: 2.5, Na: 3.5, Nb: 3.5, M2: 0, "M2 parity": 0.5 };
const PLLS = ["T", "Jb", "Ja", "Ra", "Rb", "Y", "F", "Na", "Nb"];
const PARITY_BASES: [string, string][] = [
  ["T", "R U R' U' R' F R2 U' R' U' R U R' F'"],
  ["Jb", "R U R' F' R U R' U' R' F R2 U' R' U'"],
  ["Ja", "x R2 F R F' R U2 r' U r U2 x'"],
  ["Ra", "R U' R' U' R U R D R' U' R D' R' U2 R' U'"],
  ["Rb", "R2 F R U R U' R' F' R U2 R' U2 R U"],
  ["Y", "F R U' R' U' R U R' F' R U R' U' R' F R F'"],
  ["F", "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R"],
  ["Na", "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'"],
  ["Nb", "R' U R U' R' F' U' F R U R' F R' F' R U' R"],
  ["M2", "M2"],
  ["M2 parity", "D' L2 D M2 D' L2 D"],
];
/** How a named alg is written in displays: a trailing * marks it as a whole alg (T*, Ja*, F*), not a move. */
export function algLabel(name: string): string {
  if (name === "M2") return "M2"; // a plain move
  if (name === "Y") return "Y-PLL*"; // the full Y perm; "Y*" is the OP corner alg
  if (name === "M2 parity") return "M2-parity*";
  return name.endsWith("*") ? name : name + "*";
}
type Base = { name: string; disp: string; alg: string; perm: number[]; moved: Uint8Array; count: number; pen: number };
function mkBase(name: string, alg: string, pen: number, disp = algLabel(name)): Base {
  const perm = algPerm(alg);
  const moved = new Uint8Array(54);
  let count = 0;
  perm.forEach((v, i) => { if (v !== i) { moved[i] = 1; count++; } });
  return { name, disp, alg, perm, moved, count, pen };
}
/** PLL-style bases, also with a final AUF. */
export function expandBases(list: [string, string][]): Base[] {
  const out: Base[] = [];
  for (const [name, alg] of list) {
    const pen = BASE_PENALTY[name] ?? 1;
    out.push(mkBase(name, alg, pen));
    if (PLLS.includes(name)) for (const auf of ["U", "U'", "U2"]) out.push(mkBase(`${name} ${auf}`, `${alg} ${auf}`, pen + 0.4, `${algLabel(name)} ${auf}`));
  }
  return out;
}
let BASE_CACHE: Base[] | null = null;
function bases() {
  return (BASE_CACHE ??= expandBases(PARITY_BASES));
}
export const NAMED_ALGS: Record<string, string> = Object.fromEntries(PARITY_BASES);
/** Named algs by their display label (T*, Ja*, ...). */
export const LABELED_ALGS: Record<string, string> = Object.fromEntries(PARITY_BASES.filter(([n]) => n !== "M2").map(([n, a]) => [algLabel(n), a]));
registerBuiltinNamedAlgs(LABELED_ALGS);

export interface FoundAlg { alg: string; display: string; }
const conjText = (setup: string, inner: string) => (setup ? `[${setup}: ${inner}]` : inner);

/** Find the cheapest [S: base] (S up to 3 moves) whose effect is exactly p. */
export function findConjugate(p: Perm, extraBases: [string, string][] = [], only = false, maxCost = Infinity): FoundAlg | null {
  const target = effectKey(p);
  const movedP: number[] = [];
  for (let i = 0; i < 54; i++) if (p[i] !== i) movedP.push(i);
  const all = [...(only ? [] : bases()), ...expandBases(extraBases)];
  let best: { cost: number; r: FoundAlg } | null = maxCost < Infinity ? { cost: maxCost, r: null as unknown as FoundAlg } : null;
  for (const b of all) {
    if (b.count !== movedP.length) continue;
    const pen = b.pen;
    for (const e of setupTable()) {
      if (best && e.cost + pen >= best.cost) break;
      // conj = S then base then S'. position j moved iff inv(S)[j] moved by base
      let ok = true;
      for (const j of movedP) if (!b.moved[e.inv[j]]) { ok = false; break; }
      if (!ok) continue;
      const q = composePerm(composePerm(Array.from(e.perm), b.perm), Array.from(e.inv));
      if (effectKey(q) === target) {
        best = { cost: e.cost + pen, r: { alg: conjText(e.text, b.alg), display: conjText(e.text, b.disp) } };
        break;
      }
    }
  }
  return best && best.r ? best.r : null;
}

/** Merge nested conjugates: [A: [B: C]] -> [A B: C] (with move cancellation). */
export function mergeConj(setup: string, inner: string): string {
  const m = /^\[([^\[\],:]*):\s*(.*)\]$/.exec(inner);
  if (m) {
    const merged = movesToStringSimple(setup + " " + m[1]);
    return merged ? `[${merged}: ${m[2]}]` : m[2];
  }
  return setup ? `[${setup}: ${inner}]` : inner;
}
function movesToStringSimple(s: string): string {
  return simplify(s.trim().split(/\s+/).filter(Boolean).map(parseMove)).map(moveToString).join(" ");
}

export const movesCenters = (p: Perm) => CENTERS.some((c) => p[c] !== c);
export const typeOfSticker = (i: number) => TYPE_OF[i] as PieceType;
export { PIECE_OF, pieceStickers };

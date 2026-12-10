import { PIECE_OF, TYPE_OF, samePiece, stickerByName, stickersOfType, type PieceType } from "./model";
import { algPerm, composePerm, effectKey, invertAlgString, invertPerm, moveCount, registerBuiltinNamedAlgs, type Perm } from "./moves";
import { NAMED_ALGS, findConjugate, findSetup, lookupEffect, mergeConj, pairEffect } from "./search";
import { swapPerm } from "./trace";

export type EdgeMethod = "op" | "m2" | "orozco" | "eka" | "3style";
export type CornerMethod = "op" | "orozco" | "3style";
export type MethodId = EdgeMethod | CornerMethod;

export interface BufferConfig {
  buffer: number; // sticker index
  helper?: number; // sticker index (OP, Orozco, Eka); for M2 derived
}
/** Accounting for parity in the memo: trace as if these two pieces were swapped. */
export interface ParitySwapConfig {
  account: boolean;
  /** two stickers whose pieces are treated as swapped (aligned sticker to sticker) */
  swap: [number, number];
}
export type EdgeParityConfig = ParitySwapConfig;
export interface MethodConfig {
  edgeMethod: EdgeMethod;
  cornerMethod: CornerMethod;
  edges: Record<EdgeMethod, BufferConfig>;
  corners: Record<CornerMethod, BufferConfig>;
  edgeParity: Record<EdgeMethod, ParitySwapConfig>;
  cornerParity: Record<CornerMethod, ParitySwapConfig>;
}

export const METHOD_NAMES: Record<string, string> = { op: "Old Pochmann", m2: "M2", orozco: "Orozco", eka: "Eka", "3style": "3-Style" };
export const METHOD_KIND: Record<MethodId, "target" | "pair"> = { op: "target", m2: "target", orozco: "pair", eka: "pair", "3style": "pair" };
export const HAS_HELPER: Record<string, boolean> = { op: true, m2: false, orozco: true, eka: true, "3style": false };

export function defaultMethodConfig(): MethodConfig {
  const s = stickerByName;
  return {
    edgeMethod: "op",
    cornerMethod: "op",
    edges: {
      op: { buffer: s("UR"), helper: s("UL") },
      m2: { buffer: s("DF") },
      orozco: { buffer: s("UF"), helper: s("UB") },
      eka: { buffer: s("UF"), helper: s("UR") },
      "3style": { buffer: s("UF") },
    },
    corners: {
      op: { buffer: s("UBL"), helper: s("RDF") },
      orozco: { buffer: s("UFR"), helper: s("UBR") },
      "3style": { buffer: s("UFR") },
    },
    edgeParity: {
      op: { account: false, swap: [s("UB"), s("UL")] },
      m2: { account: false, swap: [s("UB"), s("UL")] },
      orozco: { account: false, swap: [s("UF"), s("UR")] },
      eka: { account: false, swap: [s("UF"), s("UR")] },
      "3style": { account: false, swap: [s("UF"), s("UR")] },
    },
    cornerParity: {
      op: { account: false, swap: [s("UFR"), s("UBR")] },
      orozco: { account: false, swap: [s("UFR"), s("UBR")] },
      "3style": { account: false, swap: [s("UFR"), s("UBR")] },
    },
  };
}

/** Error message for a parity swap, or null if it is usable. */
export function validateParitySwap(swap: [number, number], type: PieceType = "edge"): string | null {
  const [a, b] = swap;
  if (TYPE_OF[a] !== type || TYPE_OF[b] !== type) return `Both stickers must be ${type}s.`;
  if (samePiece(a, b)) return `Pick two different ${type}s.`;
  return null;
}

/** A computed alg: `alg` is fully parseable, `display` may name perms (T*, Y*). */
export interface Alg {
  alg: string;
  display: string;
}
export class MethodError extends Error {}

// ---------- custom algs ----------
let CUSTOM: Record<string, string> = {};
/** Install the user's custom algs (keyed with customKey). Clears caches. */
export function setCustomAlgs(map: Record<string, string>) {
  CUSTOM = map;
  pairCache.clear();
  opTargetCache.clear();
  m2CustomCache.clear();
}
export const customKey = (method: MethodId, type: PieceType, cfg: BufferConfig, x: number, y?: number) =>
  [method, type, cfg.buffer, cfg.helper ?? "-", x, y ?? "-"].join("|");
/** True if the user saved a (valid) custom alg for this whole pair. */
export function hasCustomPair(method: MethodId, type: PieceType, cfg: BufferConfig, x: number, y: number): boolean {
  return !!customFor(customKey(method, type, cfg, x, y), pairEffect(cfg.buffer, x, y));
}
/** The user's alg saved under `key`, if it has exactly the effect `want`. */
export const customAlgFor = (key: string, want: Perm) => customFor(key, want);
/** The raw custom alg saved under `key` (unchecked). */
export const rawCustomAlg = (key: string): string | undefined => CUSTOM[key];
function customFor(key: string, want: Perm): Alg | null {
  const a = CUSTOM[key];
  if (!a) return null;
  try {
    if (effectKey(algPerm(a)) === effectKey(want)) return { alg: a, display: a };
  } catch {
    /* invalid custom alg: fall back to default */
  }
  return null;
}

// ---------- Old Pochmann ----------
const T_PERM = "R U R' U' R' F R2 U' R' U' R U R' F'";
const Y_STAR = "R U' R' U' R U R' F' R U R' U' R' F R";
const OP_BASE = {
  edge: { name: "T*", alg: T_PERM, a: stickerByName("UR"), b: stickerByName("UL") },
  corner: { name: "Y*", alg: Y_STAR, a: stickerByName("UBL"), b: stickerByName("RDF") },
};
export const PERM_NAMES: Record<string, string> = { "T*": T_PERM, "Y*": Y_STAR };
registerBuiltinNamedAlgs(PERM_NAMES);

interface OpSwap { q: string; perm: number[]; side: number[]; display: (setup: string) => string; full: (setup: string) => string }
const opSwapCache = new Map<string, OpSwap>();
function opSwap(type: PieceType, buffer: number, helper: number): OpSwap {
  const k = `${type}${buffer}-${helper}`;
  const c = opSwapCache.get(k);
  if (c) return c;
  const base = OP_BASE[type];
  if (samePiece(buffer, helper) || TYPE_OF[buffer] !== type || TYPE_OF[helper] !== type)
    throw new MethodError("Buffer and helper must be different pieces of the right type.");
  // Q brings buffer to base.a and helper to base.b
  const q = findSetup({ map: [[buffer, base.a], [helper, base.b]] });
  if (!q) throw new MethodError(`No setup found to use ${base.name} with this buffer and helper.`);
  const perm = composePerm(composePerm(Array.from(q.perm), algPerm(base.alg)), Array.from(q.inv));
  // side effect = everything the swap moves besides buffer & helper pieces
  const own = new Set([...pieceOfSticker(buffer), ...pieceOfSticker(helper)]);
  const side: number[] = [];
  perm.forEach((v, i) => { if (v !== i && !own.has(i)) side.push(i); });
  const r: OpSwap = {
    q: q.text,
    perm,
    side,
    display: (setup) => {
      const s = [setup, q.text].filter(Boolean).join(" ");
      return s ? `[${s}: ${base.name}]` : base.name;
    },
    full: (setup) => {
      const s = [setup, q.text].filter(Boolean).join(" ");
      return s ? `[${s}: ${base.alg}]` : base.alg;
    },
  };
  opSwapCache.set(k, r);
  return r;
}
const pieceOfSticker = (i: number) => stickersOfType(TYPE_OF[i] as PieceType).filter((j) => PIECE_OF[j] === PIECE_OF[i]);

const opTargetCache = new Map<string, Alg>();
export function opTargetAlg(type: PieceType, buffer: number, helper: number, t: number): Alg {
  const k = `${type}${buffer}-${helper}-${t}`;
  const c = opTargetCache.get(k);
  if (c) return c;
  const def = opDefault(type, buffer, helper, t);
  const r = customFor(customKey("op", type, { buffer, helper }, t), algPerm(def.alg)) ?? def;
  opTargetCache.set(k, r);
  return r;
}
function opDefault(type: PieceType, buffer: number, helper: number, t: number): Alg {
  const sw = opSwap(type, buffer, helper);
  const fixed = [...pieceOfSticker(buffer), ...sw.side];
  const s = findSetup({ map: [[t, helper]], fixed });
  if (!s) throw new MethodError(`No Old Pochmann setup found for this target.`);
  let r: Alg = { alg: sw.full(s.text), display: sw.display(s.text) };
  // familiar J-perm cases (same effect, shorter setup), e.g. UB / UF targets with T
  if (type === "edge" && s.moves.length >= 2) {
    const j = findConjugate(algPerm(r.alg), [["Ja", NAMED_ALGS.Ja], ["Jb", NAMED_ALGS.Jb]], true, 1.5);
    if (j) r = j;
  }
  return r;
}
export const opDefaultAlg = opDefault;
/** Side effect (on the other piece type) of one OP swap. */
export const opSideEffect = (type: PieceType, buffer: number, helper: number) => opSwap(type, buffer, helper).side;

// ---------- M2 ----------
const M2PERM = algPerm("M2");
export function m2Helper(buffer: number): number {
  const h = invertPerm(M2PERM)[buffer]; // where the buffer sticker goes under M2
  if (h === buffer || TYPE_OF[buffer] !== "edge" || M2PERM[h] === h)
    throw new MethodError("The M2 buffer must be an edge on the M slice (UF, UB, DF or DB).");
  return h;
}
const m2SetupCache = new Map<string, string | null>();
/** Setup for a regular M2 target, or null if the target is on the M slice. */
function m2Setup(buffer: number, t: number): string | null {
  const k = `${buffer}-${t}`;
  if (m2SetupCache.has(k)) return m2SetupCache.get(k)!;
  const h = m2Helper(buffer);
  const sliceEdges = stickersOfType("edge").filter((i) => M2PERM[i] !== i);
  if (sliceEdges.includes(t) && !samePiece(t, h)) { m2SetupCache.set(k, null); return null; }
  const fixed = sliceEdges.filter((i) => !samePiece(i, h));
  const s = findSetup({ map: [[t, h]], fixed, faceOnly: true });
  const r = s ? s.text : null;
  m2SetupCache.set(k, r);
  return r;
}
/**
 * Alg for the i-th op of an M2 solve whose required effect is `op`.
 * Regular targets use [setup: M2]; M-slice targets use a commutator followed by M2.
 */
export function m2OpAlg(buffer: number, t: number, op: Perm): Alg {
  const mine = m2Custom(buffer, t, op);
  if (mine) return mine;
  return m2DefaultOpAlg(buffer, t, op);
}
/** Custom-alg key for an M2 target's 1st/2nd-letter variant (only used when the two differ). */
export const m2HalfKey = (buffer: number, t: number, half: "first" | "second") => customKey("m2", "edge", { buffer }, t) + "|" + half;
const m2CustomCache = new Map<string, Alg | null>();
/** The user's alg for this M2 target, if one of theirs has exactly the required effect. */
function m2Custom(buffer: number, t: number, op: Perm): Alg | null {
  const want = effectKey(op);
  const k = `${buffer}-${t}-${want}`;
  if (m2CustomCache.has(k)) return m2CustomCache.get(k)!;
  const base = customKey("m2", "edge", { buffer }, t);
  let r: Alg | null = null;
  for (const key of [base, m2HalfKey(buffer, t, "first"), m2HalfKey(buffer, t, "second")]) {
    r = customFor(key, op);
    if (r) break;
  }
  m2CustomCache.set(k, r);
  return r;
}
export function m2DefaultOpAlg(buffer: number, t: number, op: Perm): Alg {
  const setup = m2Setup(buffer, t);
  if (setup !== null) {
    const a = setup ? `[${setup}: M2]` : "M2";
    if (effectKey(algPerm(a)) === effectKey(op)) return { alg: a, display: a };
  }
  const c = composePerm(op, invertPerm(M2PERM));
  if (effectKey(c) === "") return { alg: "M2", display: "M2" };
  const want = effectKey(op);
  const k = `${buffer}-${t}-${want}`;
  const hit = m2SpecialCache.get(k);
  if (hit) return hit;
  const cands: Alg[] = [];
  // a conjugate whose setup may disturb the slice, as long as the whole thing has the right effect
  const h = m2Helper(buffer);
  const rel = findSetup({ map: [[t, h]], faceOnly: true, accept: (e) => effectKey(algPerm(`${e.text} M2 ${invertAlgString(e.text)}`)) === want });
  if (rel) cands.push({ alg: `[${rel.text}: M2]`, display: `[${rel.text}: M2]` });
  const comm = lookupEffect(c);
  if (comm) cands.push({ alg: `${comm} M2`, display: `${comm} M2` });
  if (!cands.length) throw new MethodError("No M2 alg found for this target.");
  cands.sort((a, b) => moveCount(a.alg) - moveCount(b.alg));
  m2SpecialCache.set(k, cands[0]);
  return cands[0];
}
const m2SpecialCache = new Map<string, Alg>();
export const M2_PERM = M2PERM;

// ---------- commutator-based pairs ----------
const pairCache = new Map<string, Alg | null>();
/** 3-style pair alg: cycles buffer -> x -> y (or flip/twist if same piece). */
export function threeStylePair(b: number, x: number, y: number): Alg | null {
  const k = `3s${b}-${x}-${y}`;
  if (pairCache.has(k)) return pairCache.get(k)!;
  const a = lookupEffect(pairEffect(b, x, y));
  const r = a ? { alg: a, display: a } : null;
  pairCache.set(k, r);
  return r;
}
/** Custom-alg key for one half of an Orozco pair (a letter as the 1st or 2nd of a pair). */
export const orozcoHalfKey = (type: PieceType, cfg: BufferConfig, x: number, half: "first" | "second") =>
  customKey("orozco", type, cfg, x) + "|" + half;

/** The two halves of an Orozco pair: x into the helper, then the helper out to y. Null if it can't be split. */
export function orozcoHalves(b: number, h: number, x: number, y: number): { first: Alg; second: Alg } | null {
  if (samePiece(x, h) || samePiece(y, h) || samePiece(x, y)) return null;
  const l1 = orozcoLetter(b, h, x), l2 = orozcoLetter(b, h, y);
  if (!l1.first || !l2.second) return null;
  return { first: l1.first, second: l2.second };
}
export function orozcoPair(b: number, h: number, x: number, y: number): Alg | null {
  const hv = orozcoHalves(b, h, x, y);
  if (!hv) return threeStylePair(b, x, y);
  return { alg: `${hv.first.alg} ${hv.second.alg}`, display: `${hv.first.display} · ${hv.second.display}` };
}
/** Orozco's per-letter algs: as the first letter of a pair (into the helper) and as the second (out of it). */
export function orozcoLetter(b: number, h: number, x: number): { first: Alg | null; second: Alg | null } {
  const type = TYPE_OF[x] as PieceType;
  const cfg = { buffer: b, helper: h };
  if (samePiece(x, h)) return { first: null, second: null };
  return {
    first: customFor(orozcoHalfKey(type, cfg, x, "first"), pairEffect(b, x, h)) ?? threeStylePair(b, x, h),
    second: customFor(orozcoHalfKey(type, cfg, x, "second"), pairEffect(b, h, x)) ?? threeStylePair(b, h, x),
  };
}
export function ekaPair(b: number, h: number, x: number, y: number): Alg | null {
  const k = `eka${b}-${h}-${x}-${y}`;
  if (pairCache.has(k)) return pairCache.get(k)!;
  let r: Alg | null = null;
  if (samePiece(x, y)) r = threeStylePair(b, x, y);
  else if (x === h) r = threeStylePair(b, h, y);
  else {
    const fixedB = pieceOfSticker(b);
    const s = findSetup({
      map: [[x, h]],
      fixed: fixedB,
      accept: (e) => {
        const yy = e.inv[y]; // where y ends up after the setup
        return !samePiece(yy, h) && !samePiece(yy, b);
      },
    });
    if (s) {
      const yy = s.inv[y];
      const c = threeStylePair(b, h, yy);
      if (c) {
        const alg = mergeConj(s.text, c.alg);
        if (effectKey(algPerm(alg)) === effectKey(pairEffect(b, x, y))) r = { alg, display: alg };
      }
    }
    if (!r) r = threeStylePair(b, x, y);
  }
  pairCache.set(k, r);
  return r;
}

export function pairAlg(method: MethodId, cfg: BufferConfig, x: number, y: number): Alg | null {
  const type = TYPE_OF[x] as PieceType;
  const custom = customFor(customKey(method, type, cfg, x, y), pairEffect(cfg.buffer, x, y));
  if (custom) return custom;
  return defaultPairAlg(method, cfg, x, y);
}
export function defaultPairAlg(method: MethodId, cfg: BufferConfig, x: number, y: number): Alg | null {
  switch (method) {
    case "3style":
      return threeStylePair(cfg.buffer, x, y);
    case "orozco":
      return orozcoPair(cfg.buffer, cfg.helper!, x, y);
    case "eka":
      return ekaPair(cfg.buffer, cfg.helper!, x, y);
    default:
      return null;
  }
}

/** Validate a buffer config; returns an error message or null. */
export function validateConfig(type: PieceType, method: MethodId, cfg: BufferConfig): string | null {
  try {
    if (TYPE_OF[cfg.buffer] !== type) return "Buffer must be a " + type + " sticker.";
    if (method === "m2") { m2Helper(cfg.buffer); return null; }
    if (HAS_HELPER[method]) {
      if (cfg.helper === undefined) return "Pick a helper.";
      if (TYPE_OF[cfg.helper] !== type) return "Helper must be a " + type + " sticker.";
      if (samePiece(cfg.buffer, cfg.helper)) return "Buffer and helper must be different pieces.";
      if (method === "op") opSwap(type, cfg.buffer, cfg.helper);
    }
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

export { swapPerm };

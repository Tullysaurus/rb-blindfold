import type { Highlight } from "./cube/colors";
import {
  M2_PERM, METHOD_KIND, customKey, m2HalfKey, m2Helper, m2OpAlg, opDefaultAlg, opTargetAlg, orozcoHalfKey, orozcoLetter, pairAlg,
  type Alg, type BufferConfig, type MethodConfig, type MethodId,
} from "./cube/methods";
import { STICKERS, TYPE_OF, pieceStickers, samePiece, solved, type LetterScheme, type PieceType, type State } from "./cube/model";
import { algPerm, applyPerm, composePerm, effectKey, identity, invertPerm } from "./cube/moves";
import { pairEffect } from "./cube/search";
import { swapPerm } from "./cube/trace";

export interface Ctx {
  type: PieceType;
  method: MethodId;
  cfg: BufferConfig;
}
export function ctxFor(methods: MethodConfig, type: PieceType): Ctx {
  return type === "edge"
    ? { type, method: methods.edgeMethod, cfg: methods.edges[methods.edgeMethod] }
    : { type, method: methods.cornerMethod, cfg: methods.corners[methods.cornerMethod] };
}

/** Target stickers (not on the buffer piece), sorted by letter. */
export function targets(ctx: Ctx, scheme: LetterScheme): number[] {
  return STICKERS.map((s) => s.index)
    .filter((i) => TYPE_OF[i] === ctx.type && !samePiece(i, ctx.cfg.buffer))
    .sort((a, b) => (scheme[a] ?? "").localeCompare(scheme[b] ?? "") || a - b);
}

export const isPairMethod = (m: MethodId) => METHOD_KIND[m] === "pair";
export const caseKey = (ctx: Ctx, x: number, y?: number) => customKey(ctx.method, ctx.type, ctx.cfg, x, y);
export const validPair = (ctx: Ctx, x: number, y: number) => !samePiece(x, y);

export interface CaseAlg {
  main: Alg | null;
  /** extra named algs, e.g. Orozco into/out, M2 second-target variant */
  extra: Extra[];
}
/** An extra alg for a case. With `key`/`want` it can be replaced by the user. */
export interface Extra {
  label: string;
  alg: Alg | null;
  key?: string;
  want?: number[];
}

export function m2Ops(b: number, t: number) {
  const h = m2Helper(b);
  const Z = composePerm(invertPerm(swapPerm(b, h)), M2_PERM);
  const first = composePerm(swapPerm(b, t), Z);
  // as the second target of a pair: previous target was a regular one (use the helper as a stand-in)
  const prev = composePerm(swapPerm(b, h), Z);
  const second = composePerm(invertPerm(prev), composePerm(composePerm(swapPerm(b, h), swapPerm(b, t)), composePerm(Z, Z)));
  return { first, second };
}

export function caseAlg(ctx: Ctx, x: number, y?: number): CaseAlg {
  const { method, cfg, type } = ctx;
  try {
    if (method === "op") return { main: opTargetAlg(type, cfg.buffer, cfg.helper!, x), extra: [] };
    if (method === "m2") {
      const { first, second } = m2Ops(cfg.buffer, x);
      const a = m2OpAlg(cfg.buffer, x, first);
      // most targets: one alg works in either position of a pair
      if (effectKey(first) === effectKey(second)) return { main: a, extra: [] };
      // M-slice targets: the slice is flipped after an odd number of M2s, so the 2nd letter needs its own alg
      return {
        main: null,
        extra: [
          { label: "First in pair", alg: a, key: m2HalfKey(cfg.buffer, x, "first"), want: first },
          { label: "Second in pair", alg: m2OpAlg(cfg.buffer, x, second), key: m2HalfKey(cfg.buffer, x, "second"), want: second },
        ],
      };
    }
    if (y === undefined) {
      if (method === "orozco") {
        const l = orozcoLetter(cfg.buffer, cfg.helper!, x);
        const h = cfg.helper!;
        return {
          main: null,
          extra: [
            { label: "First in pair", alg: l.first, key: orozcoHalfKey(type, cfg, x, "first"), want: pairEffect(cfg.buffer, x, h) },
            { label: "Second in pair", alg: l.second, key: orozcoHalfKey(type, cfg, x, "second"), want: pairEffect(cfg.buffer, h, x) },
          ],
        };
      }
      return { main: null, extra: [] };
    }
    return { main: pairAlg(method, cfg, x, y), extra: [] };
  } catch {
    return { main: null, extra: [] };
  }
}

/** The state an alg solves (so playing the alg from it ends solved). */
export function caseState(alg: string | null | undefined): State {
  if (!alg) return solved();
  try {
    return applyPerm(solved(), invertPerm(algPerm(alg)));
  } catch {
    return solved();
  }
}

export function caseHighlight(ctx: Ctx, x: number, y?: number): Highlight {
  const ring = [ctx.cfg.buffer, x, ...(y !== undefined ? [y] : [])];
  const tint = new Set<number>();
  for (const r of ring) for (const j of pieceStickers(r)) if (!ring.includes(j)) tint.add(j);
  return { ring, tint: [...tint], focus: ring.slice(1) };
}

/** Check that an alg has exactly the wanted effect: returns an error or null. */
export function verifyAgainst(alg: string, want: number[]): string | null {
  let p: number[];
  try {
    p = algPerm(alg);
  } catch (e) {
    return (e as Error).message;
  }
  if (effectKey(p) === effectKey(want)) return null;
  const moved = identity().filter((i) => p[i] !== i).length;
  return `This alg doesn't do the right cycle (it moves ${moved} stickers).`;
}

/** Verify a custom alg for a case: returns an error or null. */
export function verifyCustom(ctx: Ctx, x: number, y: number | undefined, alg: string): string | null {
  let want: number[];
  if (y !== undefined) want = pairEffect(ctx.cfg.buffer, x, y);
  else if (ctx.method === "op") {
    const def = opDefaultAlg(ctx.type, ctx.cfg.buffer, ctx.cfg.helper!, x);
    want = algPerm(def.alg);
  } else if (ctx.method === "m2") {
    const { first, second } = m2Ops(ctx.cfg.buffer, x);
    if (effectKey(first) !== effectKey(second)) return "This target needs separate algs for the 1st and 2nd letter of a pair.";
    want = first;
  } else return "Custom algs aren't supported for this method.";
  return verifyAgainst(alg, want);
}

export const keyFor = (ctx: Ctx) => `${ctx.method}|${ctx.type}|${ctx.cfg.buffer}|${ctx.cfg.helper ?? "-"}`;

/** Text to start editing an alg from: the short display form (e.g. [R: T*]) when it's the same alg, else the full moves. */
export function editText(a: Alg | null | undefined): string {
  if (!a) return "";
  if (a.display === a.alg) return a.alg;
  try {
    if (effectKey(algPerm(a.display)) === effectKey(algPerm(a.alg))) return a.display;
  } catch {
    /* display isn't parseable */
  }
  return a.alg;
}

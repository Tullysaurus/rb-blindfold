import { NORMALS, STICKERS, STICKER_AT, keyOf, type State, type Vec3 } from "./model";

// A permutation in "pull" form: after applying, new[i] = old[perm[i]].
export type Perm = Int16Array | number[];

export const identity = (): number[] => STICKERS.map((s) => s.index);

/** Apply perm p to state s. */
export function applyPerm(s: State, p: Perm): State {
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[i] = s[p[i]];
  return out;
}
/** Perm equivalent to applying a then b. */
export function composePerm(a: Perm, b: Perm): number[] {
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[i] = a[b[i]];
  return out;
}
export function invertPerm(p: Perm): number[] {
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[p[i]] = i;
  return out;
}
/** Stable key describing a perm's effect (only moved stickers). */
export function effectKey(p: Perm): string {
  let k = "";
  for (let i = 0; i < 54; i++) if (p[i] !== i) k += i + ":" + p[i] + ",";
  return k;
}

// ---------- base moves ----------
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function rot(v: Vec3, n: Vec3): Vec3 {
  // -90 degrees about axis n (clockwise seen from +n)
  const cx: Vec3 = [n[1] * v[2] - n[2] * v[1], n[2] * v[0] - n[0] * v[2], n[0] * v[1] - n[1] * v[0]];
  const d = dot(n, v);
  return [0, 1, 2].map((i) => -cx[i] + n[i] * d) as Vec3;
}

export type LayerSpec = { axis: Vec3; pred: (p: Vec3) => boolean };
/** Axis (turn is clockwise seen from +axis) and which cubie positions move. */
export function layer(base: string): LayerSpec {
  const B = base.replace("w", "");
  const wide = base.endsWith("w") || /^[rludfb]$/.test(B);
  const U = B.toUpperCase();
  if (U === "M") return { axis: NORMALS.L, pred: (p) => p[0] === 0 };
  if (U === "E") return { axis: NORMALS.D, pred: (p) => p[1] === 0 };
  if (U === "S") return { axis: NORMALS.F, pred: (p) => p[2] === 0 };
  if (B === "x") return { axis: NORMALS.R, pred: () => true };
  if (B === "y") return { axis: NORMALS.U, pred: () => true };
  if (B === "z") return { axis: NORMALS.F, pred: () => true };
  const n = NORMALS[U as keyof typeof NORMALS];
  if (!n) throw new Error("Unknown move " + base);
  return { axis: n, pred: wide ? (p) => dot(p, n) >= 0 : (p) => dot(p, n) === 1 };
}

const BASE_PERM = new Map<string, number[]>();
function basePerm(base: string): number[] {
  let p = BASE_PERM.get(base);
  if (p) return p;
  const { axis, pred } = layer(base);
  // push: sticker i goes to j. pull: new[j] = old[i]
  p = identity();
  for (const s of STICKERS) {
    if (!pred(s.pos)) continue;
    const j = STICKER_AT.get(keyOf(rot(s.pos, axis), rot(s.normal, axis)))!;
    p[j] = s.index;
  }
  BASE_PERM.set(base, p);
  return p;
}

export interface Move {
  base: string; // e.g. "R", "Rw", "r", "M", "x"
  amount: 1 | 2 | 3; // quarter turns clockwise
}
const MOVE_RE = /^([UDRLFBMESudrlfbxyz])(w?)(2|3)?('?)$/;
export function parseMove(tok: string): Move {
  const t = tok.replace("’", "'");
  const m = MOVE_RE.exec(t);
  if (!m) throw new Error(`Can't read move "${tok}"`);
  let base = m[1] + m[2];
  if (m[2] && /[a-z]/.test(m[1])) throw new Error(`Can't read move "${tok}"`);
  if (m[2]) base = m[1] + "w";
  let amount = m[3] ? Number(m[3]) : 1;
  if (m[4]) amount = 4 - amount;
  return { base, amount: amount as 1 | 2 | 3 };
}
export function moveToString(m: Move): string {
  return m.base + (m.amount === 2 ? "2" : m.amount === 3 ? "'" : "");
}
const PERM_CACHE = new Map<string, number[]>();
export function movePerm(m: Move): number[] {
  const k = m.base + m.amount;
  let p = PERM_CACHE.get(k);
  if (p) return p;
  const b = basePerm(m.base);
  p = identity();
  for (let i = 0; i < m.amount % 4; i++) p = composePerm(p, b);
  PERM_CACHE.set(k, p);
  return p;
}
export const invertMove = (m: Move): Move => ({ base: m.base, amount: (m.amount === 2 ? 2 : 4 - m.amount) as 1 | 2 | 3 });

// ---------- alg parsing: commutators, conjugates, groups ----------
export type Node =
  | { kind: "move"; move: Move }
  | { kind: "seq"; items: Node[]; repeat?: number; paren?: boolean }
  | { kind: "comm"; a: Node; b: Node }
  | { kind: "conj"; a: Node; b: Node };

export class AlgParseError extends Error {}

function tokenize(src: string): string[] {
  const out: string[] = [];
  const s = src.replace(/[’`]/g, "'").replace(/\*/g, " ");
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if ("[](),:".includes(c)) { out.push(c); i++; continue; }
    let j = i;
    while (j < s.length && !/[\s\[\](),:]/.test(s[j])) j++;
    out.push(s.slice(i, j));
    i = j;
  }
  return out;
}

/** Parse algorithm text. Supports [A, B], [A: B], (group)N and plain moves. */
export function parseAlg(src: string): Node {
  const toks = tokenize(src);
  let pos = 0;
  const peek = () => toks[pos];
  function seq(stop: string[]): Node {
    const items: Node[] = [];
    while (pos < toks.length && !stop.includes(peek())) {
      const t = toks[pos];
      if (t === "[") {
        pos++;
        const a = seq([",", ":"]);
        const sep = toks[pos++];
        if (sep !== "," && sep !== ":") throw new AlgParseError("Expected , or : inside [ ]");
        const b = seq(["]"]);
        if (toks[pos++] !== "]") throw new AlgParseError("Missing ]");
        items.push({ kind: sep === "," ? "comm" : "conj", a, b });
      } else if (t === "(") {
        pos++;
        const inner = seq([")"]);
        if (toks[pos++] !== ")") throw new AlgParseError("Missing )");
        let repeat = 1;
        if (pos < toks.length && /^\d+$/.test(toks[pos])) {
          repeat = parseInt(toks[pos], 10);
          pos++;
        }
        items.push({ kind: "seq", items: inner.kind === "seq" ? inner.items : [inner], repeat, paren: true });
      } else if (t === "]" || t === ")" || t === "," || t === ":") {
        throw new AlgParseError(`Unexpected "${t}"`);
      } else {
        pos++;
        try {
          items.push({ kind: "move", move: parseMove(t) });
        } catch (e) {
          throw new AlgParseError((e as Error).message);
        }
      }
    }
    return { kind: "seq", items };
  }
  const n = seq([]);
  if (pos !== toks.length) throw new AlgParseError(`Unexpected "${toks[pos]}"`);
  return n;
}

export function flatten(n: Node): Move[] {
  switch (n.kind) {
    case "move":
      return [n.move];
    case "seq": {
      const one = n.items.flatMap(flatten);
      const r: Move[] = [];
      for (let i = 0; i < (n.repeat ?? 1); i++) r.push(...one);
      return r;
    }
    case "comm": {
      const a = flatten(n.a), b = flatten(n.b);
      return [...a, ...b, ...invertMoves(a), ...invertMoves(b)];
    }
    case "conj": {
      const a = flatten(n.a), b = flatten(n.b);
      return [...a, ...b, ...invertMoves(a)];
    }
  }
}
export const invertMoves = (ms: Move[]) => ms.slice().reverse().map(invertMove);

/** Parse + flatten + cancel adjacent same-layer moves. */
export function algMoves(src: string): Move[] {
  return simplify(flatten(parseAlg(src)));
}
export function simplify(ms: Move[]): Move[] {
  const out: Move[] = [];
  for (const m of ms) {
    const last = out[out.length - 1];
    if (last && last.base === m.base) {
      const a = (last.amount + m.amount) % 4;
      out.pop();
      if (a) out.push({ base: m.base, amount: a as 1 | 2 | 3 });
    } else out.push(m);
  }
  return out;
}
export const movesToString = (ms: Move[]) => ms.map(moveToString).join(" ");
export function algPerm(src: string | Move[]): number[] {
  const ms = typeof src === "string" ? algMoves(src) : src;
  let p = identity();
  for (const m of ms) p = composePerm(p, movePerm(m));
  return p;
}
export const applyAlg = (s: State, alg: string | Move[]) => applyPerm(s, algPerm(alg));
export const invertAlgString = (src: string) => movesToString(invertMoves(algMoves(src)));
export const moveCount = (src: string) => algMoves(src).filter((m) => !/^[xyz]$/.test(m.base)).length;

// ---------- trigger formatting ----------
const ADJ: Record<string, string> = { U: "RLFB", D: "RLFB", R: "UDFB", L: "UDFB", F: "UDRL", B: "UDRL" };
/** Wrap 4-move triggers like (R U R' U') and (R' F R F') in parentheses. */
export function withTriggers(movesStr: string): string {
  const toks = movesStr.trim().split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let i = 0;
  const q = (t: string) => /^[UDRLFB]'?$/.test(t);
  const face = (t: string) => t[0];
  const inv = (t: string) => (t.endsWith("'") ? t.slice(0, -1) : t + "'");
  while (i < toks.length) {
    const [a, b, c, d] = toks.slice(i, i + 4);
    if (d && q(a) && q(b) && c === inv(a) && d === inv(b) && ADJ[face(a)]?.includes(face(b))) {
      out.push(`(${a} ${b} ${c} ${d})`);
      i += 4;
    } else {
      out.push(toks[i]);
      i++;
    }
  }
  return out.join(" ");
}

/** Pretty-print a parsed alg back to bracket notation with triggers. */
export function formatNode(n: Node, top = true): string {
  switch (n.kind) {
    case "move":
      return moveToString(n.move);
    case "seq": {
      const inner = withTriggers(n.items.map((x) => formatNode(x, false)).join(" "));
      if (n.paren || (n.repeat ?? 1) > 1) return `(${inner})${(n.repeat ?? 1) > 1 ? n.repeat : ""}`;
      return inner;
    }
    case "comm":
      return `[${formatNode(n.a, false)}, ${formatNode(n.b, false)}]`;
    case "conj":
      return `[${formatNode(n.a, false)}: ${formatNode(n.b, false)}]`;
  }
  void top;
}
export const prettyAlg = (src: string) => formatNode(parseAlg(src));

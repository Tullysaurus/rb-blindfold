/* Generates src/data/comm-library.json: a verified alg for every edge/corner
 * 3-cycle, 2-flip and 2-twist. Run: npx tsx scripts/gen-library.ts */
import { writeFileSync } from "node:fs";
import { TYPE_OF, PIECE_OF, CENTERS } from "../src/lib/cube/model";
import { algPerm, composePerm, invertPerm, effectKey, movePerm, parseMove, moveToString, type Move } from "../src/lib/cube/moves";

const BASES = ["U", "D", "R", "L", "F", "B", "M", "E", "S"];
const MOVES: Move[] = BASES.flatMap((b) => [parseMove(b), parseMove(b + "'"), parseMove(b + "2")]);
const AXIS: Record<string, number> = { U: 0, D: 0, E: 0, R: 1, L: 1, M: 1, F: 2, B: 2, S: 2 };
const PEN: Record<string, number> = { U: 0, R: 0, D: 0.2, L: 0.4, F: 0.5, M: 0.3, B: 1.6, S: 1.4, E: 1.0 };
const mcost = (m: Move) => 1 + PEN[m.base] + (m.amount === 2 ? 0.15 : 0);

type Seq = { moves: Move[]; perm: number[]; inv: number[]; cost: number };
function seqs(maxLen: number): Seq[] {
  const out: Seq[] = [];
  const rec = (ms: Move[], perm: number[], cost: number) => {
    if (ms.length) out.push({ moves: ms.slice(), perm, inv: invertPerm(perm), cost });
    if (ms.length >= maxLen) return;
    for (const m of MOVES) {
      const last = ms[ms.length - 1];
      if (last && (last.base === m.base)) continue;
      // canonical order for commuting same-axis moves
      if (last && AXIS[last.base] === AXIS[m.base] && last.base > m.base) continue;
      ms.push(m);
      rec(ms, composePerm(perm, movePerm(m)), cost + mcost(m));
      ms.pop();
    }
  };
  rec([], Array.from({ length: 54 }, (_, i) => i), 0);
  return out;
}
const str = (ms: Move[]) => ms.map(moveToString).join(" ");

function classify(p: number[]): "edge3" | "corner3" | "flip2" | "twist2" | null {
  const moved: number[] = [];
  for (let i = 0; i < 54; i++) if (p[i] !== i) moved.push(i);
  if (!moved.length || moved.some((i) => CENTERS.includes(i))) return null;
  const t = TYPE_OF[moved[0]];
  if (moved.some((i) => TYPE_OF[i] !== t)) return null;
  const pieces = new Set(moved.map((i) => PIECE_OF[i]));
  // all stickers of touched pieces must be moved, and pieces map to pieces
  const per = t === "edge" ? 2 : 3;
  if (moved.length !== pieces.size * per) return null;
  const samePiecePerm = moved.every((i) => PIECE_OF[p[i]] === PIECE_OF[i]);
  if (pieces.size === 3 && !samePiecePerm) {
    // ensure it's a single 3-cycle of pieces
    const pi = [...pieces][0];
    const st = moved.find((i) => PIECE_OF[i] === pi)!;
    let x = st, n = 0;
    do { x = p[x]; n++; } while (x !== st && n < 10);
    // sticker orbit length 3 for edges/corners in a pure 3-cycle of pieces
    if (n !== 3) return null;
    return t === "edge" ? "edge3" : "corner3";
  }
  if (pieces.size === 2 && samePiecePerm) return t === "edge" ? "flip2" : "twist2";
  return null;
}

const best = new Map<string, { alg: string; cost: number; kind: string }>();
function offer(perm: number[], alg: string, cost: number) {
  const kind = classify(perm);
  if (!kind) return false;
  const k = effectKey(perm);
  const cur = best.get(k);
  if (!cur || cost < cur.cost) best.set(k, { alg, cost, kind });
  return true;
}

console.time("base");
const A = seqs(3);
const B1 = seqs(1).concat(seqs(2).filter((s) => s.moves.length === 2 && AXIS[s.moves[0].base] === AXIS[s.moves[1].base]));
for (const a of A) {
  for (const b of B1) {
    // [A, B] = A B A' B'
    const p = composePerm(composePerm(composePerm(a.perm, b.perm), a.inv), b.inv);
    offer(p, `[${str(a.moves)}, ${str(b.moves)}]`, 2 * a.cost + 2 * b.cost);
  }
}
console.timeEnd("base");

// flip / twist bases (verified by classify)
const FT = [
  "M' U M' U M' U M' U2 M' U M' U M' U M'",
  "(M' U)4 (M U)4",
  "M' U M' U M' U2 M U M U M U2",
  "R U R' U' R' r U R U' r'",
  "[(R' D' R D)2, U]", "[(R' D' R D)2, U2]", "[(R' D' R D)2, U']",
  "[(D' R' D R)2, U]", "[(D' R' D R)2, U2]", "[(D' R' D R)2, U']",
  "[(R' D R D')2, U]", "[(R F' R' F)2, U]",
];
for (const a of FT) {
  const p = algPerm(a);
  const k = classify(p);
  console.log("base", a, k);
  if (k === "flip2" || k === "twist2") offer(p, a, 20);
}

console.time("setups");
const S = seqs(2);
const base = [...best.entries()];
for (const [, v] of base) {
  const p = algPerm(v.alg);
  for (const s of S) {
    const q = composePerm(composePerm(s.perm, p), s.inv);
    offer(q, `[${str(s.moves)}: ${v.alg}]`, v.cost + 2 * s.cost + 0.5);
  }
}
console.timeEnd("setups");

const counts: Record<string, number> = {};
for (const v of best.values()) counts[v.kind] = (counts[v.kind] ?? 0) + 1;
console.log(counts, "targets: edge3 3520 corner3 3024 flip2 66 twist2 56");

if ((counts.flip2 ?? 0) < 66 || (counts.twist2 ?? 0) < 56 || (counts.edge3 ?? 0) < 3520 || (counts.corner3 ?? 0) < 3024) {
  console.time("setups3");
  const S3 = seqs(3).filter((s) => s.moves.length === 3);
  const base2 = [...best.values()].filter((v) => v.kind === "flip2" || v.kind === "twist2" || !v.alg.startsWith("[" ) || true);
  const seen = new Set(best.keys());
  for (const v of base2.slice(0, 3000)) {
    const p = algPerm(v.alg);
    for (const s of S3) {
      const q = composePerm(composePerm(s.perm, p), s.inv);
      const k = effectKey(q);
      if (seen.has(k)) continue;
      if (offer(q, `[${str(s.moves)}: ${v.alg}]`, v.cost + 2 * s.cost + 0.5)) seen.add(k);
    }
  }
  console.timeEnd("setups3");
  const c2: Record<string, number> = {};
  for (const v of best.values()) c2[v.kind] = (c2[v.kind] ?? 0) + 1;
  console.log(c2);
}

const algs = [...best.values()].sort((a, b) => a.kind.localeCompare(b.kind)).map((v) => v.alg);
writeFileSync("src/data/comm-library.json", JSON.stringify(algs));
console.log("wrote", algs.length);

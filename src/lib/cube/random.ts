import { CORNER_PIECES, EDGE_PIECES, STICKERS, solved, type State } from "./model";

type Rng = () => number;

// rotate each piece's cyclic sticker list to start at its reference sticker
// (U/D sticker; for E-slice edges the F/B sticker)
function refRotate(p: number[]): number[] {
  const isUD = (i: number) => STICKERS[i].face === "U" || STICKERS[i].face === "D";
  const isFB = (i: number) => STICKERS[i].face === "F" || STICKERS[i].face === "B";
  let k = p.findIndex(isUD);
  if (k < 0) k = p.findIndex(isFB);
  return p.slice(k).concat(p.slice(0, k));
}
const CP = CORNER_PIECES.map(refRotate);
const EP = EDGE_PIECES.map(refRotate);

function shuffle(n: number, rng: Rng): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function parity(perm: number[]): number {
  let s = 0;
  const seen = new Array(perm.length).fill(false);
  for (let i = 0; i < perm.length; i++) {
    if (seen[i]) continue;
    let j = i, len = 0;
    while (!seen[j]) { seen[j] = true; j = perm[j]; len++; }
    s += len - 1;
  }
  return s % 2;
}

export interface RandomOptions {
  corners?: boolean; // scramble corners (default true)
  edges?: boolean; // scramble edges (default true)
}

/** Uniformly random reachable state (optionally only one piece type). */
export function randomState(rng: Rng = Math.random, opts: RandomOptions = {}): State {
  const doC = opts.corners ?? true, doE = opts.edges ?? true;
  const cp = doC ? shuffle(8, rng) : [...Array(8).keys()];
  const ep = doE ? shuffle(12, rng) : [...Array(12).keys()];
  if (parity(cp) !== parity(ep)) {
    // fix by swapping two pieces of a scrambled type
    if (doE) [ep[0], ep[1]] = [ep[1], ep[0]];
    else [cp[0], cp[1]] = [cp[1], cp[0]];
  }
  const co = new Array(8).fill(0), eo = new Array(12).fill(0);
  if (doC) { let s = 0; for (let i = 0; i < 7; i++) { co[i] = Math.floor(rng() * 3); s += co[i]; } co[7] = (3 - (s % 3)) % 3; }
  if (doE) { let s = 0; for (let i = 0; i < 11; i++) { eo[i] = Math.floor(rng() * 2); s += eo[i]; } eo[11] = s % 2; }
  const st = solved();
  CP.forEach((pos, i) => { const q = CP[cp[i]]; q.forEach((lab, k) => (st[pos[(k + co[i]) % 3]] = lab)); });
  EP.forEach((pos, i) => { const q = EP[ep[i]]; q.forEach((lab, k) => (st[pos[(k + eo[i]) % 2]] = lab)); });
  return st;
}

/** Facelet string (URFDLB colors) for a state, as used by Kociemba solvers. */
export const toFacelets = (st: State) => st.map((lab) => STICKERS[lab].face).join("");

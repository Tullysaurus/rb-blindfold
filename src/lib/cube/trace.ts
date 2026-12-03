import { PIECE_OF, TYPE_OF, piecesOf, solved, type PieceType, type State } from "./model";
import { identity } from "./moves";

/** Rotate a piece's cyclic sticker list so it starts at sticker s. */
function rotFrom(s: number): number[] {
  const c = piecesOf(TYPE_OF[s] as PieceType)[PIECE_OF[s]];
  const k = c.indexOf(s);
  return c.slice(k).concat(c.slice(0, k));
}

/**
 * Pull-perm of the "swap model" op: exchange the piece at the buffer with the
 * piece at the target, aligning buffer sticker <-> target sticker.
 * Applying it to a state sends whatever is on the buffer sticker to the target sticker.
 */
export function swapPerm(buffer: number, target: number): number[] {
  const p = identity();
  const a = rotFrom(buffer), b = rotFrom(target);
  a.forEach((ai, k) => {
    p[b[k]] = ai;
    p[ai] = b[k];
  });
  return p;
}
export function applySwap(st: State, buffer: number, target: number): State {
  const n = st.slice();
  const a = rotFrom(buffer), b = rotFrom(target);
  a.forEach((ai, k) => {
    n[b[k]] = st[ai];
    n[ai] = st[b[k]];
  });
  return n;
}

const pieceSolved = (st: State, stickers: number[]) => stickers.every((i) => st[i] === i);

export interface TraceResult {
  targets: number[]; // sticker indices
  breaks: number; // cycle breaks
  inPlace: number; // flipped edges / twisted corners solved by a break
  bufferMisoriented: boolean;
}

/**
 * Natural memo for one piece type with a given buffer sticker.
 * Cycle breaks go to the first unsolved piece in `breakOrder` (sticker list),
 * preferring the earliest sticker of that piece in breakOrder.
 */
export function trace(state: State, type: PieceType, buffer: number, breakOrder?: number[]): TraceResult {
  const pieces = piecesOf(type);
  const bp = PIECE_OF[buffer];
  const order = (breakOrder ?? pieces.flat()).filter((i) => TYPE_OF[i] === type && PIECE_OF[i] !== bp);
  let st = state.slice();
  const targets: number[] = [];
  let breaks = 0, inPlace = 0, brk = -1, since = 0;
  for (let guard = 0; guard < 40; guard++) {
    // where does the sticker currently on the buffer belong? its label is its home.
    let h = st[buffer];
    if (PIECE_OF[h] === bp && TYPE_OF[h] === type) {
      const free = order.find((i) => !pieceSolved(st, pieces[PIECE_OF[i]]));
      if (free === undefined) break;
      h = free;
      breaks++;
      brk = PIECE_OF[free];
      since = -1;
    } else if (PIECE_OF[h] === brk) {
      if (since === 0) inPlace++;
      brk = -1;
    }
    since++;
    targets.push(h);
    st = applySwap(st, buffer, h);
  }
  return { targets, breaks, inPlace, bufferMisoriented: !pieceSolved(st, pieces[bp]) };
}

/** Apply a memo (list of target stickers) in the swap model. */
export function applyMemo(state: State, buffer: number, targets: number[]): State {
  let st = state;
  for (const t of targets) st = applySwap(st, buffer, t);
  return st;
}

/** True if this memo solves all pieces of the given type. */
export function memoSolvesType(state: State, type: PieceType, buffer: number, targets: number[]): boolean {
  if (targets.some((t) => TYPE_OF[t] !== type || PIECE_OF[t] === PIECE_OF[buffer])) return false;
  const st = applyMemo(state, buffer, targets);
  return piecesOf(type).every((p) => pieceSolved(st, p));
}

export interface ScrambleStats {
  corners: { targets: number; breaks: number; twists: number };
  edges: { targets: number; breaks: number; flips: number };
  parity: boolean;
}

/** Count misoriented-in-place pieces (independent of buffer choice). */
function inPlaceMisoriented(state: State, type: PieceType, buffer: number): number {
  const S0 = solved();
  return piecesOf(type).filter(
    (p) => PIECE_OF[p[0]] !== PIECE_OF[buffer] && p.every((i) => p.includes(state[i])) && !p.every((i) => state[i] === S0[i]),
  ).length;
}

export function scrambleStats(state: State, edgeBuffer: number, cornerBuffer: number): ScrambleStats {
  const e = trace(state, "edge", edgeBuffer);
  const c = trace(state, "corner", cornerBuffer);
  return {
    corners: { targets: c.targets.length, breaks: c.breaks, twists: inPlaceMisoriented(state, "corner", cornerBuffer) },
    edges: { targets: e.targets.length, breaks: e.breaks, flips: inPlaceMisoriented(state, "edge", edgeBuffer) },
    parity: c.targets.length % 2 === 1,
  };
}

// Sticker model of the 3x3 cube.
// 54 stickers, faces in Kociemba order U R F D L B, each face row-major as seen
// on the standard net (U with B at top, D with F at top, side faces with U on top).

export const FACES = ["U", "R", "F", "D", "L", "B"] as const;
export type Face = (typeof FACES)[number];
export type Vec3 = [number, number, number];

export const NORMALS: Record<Face, Vec3> = {
  U: [0, 1, 0],
  R: [1, 0, 0],
  F: [0, 0, 1],
  D: [0, -1, 0],
  L: [-1, 0, 0],
  B: [0, 0, -1],
};

function posOf(face: Face, r: number, c: number): Vec3 {
  const a = c - 1;
  const b = r - 1;
  const z = (v: number) => (v === 0 ? 0 : v); // avoid -0
  switch (face) {
    case "U":
      return [z(a), 1, z(b)];
    case "D":
      return [z(a), -1, z(-b)];
    case "F":
      return [z(a), z(-b), 1];
    case "B":
      return [z(-a), z(-b), -1];
    case "R":
      return [1, z(-b), z(-a)];
    case "L":
      return [-1, z(-b), z(a)];
  }
}

export interface Sticker {
  index: number;
  face: Face;
  pos: Vec3;
  normal: Vec3;
}

export const STICKERS: Sticker[] = [];
FACES.forEach((f, fi) => {
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++)
      STICKERS.push({ index: fi * 9 + r * 3 + c, face: f, pos: posOf(f, r, c), normal: NORMALS[f] });
});

export const keyOf = (p: Vec3, n: Vec3) => p.join(",") + "|" + n.join(",");
export const STICKER_AT = new Map(STICKERS.map((s) => [keyOf(s.pos, s.normal), s.index]));

export type PieceType = "edge" | "corner";

function buildPieces(kind: PieceType): number[][] {
  const m = new Map<string, number[]>();
  for (const s of STICKERS) {
    const nz = s.pos.filter((v) => v !== 0).length;
    if ((kind === "corner" && nz === 3) || (kind === "edge" && nz === 2)) {
      const k = s.pos.join(",");
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(s.index);
    }
  }
  return [...m.values()];
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Orders a corner's stickers cyclically (consistently for every corner). */
function cyclic(p: number[]): number[] {
  if (p.length === 2) return p;
  const [a, b, c] = p;
  const cr = cross(STICKERS[a].normal, STICKERS[b].normal);
  return dot(cr, STICKERS[a].pos) > 0 ? [a, b, c] : [a, c, b];
}

export const EDGE_PIECES = buildPieces("edge").map(cyclic);
export const CORNER_PIECES = buildPieces("corner").map(cyclic);
export const CENTERS = FACES.map((_, fi) => fi * 9 + 4);

export const PIECE_OF: number[] = new Array(54).fill(-1); // index into the type's piece list
export const TYPE_OF: (PieceType | "center")[] = new Array(54).fill("center");
EDGE_PIECES.forEach((p, pi) => p.forEach((i) => ((PIECE_OF[i] = pi), (TYPE_OF[i] = "edge"))));
CORNER_PIECES.forEach((p, pi) => p.forEach((i) => ((PIECE_OF[i] = pi), (TYPE_OF[i] = "corner"))));

export const piecesOf = (t: PieceType) => (t === "edge" ? EDGE_PIECES : CORNER_PIECES);
export const pieceStickers = (i: number): number[] =>
  TYPE_OF[i] === "center" ? [i] : piecesOf(TYPE_OF[i] as PieceType)[PIECE_OF[i]];
export const samePiece = (a: number, b: number) => TYPE_OF[a] === TYPE_OF[b] && TYPE_OF[a] !== "center" && PIECE_OF[a] === PIECE_OF[b];

/** Stickers of a type, ordered: the solved cube's face order. */
export const stickersOfType = (t: PieceType) => STICKERS.filter((s) => TYPE_OF[s.index] === t).map((s) => s.index);

export type State = number[]; // state[i] = label (home sticker index) of the sticker currently at position i
export const solved = (): State => STICKERS.map((s) => s.index);
export const isSolved = (s: State) => s.every((v, i) => v === i);
export const faceOfLabel = (label: number): Face => STICKERS[label].face;

const NAME_ORDER: Face[] = ["U", "D", "F", "B", "R", "L"];
/** Human name like "UF" (U sticker of the UF edge) or "FUR". Own face first. */
export function stickerName(i: number): string {
  const own = STICKERS[i].face;
  const others = pieceStickers(i)
    .filter((j) => j !== i)
    .map((j) => STICKERS[j].face)
    .sort((a, b) => NAME_ORDER.indexOf(a) - NAME_ORDER.indexOf(b));
  return own + others.join("");
}
/** Piece name in standard order, e.g. "UFR". */
export function pieceName(i: number): string {
  return pieceStickers(i)
    .map((j) => STICKERS[j].face)
    .sort((a, b) => NAME_ORDER.indexOf(a) - NAME_ORDER.indexOf(b))
    .join("");
}
export function stickerByName(name: string): number {
  const s = STICKERS.find((st) => TYPE_OF[st.index] !== "center" && stickerName(st.index) === name);
  if (s) return s.index;
  // allow any order after the first face
  const own = name[0];
  const rest = name.slice(1).split("").sort().join("");
  const t = STICKERS.find(
    (st) =>
      TYPE_OF[st.index] !== "center" &&
      st.face === own &&
      stickerName(st.index).slice(1).split("").sort().join("") === rest,
  );
  if (!t) throw new Error("Unknown sticker " + name);
  return t.index;
}

// ---------- Letter schemes ----------
export type LetterScheme = Record<number, string>; // sticker index -> letter

const SPEFFZ_FACE_ORDER: Face[] = ["U", "L", "F", "R", "B", "D"];
export function speffz(): LetterScheme {
  const m: LetterScheme = {};
  SPEFFZ_FACE_ORDER.forEach((f, fi) => {
    const off = FACES.indexOf(f) * 9;
    [0, 2, 8, 6].forEach((p, k) => (m[off + p] = String.fromCharCode(65 + fi * 4 + k)));
    [1, 5, 7, 3].forEach((p, k) => (m[off + p] = String.fromCharCode(65 + fi * 4 + k)));
  });
  return m;
}

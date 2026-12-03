import { STICKERS, type Face } from "./model";

export const FACE_COLORS: Record<Face, string> = {
  U: "#F4F5F7",
  R: "#E5484D",
  F: "#2FA36B",
  D: "#F2D21B",
  L: "#F76B15",
  B: "#3E6BE0",
};
export const labelColor = (label: number) => FACE_COLORS[STICKERS[label].face];

export interface Highlight {
  ring: number[]; // sticker positions to ring
  tint: number[]; // positions to tint faintly
  focus?: number[]; // stickers auto-rotation should favour (targets)
}

import type { Highlight } from "./cube/colors";
import { METHOD_KIND, MethodError, type MethodConfig } from "./cube/methods";
import { STICKERS, TYPE_OF, pieceStickers, stickerName, type LetterScheme, type State } from "./cube/model";
import { algMoves, algPerm, movesToString, withTriggers } from "./cube/moves";
import { NAMED_ALGS } from "./cube/search";
import { PERM_NAMES } from "./cube/methods";
import { buildSolution, type Solution, type Step } from "./cube/solution";

/** Stickers sorted by letter: cycle breaks go to the earliest letter. */
export function breakOrder(scheme: LetterScheme): number[] {
  return STICKERS.map((s) => s.index)
    .filter((i) => TYPE_OF[i] !== "center")
    .sort((a, b) => (scheme[a] ?? "~").localeCompare(scheme[b] ?? "~") || a - b);
}

export function solve(state: State, methods: MethodConfig, scheme: LetterScheme, memo?: { edges: number[]; corners: number[] }): { solution: Solution | null; error: string | null } {
  try {
    return { solution: buildSolution(state, methods, { breakOrder: breakOrder(scheme), memo }), error: null };
  } catch (e) {
    if (e instanceof MethodError) return { solution: null, error: e.message };
    return { solution: null, error: (e as Error).message };
  }
}

/** Ring the buffer and target stickers, tint the rest of those pieces. Parity: tint what moves. */
export function highlightFor(steps: Step[]): Highlight {
  const ring = new Set<number>();
  const tint = new Set<number>();
  const focus: number[] = [];
  for (const s of steps) {
    if (s.targets.length) {
      if (s.buffer >= 0) ring.add(s.buffer);
      s.targets.forEach((t) => (ring.add(t), focus.push(t)));
    } else {
      const p = algPerm(s.alg);
      p.forEach((v, i) => {
        if (v !== i && TYPE_OF[i] !== "center") tint.add(i);
      });
    }
  }
  for (const r of ring) for (const j of pieceStickers(r)) if (!ring.has(j)) tint.add(j);
  return { ring: [...ring], tint: [...tint], focus };
}

export interface Stop {
  start: number; // step index
  end: number; // exclusive
}
/** Group steps into the stops Space advances through. */
export function makeStops(sol: Solution, by: "target" | "pair", methods: MethodConfig): Stop[] {
  const stops: Stop[] = [];
  let i = 0;
  for (const ph of sol.phases) {
    const n = ph.steps.length;
    const kind = ph.kind === "edge" ? METHOD_KIND[methods.edgeMethod] : ph.kind === "corner" ? METHOD_KIND[methods.cornerMethod] : "pair";
    const step = by === "pair" && kind === "target" ? 2 : 1;
    for (let k = 0; k < n; k += step) stops.push({ start: i + k, end: i + Math.min(n, k + step) });
    i += n;
  }
  return stops;
}

export const stepLetters = (s: Step, scheme: LetterScheme) => s.targets.map((t) => scheme[t] ?? "?").join("");
export const stepNames = (s: Step) => s.targets.map(stickerName).join(", ");

/** Full move sequence with triggers in parentheses. */
export function expanded(alg: string): string {
  try {
    return withTriggers(movesToString(algMoves(alg)));
  } catch {
    return alg;
  }
}

/** Named algs (T, Y*, Ja, ...) used inside a display string, with their moves. */
export function namedIn(display: string): [string, string][] {
  const all: Record<string, string> = { ...NAMED_ALGS, ...PERM_NAMES };
  const out: [string, string][] = [];
  for (const [name, alg] of Object.entries(all)) {
    if (name === "M2") continue;
    const re = new RegExp(`(^|[\\s:\\[])${name.replace(/[*]/g, "\\*")}(?=$|[\\s\\]])`);
    if (re.test(display)) out.push([name, alg]);
  }
  return out;
}

export const fmtMs = (ms: number) => {
  if (!isFinite(ms)) return "DNF";
  const s = ms / 1000;
  if (s < 60) return s.toFixed(2);
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(2).padStart(5, "0")}`;
};

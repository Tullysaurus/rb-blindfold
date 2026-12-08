import type { Highlight } from "./cube/colors";
import { METHOD_KIND, MethodError, type MethodConfig, type MethodId } from "./cube/methods";
import { STICKERS, TYPE_OF, pieceStickers, stickerName, type LetterScheme, type State } from "./cube/model";
import { algMoves, algPerm, flatten, movesToString, parseAlg, withTriggers, type Node } from "./cube/moves";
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
export function makeStops(sol: Solution, by: "target" | "pair"): Stop[] {
  const stops: Stop[] = [];
  let i = 0;
  for (const ph of sol.phases) {
    const n = ph.steps.length;
    for (let k = 0; k < n; ) {
      let e = k + 1;
      const p = ph.steps[k].pair;
      if (by === "pair" && p !== undefined) while (e < n && ph.steps[e].pair === p) e++;
      stops.push({ start: i + k, end: i + e });
      k = e;
    }
    i += n;
  }
  return stops;
}

/** Methods where every step is a whole pair, so "target by target" isn't possible. */
export const targetStepping = (m: MethodId) => METHOD_KIND[m] === "target" || m === "orozco";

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

/** Named algs (T*, Y*, Ja*, your own, ...) used inside an alg, with their moves. */
export function namedIn(display: string): [string, string][] {
  const out = new Map<string, string>();
  const walk = (n: Node) => {
    if (n.kind === "named") {
      if (!out.has(n.name)) out.set(n.name, movesToString(flatten(n.body)));
      walk(n.body);
    } else if (n.kind === "seq") n.items.forEach(walk);
    else if (n.kind === "comm" || n.kind === "conj") { walk(n.a); walk(n.b); }
  };
  try {
    walk(parseAlg(display));
  } catch {
    /* not parseable: nothing to explain */
  }
  return [...out];
}

export const fmtMs = (ms: number) => {
  if (!isFinite(ms)) return "DNF";
  const s = ms / 1000;
  if (s < 60) return s.toFixed(2);
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(2).padStart(5, "0")}`;
};

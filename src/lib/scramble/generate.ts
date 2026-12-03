import { isSolved, solved, type State } from "../cube/model";
import { applyAlg, invertAlgString, algPerm, applyPerm, invertPerm } from "../cube/moves";
import { randomState, toFacelets } from "../cube/random";
import { scrambleStats } from "../cube/trace";

export interface ScrambleOptions {
  type: "full" | "edges" | "corners";
  wca: boolean;
  easy: { enabled: boolean; noParity: boolean; noFlipsTwists: boolean; maxOneBreak: boolean };
  edgeBuffer: number;
  cornerBuffer: number;
}
export interface GeneratedScramble {
  scramble: string;
  rotation: string; // rotation that brings the cube back to white top / green front
  state: State; // cube state after scramble + rotation
}

const ROTS = ["", "x", "x2", "x'", "y", "y2", "y'", "z", "z2", "z'"];
const WIDE_A = ["", "Rw", "Rw2", "Rw'", "Fw", "Fw'"];
const WIDE_B = ["", "Uw", "Uw2", "Uw'"];

export function rotationToStandard(scramble: string): string {
  const st = applyAlg(solved(), scramble);
  let best: string | null = null;
  for (const a of ROTS)
    for (const b of ROTS) {
      const r = [a, b].filter(Boolean).join(" ");
      const s = r ? applyAlg(st, r) : st;
      const centersOk = [4, 13, 22, 31, 40, 49].every((c) => s[c] === c);
      if (centersOk && (best === null || r.length < best.length)) best = r;
    }
  return best ?? "";
}

function acceptable(st: State, o: ScrambleOptions): boolean {
  if (!o.easy.enabled) return true;
  const s = scrambleStats(st, o.edgeBuffer, o.cornerBuffer);
  if (o.easy.noParity && s.parity) return false;
  if (o.easy.noFlipsTwists && (s.edges.flips > 0 || s.corners.twists > 0)) return false;
  if (o.easy.maxOneBreak && (s.edges.breaks > 1 || s.corners.breaks > 1)) return false;
  return true;
}

export function pickState(o: ScrambleOptions, rng = Math.random): State {
  for (let i = 0; i < 5000; i++) {
    const st = randomState(rng, { corners: o.type !== "edges", edges: o.type !== "corners" });
    if (acceptable(st, o)) return st;
  }
  return randomState(rng, { corners: o.type !== "edges", edges: o.type !== "corners" });
}

/**
 * Build a scramble for a target state. `solve` is a Kociemba solver taking a facelet string.
 * With WCA orientation, random wide moves are appended; the target state is what you see
 * after doing the scramble and then the returned rotation.
 */
export function buildScramble(target: State, o: ScrambleOptions, solve: (facelets: string) => string, rng = Math.random): GeneratedScramble {
  let suffix = "";
  if (o.wca) {
    suffix = [WIDE_A[Math.floor(rng() * WIDE_A.length)], WIDE_B[Math.floor(rng() * WIDE_B.length)]].filter(Boolean).join(" ");
  }
  const rotation = suffix ? rotationToStandard(suffix) : "";
  // (suffix + rotation) keeps centers fixed; the solver must reach `pre` with pre * (suffix rotation) = target
  const tail = [suffix, rotation].filter(Boolean).join(" ");
  const pre = tail ? applyPerm(target, invertPerm(algPerm(tail))) : target;
  const sol = isSolved(pre) ? "" : solve(toFacelets(pre));
  const body = sol.trim() ? invertAlgString(sol) : "";
  const scramble = [body, suffix].filter(Boolean).join(" ");
  const check = applyAlg(solved(), [scramble, rotation].filter(Boolean).join(" ") || "x4");
  if (check.join(",") !== target.join(",")) throw new Error("Scramble verification failed");
  return { scramble, rotation, state: target };
}

import { solveTime, type SolveRecord } from "./store";

export function mean(xs: number[]): number {
  if (!xs.length) return NaN;
  if (xs.some((x) => !isFinite(x))) return Infinity;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

/** Mean of 3 ending at each index (Infinity if any DNF). */
export function mo3At(solves: SolveRecord[], end: number): number {
  if (end < 2) return NaN;
  return mean(solves.slice(end - 2, end + 1).map(solveTime));
}

export interface BldStats {
  count: number;
  best: number;
  mo3: number;
  bestMo3: number;
  success: number; // 0..1
  avgMemo: number;
  avgExec: number;
  causes: [string, number][];
}

export function bldStats(solves: SolveRecord[]): BldStats {
  const times = solves.map(solveTime);
  const ok = solves.filter((s) => s.penalty !== "dnf");
  let bestMo3 = Infinity;
  for (let i = 2; i < solves.length; i++) bestMo3 = Math.min(bestMo3, mo3At(solves, i));
  const causes = new Map<string, number>();
  for (const s of solves) if (s.penalty === "dnf") causes.set(s.dnfCause || "Untagged", (causes.get(s.dnfCause || "Untagged") ?? 0) + 1);
  return {
    count: solves.length,
    best: times.length ? Math.min(...times) : NaN,
    mo3: solves.length >= 3 ? mo3At(solves, solves.length - 1) : NaN,
    bestMo3: solves.length >= 3 ? bestMo3 : NaN,
    success: solves.length ? ok.length / solves.length : NaN,
    avgMemo: ok.length ? ok.reduce((a, s) => a + s.memoMs, 0) / ok.length : NaN,
    avgExec: ok.length ? ok.reduce((a, s) => a + s.execMs, 0) / ok.length : NaN,
    causes: [...causes.entries()].sort((a, b) => b[1] - a[1]),
  };
}

export const DNF_CAUSES = ["Memo error", "Execution error", "Lost track of targets", "Parity mistake", "Cube pop / lockup", "Misorientation", "Other"];

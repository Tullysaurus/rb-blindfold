"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { METHOD_NAMES, type MethodConfig } from "@/lib/cube/methods";
import type { LetterScheme, State } from "@/lib/cube/model";
import { algMoves, applyAlg, invertMove, moveToString, withTriggers, type Move } from "@/lib/cube/moves";
import type { Solution, Step } from "@/lib/cube/solution";
import { expanded, highlightFor, makeStops, namedIn, stepLetters, stepNames } from "@/lib/practice";
import { useApp } from "@/lib/store";
import Cube3D, { type CubeAnim } from "./Cube3D";
import NetView from "./NetView";
import { Card, Icons } from "./ui";

interface Props {
  solution: Solution;
  scheme: LetterScheme;
  methods: MethodConfig;
  keyboard?: boolean;
  resetKey?: string; // changes when the scramble changes
}

const KIND_TITLE = { edge: "Edges", corner: "Corners", parity: "Parity" } as const;

function stepTitle(s: Step, scheme: LetterScheme) {
  if (!s.targets.length) return s.title ?? "Parity";
  const l = stepLetters(s, scheme);
  return `${s.targets.length > 1 ? "Pair" : "Target"} ${l}`;
}

const safeMoves = (alg: string): Move[] => {
  try {
    return algMoves(alg);
  } catch {
    return [];
  }
};

/** An alg's moves with triggers in parentheses; the move at `at` is marked as next, earlier ones as done. */
function MoveTokens({ moves, at }: { moves: Move[]; at: number | null }) {
  const toks = withTriggers(moves.map(moveToString).join(" ")).split(/\s+/).filter(Boolean);
  if (toks.length !== moves.length || at === null) return <span className="alg-sub">{toks.join(" ")}</span>;
  return (
    <span className="alg-sub">
      {toks.map((t, i) => (
        <span key={i}>
          {i > 0 && " "}
          <span className={i < at ? "mv-done" : i === at ? "mv-next" : undefined}>{t}</span>
        </span>
      ))}
    </span>
  );
}

export default function SolutionPlayer({ solution, scheme, keyboard = true }: Props) {
  const settings = useApp((s) => s.settings);
  const { cube, practice } = settings;
  const stops = useMemo(() => makeStops(solution, practice.stepBy), [solution, practice.stepBy]);
  const stepMoves = useMemo(() => solution.steps.map((s) => safeMoves(s.alg)), [solution]);
  const [cur, setCur] = useState(0);
  /** moves of the current stop already played (move-by-move stepping) */
  const [mv, setMv] = useState(0);
  const [anim, setAnim] = useState<CubeAnim | null>(null);
  const [animN, setAnimN] = useState(0);
  const [hover, setHover] = useState<{ step: number; rect: DOMRect } | null>(null);
  const steps = solution.steps;

  const done = cur >= stops.length;
  const stop = done ? null : stops[cur];
  const stopSteps = stop ? steps.slice(stop.start, stop.end) : [];
  const movesOf = (k: number): Move[] => (k < stops.length ? stepMoves.slice(stops[k].start, stops[k].end).flat() : []);
  const curMoves = movesOf(cur);
  const startState = stop ? solution.states[stop.start] : solution.states[steps.length];
  const shownState = useMemo(
    () => (mv && stop ? applyAlg(solution.states[stop.start], movesOf(cur).slice(0, mv)) : startState),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cur, mv, solution],
  );

  const playAnim = (from: State, moves: Move[]) => {
    if (!practice.animate || !moves.length) return setAnim(null);
    setAnimN((n) => n + 1);
    setAnim({ key: `adv-${cur}-${mv}-${animN}`, from, alg: moves.map(moveToString).join(" "), tps: cube.speed });
  };

  /** Jump to a stop (whole target/pair). Animates the rest of the current one when going forward by one. */
  const go = (to: number, animate: boolean) => {
    const t = Math.max(0, Math.min(stops.length, to));
    setHover(null);
    if (animate && t === cur + 1 && stop) playAnim(shownState, curMoves.slice(mv));
    else setAnim(null);
    setCur(t);
    setMv(0);
  };
  /** Back one target/pair: to the start of this one first if part of it was played. */
  const back = () => (mv ? go(cur, false) : go(cur - 1, false));

  /** One move forward or back. */
  const moveStep = (dir: 1 | -1) => {
    setHover(null);
    if (dir === 1) {
      if (!stop) return;
      playAnim(shownState, [curMoves[mv]].filter(Boolean));
      if (mv + 1 >= curMoves.length) {
        setCur(cur + 1);
        setMv(0);
      } else setMv(mv + 1);
    } else {
      if (mv > 0) {
        playAnim(shownState, [invertMove(curMoves[mv - 1])]);
        setMv(mv - 1);
      } else if (cur > 0) {
        const prev = movesOf(cur - 1);
        playAnim(shownState, prev.length ? [invertMove(prev[prev.length - 1])] : []);
        setCur(cur - 1);
        setMv(Math.max(0, prev.length - 1));
      }
    }
  };

  const keysRef = useRef({ go, back, moveStep, cur });
  useLayoutEffect(() => {
    keysRef.current = { go, back, moveStep, cur };
  });
  useEffect(() => {
    if (!keyboard) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [role=radiogroup], [role=dialog]")) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = keysRef.current;
      if (e.code === "Space" || e.key === "Enter") {
        e.preventDefault();
        if (e.shiftKey) k.back();
        else k.go(k.cur + 1, true);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        k.moveStep(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        k.moveStep(-1);
      } else if (e.key === "Escape") k.go(0, false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keyboard]);

  const hoverStep = hover ? steps[hover.step] : null;
  const highlight = useMemo(
    () => (hoverStep ? highlightFor([hoverStep]) : stopSteps.length ? highlightFor(stopSteps) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hoverStep, cur, stops],
  );
  const effAnim: CubeAnim | null = hover && practice.hoverPreview
    ? { key: `hover-${hover.step}`, from: solution.states[hover.step], alg: steps[hover.step].alg, tps: cube.previewSpeed, loop: true, delay: cube.hoverDelay }
    : anim;
  const cubeState = hover && practice.hoverPreview ? solution.states[hover.step] : shownState;
  const hlBase = hover ? solution.states[hover.step] : startState;
  const letters = cube.letters ? scheme : null;

  const startHover = (step: number, el: HTMLElement) => {
    setAnim(null);
    setHover({ step, rect: el.getBoundingClientRect() });
  };
  const jumpTo = (step: number) => {
    const k = stops.findIndex((s) => step >= s.start && step < s.end);
    if (k >= 0) go(k, false);
  };

  // chips by phase
  const firsts = solution.phases.map((_, pi) => solution.phases.slice(0, pi).reduce((a, p) => a + p.steps.length, 0));
  const phaseCards = solution.phases.map((ph, pi) => {
    const first = firsts[pi];
    const methodName = ph.method === "parity" ? "" : METHOD_NAMES[ph.method];
    const count = ph.kind === "parity" ? `${ph.steps.length} alg${ph.steps.length > 1 ? "s" : ""}` : `${ph.steps.reduce((a, s) => a + s.targets.length, 0)} targets`;
    // visual groups: one box per memo pair
    const groups: number[][] = [];
    ph.steps.forEach((s, k) => {
      const prev = k ? ph.steps[k - 1] : null;
      if (prev && s.pair !== undefined && prev.pair === s.pair) groups[groups.length - 1].push(first + k);
      else groups.push([first + k]);
    });
    return (
      <Card key={pi} title={`${pi + 1} · ${KIND_TITLE[ph.kind]}`} aside={[methodName, count].filter(Boolean).join(" · ")}>
        <div className="pairs">
          {groups.map((g) => {
            const active = stop && g.some((i) => i >= stop.start && i < stop.end);
            return (
              <div key={g[0]} className={"pair" + (active ? " active" : "")}>
                {g.flatMap((i) => {
                  const s = steps[i];
                  const isDone = stop ? i < stop.start : true;
                  const isNow = !!stop && i >= stop.start && i < stop.end;
                  const labels = s.targets.length ? s.targets.map((t) => scheme[t] ?? "?") : [s.title === "Parity" ? "Parity" : s.title ?? "Alg"];
                  return labels.map((l, j) => (
                    <button
                      key={`${i}-${j}`}
                      type="button"
                      className={"tchip" + (isDone ? " done" : "") + (isNow ? " now" : "") + (hover?.step === i ? " hover" : "") + (s.targets.length ? "" : " parity")}
                      aria-label={`${stepTitle(s, scheme)}: ${s.display}`}
                      onMouseEnter={(e) => startHover(i, e.currentTarget)}
                      onMouseLeave={() => setHover(null)}
                      onFocus={(e) => startHover(i, e.currentTarget)}
                      onBlur={() => setHover(null)}
                      onClick={() => jumpTo(i)}
                    >
                      {l}
                    </button>
                  ));
                })}
              </div>
            );
          })}
        </div>
      </Card>
    );
  });
  const hasParity = solution.phases.some((p) => p.kind === "parity");

  const main = stopSteps[0];
  const named = stopSteps.flatMap((s) => namedIn(s.display));
  const view = cube.view;

  return (
    <div className="grid-2">
      <div className="stack" style={{ gap: 16 }}>
        <Card>
          <div className="spread">
            <div className="stack" style={{ gap: 2 }}>
              <span className="small muted">
                {done ? "Done" : `Step ${cur + 1} of ${stops.length} · ${KIND_TITLE[main.kind]}`}
              </span>
              <span style={{ fontSize: 18, fontWeight: 700 }}>
                {done ? (
                  <span style={{ color: "var(--green)", display: "inline-flex", gap: 8, alignItems: "center" }}>
                    <Icons.Check /> Solved
                  </span>
                ) : (
                  <>
                    {stopSteps.map((s, k) => (
                      <span key={k}>
                        {k > 0 && " · "}
                        {s.targets.length ? (
                          <>
                            {s.targets.length > 1 ? "Pair " : "Target "}
                            <span className="mono" style={{ color: "var(--accent)" }}>{stepLetters(s, scheme)}</span>
                          </>
                        ) : (
                          s.title ?? "Parity"
                        )}
                      </span>
                    ))}
                    {main.targets.length > 0 && <span className="small muted" style={{ fontWeight: 500 }}> · {stopSteps.map(stepNames).join(", ")}</span>}
                  </>
                )}
              </span>
            </div>
            {!done && main.buffer >= 0 && (
              <span className="pill">
                Buffer <span className="mono" style={{ color: "var(--text)" }}>{scheme[main.buffer]}</span>
              </span>
            )}
          </div>
          {(view === "3d" || view === "both") && (
            <div className="cube-stage">
              <Cube3D state={cubeState} highlight={highlight} highlightBase={hlBase} letters={letters} anim={effAnim} autoRotate={cube.autoRotate} />
            </div>
          )}
          {(view === "net" || view === "both") && (
            <div style={{ display: "flex", justifyContent: "center" }}>
              <NetView state={cubeState} cell={view === "net" ? 30 : 18} letters={letters} highlight={highlight} />
            </div>
          )}
          {!done && (
            <div className="alg-box">
              {stopSteps.map((s, k) => {
                const before = stepMoves.slice(stop!.start, stop!.start + k).reduce((a, m) => a + m.length, 0);
                const n = stepMoves[stop!.start + k].length;
                const at = mv < before ? -1 : Math.min(n, mv - before);
                return (
                  <div key={k} style={{ marginTop: k ? 8 : 0 }}>
                    {s.half && <div className="tiny muted" style={{ fontFamily: "var(--font-sans)" }}>{s.half === "first" ? "First in pair" : "Second in pair"}</div>}
                    <span className="alg-main">{s.display}</span>
                    <br />
                    <MoveTokens moves={stepMoves[stop!.start + k]} at={mv ? at : null} />
                  </div>
                );
              })}
              {curMoves.length > 0 && (
                <div className="tiny muted" style={{ marginTop: 6, fontFamily: "var(--font-sans)" }}>
                  Move {mv} of {curMoves.length} · <kbd>←</kbd>/<kbd>→</kbd> one move, <kbd>Enter</kbd> next {practice.stepBy === "pair" ? "pair" : "target"}
                </div>
              )}
              {named.length > 0 && (
                <div className="tiny muted" style={{ marginTop: 6, fontFamily: "var(--font-sans)" }}>
                  {[...new Map(named).entries()].map(([n, a]) => (
                    <div key={n}>
                      <span className="mono" style={{ color: "var(--text)" }}>{n}</span> = <span className="mono">{expanded(a)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={stops.length} aria-valuenow={cur} aria-label="Solution progress">
            <div style={{ width: `${stops.length ? (cur / stops.length) * 100 : 100}%` }} />
          </div>
          <div className="spread">
            <button type="button" className="btn small" onClick={back} disabled={cur === 0 && mv === 0}>
              <Icons.Left /> Back
            </button>
            <button type="button" className="btn small ghost" onClick={() => go(0, false)} disabled={cur === 0 && mv === 0}>
              Reset
            </button>
            <button type="button" className="btn small primary" onClick={() => go(cur + 1, true)} disabled={done}>
              Next step <Icons.Right />
            </button>
          </div>
          <div className="spread">
            <button type="button" className="btn small ghost" onClick={() => moveStep(-1)} disabled={cur === 0 && mv === 0} aria-label="Previous move">
              <Icons.Left /> Move
            </button>
            <button type="button" className="btn small ghost" onClick={() => moveStep(1)} disabled={done} aria-label="Next move">
              Move <Icons.Right />
            </button>
          </div>
        </Card>
      </div>
      <div className="stack" style={{ gap: 16 }}>
        {phaseCards}
        {!hasParity && (
          <Card title="Parity" aside="None this scramble">
            <p className="small muted" style={{ margin: 0 }}>
              With an odd number of corner targets, a parity step appears here.
            </p>
          </Card>
        )}
        <p className="small muted" style={{ margin: 0 }}>
          Hover any letter to preview its alg on the cube. Click to jump to that step.
        </p>
      </div>
      {hover && hoverStep && (
        <div
          className="popover"
          role="tooltip"
          style={{
            top: Math.min(hover.rect.bottom + 8, window.innerHeight - 200),
            left: Math.max(12, Math.min(hover.rect.left - 20, window.innerWidth - 352)),
          }}
        >
          <div className="spread">
            <span className="mono" style={{ fontSize: 20, fontWeight: 700 }}>
              {hoverStep.targets.length ? stepLetters(hoverStep, scheme) : hoverStep.title ?? "Parity"}{" "}
              <span className="small muted" style={{ fontWeight: 500 }}>{stepNames(hoverStep)}</span>
            </span>
            {practice.hoverPreview && (
              <span className="tiny" style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--blue)" }}>
                <span className="pulse-dot" />
                Previewing on cube
              </span>
            )}
          </div>
          <div className="mono" style={{ fontSize: 16, color: "var(--blue)", fontWeight: 700, overflowWrap: "anywhere" }}>{hoverStep.display}</div>
          <div className="mono tiny muted" style={{ lineHeight: 1.6 }}>{expanded(hoverStep.alg)}</div>
        </div>
      )}
    </div>
  );
}

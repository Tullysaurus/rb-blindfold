"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { METHOD_NAMES, type MethodConfig } from "@/lib/cube/methods";
import type { LetterScheme } from "@/lib/cube/model";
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

export default function SolutionPlayer({ solution, scheme, methods, keyboard = true }: Props) {
  const settings = useApp((s) => s.settings);
  const { cube, practice } = settings;
  const stops = useMemo(() => makeStops(solution, practice.stepBy, methods), [solution, practice.stepBy, methods]);
  const [cur, setCur] = useState(0);
  const [anim, setAnim] = useState<CubeAnim | null>(null);
  const [animN, setAnimN] = useState(0);
  const [hover, setHover] = useState<{ step: number; rect: DOMRect } | null>(null);
  const steps = solution.steps;

  const done = cur >= stops.length;
  const stop = done ? null : stops[cur];
  const stopSteps = stop ? steps.slice(stop.start, stop.end) : [];
  const shownState = stop ? solution.states[stop.start] : solution.states[steps.length];

  const go = (to: number, animate: boolean) => {
    const t = Math.max(0, Math.min(stops.length, to));
    setHover(null);
    if (animate && practice.animate && t === cur + 1 && stop) {
      setAnimN((n) => n + 1);
      setAnim({ key: `adv-${cur}-${animN}`, from: solution.states[stop.start], alg: stopSteps.map((s) => s.alg).join(" "), tps: cube.speed });
    } else setAnim(null);
    setCur(t);
  };

  const goRef = useRef(go);
  const curRef = useRef(cur);
  useLayoutEffect(() => {
    goRef.current = go;
    curRef.current = cur;
  });
  useEffect(() => {
    if (!keyboard) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select")) return;
      if (e.code === "Space") {
        e.preventDefault();
        goRef.current(curRef.current + (e.shiftKey ? -1 : 1), !e.shiftKey);
      } else if (e.key === "Escape") goRef.current(0, false);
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
    // visual groups: pair methods = one box per step; target methods = two steps per box
    const groups: number[][] = [];
    const perBox = ph.steps.every((s) => s.targets.length <= 1) && ph.kind !== "parity" ? 2 : 1;
    for (let k = 0; k < ph.steps.length; k += perBox) groups.push(Array.from({ length: Math.min(perBox, ph.steps.length - k) }, (_, j) => first + k + j));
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
              <Cube3D state={cubeState} highlight={highlight} letters={letters} anim={effAnim} autoRotate={cube.autoRotate} />
            </div>
          )}
          {(view === "net" || view === "both") && (
            <div style={{ display: "flex", justifyContent: "center" }}>
              <NetView state={cubeState} cell={view === "net" ? 30 : 18} letters={letters} highlight={highlight} />
            </div>
          )}
          {!done && (
            <div className="alg-box">
              {stopSteps.map((s, k) => (
                <div key={k} style={{ marginTop: k ? 8 : 0 }}>
                  <span className="alg-main">{s.display}</span>
                  <br />
                  <span className="alg-sub">{expanded(s.alg)}</span>
                </div>
              ))}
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
            <button type="button" className="btn small" onClick={() => go(cur - 1, false)} disabled={cur === 0}>
              <Icons.Left /> Back
            </button>
            <button type="button" className="btn small ghost" onClick={() => go(0, false)} disabled={cur === 0}>
              Reset
            </button>
            <button type="button" className="btn small primary" onClick={() => go(cur + 1, true)} disabled={done}>
              Next step <Icons.Right />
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

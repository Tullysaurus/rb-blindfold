"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CubeViewBlock, HIDDEN_TIME, HideTimerToggle, MethodsBlock, ScrambleBar, ScrambleBlock } from "@/components/blocks";
import Cube3D from "@/components/Cube3D";
import NetView from "@/components/NetView";
import { PageLayout } from "@/components/Shell";
import SolutionPlayer from "@/components/SolutionPlayer";
import { Card, Hr, Icons, Kbd } from "@/components/ui";
import { useKey } from "@/hooks/useKey";
import { TYPE_OF, type LetterScheme, type PieceType } from "@/lib/cube/model";
import { defaultMemo, relabelSwap } from "@/lib/cube/solution";
import { memoSolvesType } from "@/lib/cube/trace";
import { breakOrder, fmtMs, solve } from "@/lib/practice";
import { useScramble } from "@/lib/scramble/client";
import { useApp } from "@/lib/store";

type Phase = "ready" | "memo" | "recall" | "review";
type Status = "idle" | "wrong" | "right";

/** Letters typed -> sticker indices of a type (null if a letter isn't a sticker of that type). */
function parseMemo(text: string, type: PieceType, scheme: LetterScheme): number[] | null {
  const letters = text.toUpperCase().replace(/[^A-Z]/g, "").split("");
  const out: number[] = [];
  for (const l of letters) {
    const i = Object.keys(scheme).map(Number).find((k) => TYPE_OF[k] === type && scheme[k] === l);
    if (i === undefined) return null;
    out.push(i);
  }
  return out;
}
const pairUp = (s: string) => s.replace(/(.{2})/g, "$1 ").trim();

export default function MemorizeView() {
  const settings = useApp((s) => s.settings);
  const addMemo = useApp((s) => s.addMemo);
  const history = useApp((s) => s.memoHistory);
  const { scramble, next } = useScramble("memorize");
  const scheme = settings.scheme;
  const m = settings.methods;
  const eb = m.edges[m.edgeMethod].buffer, cb = m.corners[m.cornerMethod].buffer;

  const [phase, setPhase] = useState<Phase>("ready");
  const [t0, setT0] = useState(0);
  const [memoMs, setMemoMs] = useState(0);
  const [now, setNow] = useState(0);
  const [text, setText] = useState({ corner: "", edge: "" });
  const [status, setStatus] = useState<Record<PieceType, Status>>({ corner: "idle", edge: "idle" });
  const [shake, setShake] = useState<Record<PieceType, number>>({ corner: 0, edge: 0 });
  const [attempts, setAttempts] = useState(0);
  const [gaveUp, setGaveUp] = useState(false);
  const cornerRef = useRef<HTMLInputElement>(null);
  const edgeRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState<PieceType>("corner");

  const types: PieceType[] = useMemo(() => {
    const t = settings.scramble.type;
    return t === "edges" ? ["edge"] : t === "corners" ? ["corner"] : ["corner", "edge"];
  }, [settings.scramble.type]);

  // reset on a new scramble
  useEffect(() => {
    setPhase("ready");
    setText({ corner: "", edge: "" });
    setStatus({ corner: "idle", edge: "idle" });
    setAttempts(0);
    setGaveUp(false);
  }, [scramble?.key]);

  useEffect(() => {
    if (phase !== "memo") return;
    const id = setInterval(() => setNow(performance.now()), 50);
    return () => clearInterval(id);
  }, [phase]);

  const reference = useMemo(() => {
    if (!scramble) return null;
    const bo = breakOrder(scheme);
    const d = defaultMemo(scramble.state, m, bo);
    return { corner: d.corners, edge: d.edges };
  }, [scramble, scheme, m]);
  /** a memo is right if it solves the pieces, or (edges, parity accounted for) solves them with the parity edges swapped */
  const memoOk = useCallback((type: PieceType, p: number[]) => {
    if (!scramble) return false;
    const buffer = type === "edge" ? eb : cb;
    if (memoSolvesType(scramble.state, type, buffer, p)) return true;
    const ep = m.edgeParity[m.edgeMethod];
    return type === "edge" && ep.account && p.length % 2 === 0 && memoSolvesType(relabelSwap(scramble.state, ep.swap[0], ep.swap[1]), "edge", eb, p);
  }, [scramble, m, eb, cb]);

  const startMemo = () => {
    if (phase !== "ready" || !scramble) return;
    const t = performance.now();
    setT0(t);
    setNow(t);
    setPhase("memo");
  };
  const doneMemorizing = () => {
    if (phase !== "memo") return;
    setMemoMs(performance.now() - t0);
    setPhase("recall");
    setTimeout(() => (types[0] === "corner" ? cornerRef : edgeRef).current?.focus(), 30);
  };

  const parsed = (type: PieceType) => parseMemo(text[type], type, scheme);
  const check = () => {
    if (!scramble || phase !== "recall") return;
    const st = { ...status };
    let allOk = true;
    for (const type of types) {
      const p = parsed(type);
      const ok = !!p && memoOk(type, p);
      st[type] = ok ? "right" : "wrong";
      if (!ok) {
        allOk = false;
        setShake((s) => ({ ...s, [type]: s[type] + 1 }));
      }
    }
    setStatus(st);
    setAttempts((a) => a + 1);
    if (allOk) {
      addMemo({ date: Date.now(), ms: memoMs, correct: attempts === 0, attempts: attempts + 1 });
      setPhase("review");
    } else {
      const firstBad = types.find((t) => st[t] === "wrong");
      (firstBad === "corner" ? cornerRef : edgeRef).current?.focus();
    }
  };
  const giveUp = () => {
    addMemo({ date: Date.now(), ms: memoMs, correct: false, attempts: attempts + 1 });
    setGaveUp(true);
    setPhase("review");
  };

  // the memo timer starts when the key is released; holding it does nothing more
  const [armed, setArmed] = useState(false);
  const isGo = (e: KeyboardEvent) => e.code === "Space" || e.key === "Enter";
  useKey((e) => {
    if (e.key === "n" || e.key === "N") next();
    if (!isGo(e)) return;
    if (phase === "ready" || phase === "memo") e.preventDefault();
    if (e.repeat) return;
    if (phase === "ready") setArmed(true);
    else if (phase === "memo") doneMemorizing();
  });
  useKey(
    (e) => {
      if (!isGo(e)) return;
      if (phase === "ready" || phase === "memo") e.preventDefault();
      if (armed && phase === "ready") startMemo();
      setArmed(false);
    },
    true,
    "keyup",
  );

  // memo used for the review walkthrough: the user's if valid
  const userMemo = useMemo(() => {
    if (!scramble || gaveUp) return undefined;
    const c = parseMemo(text.corner, "corner", scheme), e = parseMemo(text.edge, "edge", scheme);
    const cOk = !!c && memoOk("corner", c);
    const eOk = !!e && memoOk("edge", e);
    if (!reference) return undefined;
    return { corners: cOk ? c! : reference.corner, edges: eOk ? e! : reference.edge };
  }, [scramble, gaveUp, text, scheme, memoOk, reference]);
  const review = useMemo(
    () => (phase === "review" && scramble ? solve(scramble.state, m, scheme, userMemo) : null),
    [phase, scramble, m, scheme, userMemo],
  );

  const elapsed = phase === "memo" ? now - t0 : phase === "ready" ? 0 : memoMs;
  const recent = history.slice(-12);
  const acc = history.length ? Math.round((history.filter((h) => h.correct).length / history.length) * 100) : null;
  const avg = history.length ? history.reduce((a, h) => a + h.ms, 0) / history.length : null;

  const showCube = settings.memorize.showCube && phase === "memo";
  const view = settings.memorize.view;
  const letters = (b: boolean) => (b ? scheme : null);

  const keypad = (
    <div className="keypad show-mobile" aria-label="Letter keypad">
      {"ABCDEFGHIJKLMNOPQRSTUVWX".split("").map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => setText((t) => ({ ...t, [focused]: t[focused] + l }))}
        >
          {l}
        </button>
      ))}
      <button type="button" style={{ gridColumn: "span 3" }} onClick={() => setText((t) => ({ ...t, [focused]: t[focused].slice(0, -1) }))}>
        ⌫
      </button>
      <button type="button" style={{ gridColumn: "span 3", background: "var(--accent)", color: "var(--accent-ink)" }} onClick={check}>
        Check
      </button>
    </div>
  );

  const input = (type: PieceType, label: string) => {
    const p = parsed(type);
    const n = p ? p.length : 0;
    const ref = reference?.[type].length ?? 0;
    return (
      <div className="field" key={type}>
        <div className="spread">
          <label className="field-label" htmlFor={`memo-${type}`} style={{ fontSize: 14, color: "var(--text)", fontWeight: 600 }}>
            {label}
          </label>
          <span className="tiny muted">
            {status[type] === "wrong" ? <span style={{ color: "var(--red)" }}>That memo doesn&apos;t solve the {type}s</span> : status[type] === "right" ? <span style={{ color: "var(--green)" }}>Correct</span> : `${n} letters${phase === "review" ? ` · reference ${ref}` : ""}`}
          </span>
        </div>
        <input
          key={`${type}-${shake[type]}`}
          id={`memo-${type}`}
          ref={type === "corner" ? cornerRef : edgeRef}
          className={"memo-input" + (status[type] === "wrong" ? " wrong shake" : status[type] === "right" ? " right" : "")}
          value={pairUp(text[type].toUpperCase().replace(/[^A-Z]/g, ""))}
          onChange={(e) => {
            setText((t) => ({ ...t, [type]: e.target.value }));
            setStatus((s) => ({ ...s, [type]: "idle" }));
          }}
          onFocus={() => setFocused(type)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (type === "corner" && types.includes("edge") && document.activeElement === cornerRef.current && !text.edge) edgeRef.current?.focus();
              else check();
            }
          }}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          inputMode="none"
          readOnly={phase === "review"}
          aria-invalid={status[type] === "wrong"}
        />
      </div>
    );
  };

  const sidebar = (
    <>
      <MethodsBlock />
      <Hr />
      <ScrambleBlock />
      <Hr />
      <CubeViewBlock lettersKey="memorize" />
      <Hr />
      <HideTimerToggle />
      <Hr />
      <div className="label">Your memo</div>
      <div className="stat-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <div className="stat">
          <span className="k">Accuracy</span>
          <span className="v">{acc === null ? "–" : acc + "%"}</span>
        </div>
        <div className="stat">
          <span className="k">Avg memo</span>
          <span className="v">{avg === null ? "–" : fmtMs(avg)}</span>
        </div>
      </div>
      {recent.length > 0 && (
        <div className="row" style={{ gap: 4 }} aria-label="Recent attempts">
          {recent.map((h, i) => (
            <span key={i} title={`${fmtMs(h.ms)} · ${h.correct ? "first try" : "missed"}`} style={{ width: 14, height: 14, borderRadius: 4, background: h.correct ? "var(--green)" : "var(--red)", opacity: 0.85 }} />
          ))}
        </div>
      )}
    </>
  );

  return (
    <PageLayout sidebar={sidebar} top={<ScrambleBar mode="memorize" hidden={phase === "recall"} showStats={phase === "review"} />}>
      <div className="grid-2">
        <Card
          title={phase === "ready" ? "Get ready" : phase === "memo" ? "Memorize" : phase === "recall" ? "Recall" : gaveUp ? "Answer" : "Correct"}
          aside={
            <span className="mono" style={{ fontSize: 15, color: phase === "memo" ? "var(--accent)" : "var(--muted)" }}>
              {phase === "memo" && settings.timer.hide ? HIDDEN_TIME : fmtMs(elapsed)}
            </span>
          }
        >
          {phase === "ready" && (
            <button
              type="button"
              onClick={startMemo}
              disabled={!scramble}
              style={{ background: "var(--bg)", border: "1px dashed var(--border)", borderRadius: 12, padding: "56px 20px", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}
            >
              <span style={{ fontSize: 20, fontWeight: 700, color: armed ? "var(--green)" : undefined }}>{armed ? "Release to start" : "Scramble your cube, then start"}</span>
              <span className="small muted">
                <span className="hide-mobile">Press <Kbd>Space</Kbd> or <Kbd>Enter</Kbd>, or click here. </span>
                <span className="show-mobile">Tap here. </span>
                The memo timer starts{settings.memorize.showCube ? " and the virtual cube appears" : ""} when you do.
              </span>
            </button>
          )}
          {phase === "memo" && (
            <>
              {showCube ? (
                <>
                  {scramble && (view === "3d" || view === "both") && (
                    <div className="cube-stage" style={{ maxWidth: 420 }}>
                      <Cube3D state={scramble.state} letters={letters(settings.memorize.lettersCube)} autoRotate={false} />
                    </div>
                  )}
                  {(view === "net" || view === "both") && (
                    <div style={{ display: "flex", justifyContent: "center" }}>
                      {scramble && <NetView state={scramble.state} cell={view === "net" ? 30 : 20} letters={letters(settings.memorize.lettersNet)} />}
                    </div>
                  )}
                </>
              ) : (
                <p className="muted" style={{ margin: 0 }}>
                  Memorize from your physical cube. The scramble is above.
                </p>
              )}
              <p className="small muted" style={{ margin: 0 }}>
                Trace {types.map((t) => (t === "corner" ? "corners" : "edges")).join(", then ")} from your buffers. When you&apos;re ready, the cube hides and you type your memo.
              </p>
              <button type="button" className="btn primary" onClick={doneMemorizing} disabled={!scramble}>
                Done memorizing <Kbd>Space</Kbd>
              </button>
            </>
          )}
          {phase !== "memo" && (
            <>
              {types.includes("corner") && input("corner", "Corners")}
              {types.includes("edge") && input("edge", "Edges")}
              {phase === "recall" && (
                <>
                  {keypad}
                  <div className="spread">
                    <button type="button" className="btn ghost small" onClick={giveUp}>
                      Show answer
                    </button>
                    <button type="button" className="btn primary" onClick={check}>
                      <Icons.Check /> Check <Kbd>Enter</Kbd>
                    </button>
                  </div>
                  <p className="tiny muted" style={{ margin: 0 }}>
                    Any memo that solves the pieces counts, including different cycle breaks. Spaces are optional.
                  </p>
                </>
              )}
              {phase === "review" && reference && (
                <>
                  <div className="alg-box small" style={{ fontSize: 14 }}>
                    {types.map((t) => (
                      <div key={t}>
                        <span className="muted">{t === "corner" ? "Corners" : "Edges"} reference: </span>
                        {pairUp(reference[t].map((i) => scheme[i]).join(""))}
                      </div>
                    ))}
                  </div>
                  <div className="spread">
                    <span className="small muted">
                      {gaveUp ? "Revealed" : attempts === 1 ? "First try" : `${attempts} tries`} · memo {fmtMs(memoMs)}
                    </span>
                    <button type="button" className="btn primary" onClick={() => next()}>
                      Next scramble <Kbd>N</Kbd>
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </Card>
        {phase === "review" && (
          <Card title="Recent memo times">
            {history.length === 0 ? (
              <div className="empty">No attempts yet</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Memo</th>
                    <th>Result</th>
                  </tr>
                </thead>
                <tbody>
                  {history.slice(-8).reverse().map((h, i) => (
                    <tr key={h.date} style={{ cursor: "default" }}>
                      <td>{history.length - i}</td>
                      <td>{fmtMs(h.ms)}</td>
                      <td style={{ color: h.correct ? "var(--green)" : "var(--red)" }}>{h.correct ? "first try" : h.attempts > 1 ? `${h.attempts} tries` : "missed"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        )}
      </div>
      {phase === "review" && review?.solution && scramble && (
        <>
          <h2 style={{ margin: "8px 0 0", fontSize: 18 }}>Walk through {gaveUp ? "the reference memo" : "your memo"}</h2>
          <SolutionPlayer key={`${scramble.key}-${settings.practice.stepBy}-${JSON.stringify(settings.methods)}`} solution={review.solution} scheme={scheme} methods={m} resetKey={scramble.key + "-review"} />
        </>
      )}
    </PageLayout>
  );
}


"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { HIDDEN_TIME, HideTimerToggle, MethodsBlock, ScrambleBar, ScrambleBlock } from "@/components/blocks";
import { PageLayout } from "@/components/Shell";
import SplitChart from "@/components/SplitChart";
import { Card, Hr, Icons, Kbd, Label, Toggle } from "@/components/ui";
import { fmtMs } from "@/lib/practice";
import { nextScramble, useScramble } from "@/lib/scramble/client";
import { bldStats, DNF_CAUSES } from "@/lib/stats";
import { solveTime, useApp, type Penalty, type SolveRecord } from "@/lib/store";

type TState = "idle" | "holding" | "ready" | "memo" | "exec";

export default function SolveView() {
  const settings = useApp((s) => s.settings);
  const update = useApp((s) => s.updateSettings);
  const allSolves = useApp((s) => s.solves);
  const sessions = useApp((s) => s.sessions);
  const currentSession = useApp((s) => s.currentSession);
  const { addSolve, patchSolve, deleteSolve, newSession, renameSession, deleteSession, set } = useApp.getState();
  const { scramble } = useScramble("solve");

  const solves = useMemo(() => allSolves.filter((s) => s.session === currentSession), [allSolves, currentSession]);
  const stats = useMemo(() => bldStats(solves), [solves]);

  const [ts, setTsState] = useState<TState>("idle");
  const [t0, setT0] = useState(0);
  const [t1, setT1] = useState(0);
  const [now, setNow] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const holdStart = useRef(0);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tsRef = useRef<TState>("idle");
  const memoArmed = useRef(false);
  const setTs = (v: TState) => {
    tsRef.current = v;
    setTsState(v);
  };

  useEffect(() => {
    if (ts !== "memo" && ts !== "exec") return;
    let raf = 0;
    const loop = () => {
      setNow(performance.now());
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [ts]);

  const last = solves[solves.length - 1];
  const sel = solves.find((s) => s.id === selected) ?? null;

  const press = () => {
    const s = tsRef.current;
    if (s === "idle") {
      setTs("holding");
      holdStart.current = performance.now();
      holdTimer.current = setTimeout(() => tsRef.current === "holding" && setTs("ready"), settings.solve.holdMs);
    } else if (s === "memo") {
      // the solve phase starts when the key is released
      memoArmed.current = true;
    } else if (s === "exec") {
      const end = performance.now();
      setTs("idle");
      if (scramble) {
        addSolve({
          scramble: scramble.scramble,
          rotation: scramble.rotation,
          memoMs: Math.round(t1 - t0),
          execMs: Math.round(end - t1),
          penalty: "ok",
          stats: scramble.stats,
          methods: `${settings.methods.edgeMethod}/${settings.methods.cornerMethod}`,
        });
      }
      setNow(end);
      void nextScramble("solve");
    }
  };
  const release = () => {
    const s = tsRef.current;
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (s === "ready") {
      const t = performance.now();
      setT0(t);
      setTs("memo");
    } else if (s === "holding") setTs("idle");
    else if (s === "memo" && memoArmed.current) {
      memoArmed.current = false;
      setT1(performance.now());
      setTs("exec");
    }
  };
  const cancel = () => {
    memoArmed.current = false;
    if (tsRef.current === "memo" || tsRef.current === "exec") setTs("idle");
  };

  const setPenalty = (p: Penalty) => last && patchSolve(last.id, { penalty: p, dnfCause: p === "dnf" ? last.dnfCause : undefined });

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select")) return;
      const running = tsRef.current === "memo" || tsRef.current === "exec";
      if (e.code === "Space") {
        e.preventDefault();
        if (!e.repeat) press();
      } else if (running && e.key === "Escape") cancel();
      else if (tsRef.current === "exec" && !e.metaKey && !e.ctrlKey) press();
      else if (tsRef.current === "idle") {
        if (e.key === "n" || e.key === "N") void nextScramble("solve");
        if (e.key === "1") setPenalty("ok");
        if (e.key === "2") setPenalty("+2");
        if (e.key === "3") setPenalty("dnf");
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        release();
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  });

  const running = ts === "memo" || ts === "exec";
  const memoNow = ts === "memo" ? now - t0 : ts === "exec" ? t1 - t0 : last?.memoMs ?? 0;
  const execNow = ts === "exec" ? now - t1 : ts === "memo" ? 0 : last?.execMs ?? 0;
  const total = ts === "idle" || ts === "holding" || ts === "ready" ? (last ? solveTime(last) : 0) : memoNow + execNow;
  const hideTime = running && settings.timer.hide;
  const lastText = !running && last ? (last.penalty === "dnf" ? "DNF" : fmtMs(total) + (last.penalty === "+2" ? "+" : "")) : fmtMs(total);

  const sidebar = (
    <>
      <Label>Session</Label>
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <select className="select" style={{ flex: 1 }} value={currentSession} aria-label="Session" onChange={(e) => set(() => ({ currentSession: e.target.value }))}>
          {sessions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <button type="button" className="icon-btn" aria-label="New session" title="New session" onClick={() => newSession(`Session ${sessions.length + 1}`)}>
          +
        </button>
      </div>
      <div className="row" style={{ gap: 6 }}>
        <button
          type="button"
          className="btn small ghost"
          onClick={() => {
            const n = prompt("Session name", sessions.find((s) => s.id === currentSession)?.name);
            if (n) renameSession(currentSession, n);
          }}
        >
          Rename
        </button>
        <button
          type="button"
          className="btn small ghost danger"
          onClick={() => {
            if (confirm("Delete this session and its solves?")) deleteSession(currentSession);
          }}
        >
          Delete
        </button>
      </div>
      <Hr />
      <MethodsBlock />
      <Hr />
      <ScrambleBlock />
      <Hr />
      <Label>Timer</Label>
      <HideTimerToggle />
      <Toggle label="Hide scramble while timing" checked={settings.solve.hideScramble} onChange={(v) => update((s) => void (s.solve.hideScramble = v))} />
      <div className="field">
        <label className="field-label" htmlFor="hold">Hold to start (ms)</label>
        <input id="hold" className="input mono" type="number" min={0} max={1500} step={50} value={settings.solve.holdMs} onChange={(e) => update((s) => void (s.solve.holdMs = Math.max(0, Number(e.target.value) || 0)))} />
      </div>
    </>
  );

  const color = ts === "holding" ? "var(--red)" : ts === "ready" ? "var(--green)" : "var(--text)";
  const statCell = (k: string, v: string) => (
    <div className="stat" key={k}>
      <span className="k">{k}</span>
      <span className="v">{v}</span>
    </div>
  );
  const f = (x: number) => (isNaN(x) ? "–" : fmtMs(x));

  return (
    <PageLayout sidebar={sidebar} top={<ScrambleBar mode="solve" hidden={running && settings.solve.hideScramble} showStats={!running} />}>
      <section
        className="card"
        style={{ alignItems: "center", gap: 10, padding: "28px 20px", touchAction: "none", userSelect: "none", WebkitUserSelect: "none", cursor: "pointer" }}
        onTouchStart={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          e.preventDefault();
          press();
        }}
        onTouchEnd={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          e.preventDefault();
          release();
        }}
        aria-live="polite"
      >
        <span className="phase-label" style={{ color: ts === "memo" ? "var(--memo)" : ts === "exec" ? "var(--exec)" : "var(--muted)" }}>
          {ts === "memo" ? "Memorizing" : ts === "exec" ? "Solving" : ts === "ready" ? "Release to start memo" : ts === "holding" ? "Hold…" : last ? "Last solve" : "Ready"}
        </span>
        <div className="timer" style={{ color }}>{ts === "idle" || ts === "holding" || ts === "ready" ? (last ? lastText : "0.00") : hideTime ? HIDDEN_TIME : fmtMs(total)}</div>
        <div className="row" style={{ gap: 20, justifyContent: "center" }}>
          <span className="mono" style={{ color: "var(--memo)" }}>
            memo {hideTime ? HIDDEN_TIME : fmtMs(memoNow)}
          </span>
          <span className="mono" style={{ color: "var(--exec)" }}>
            exec {hideTime && ts === "exec" ? HIDDEN_TIME : fmtMs(execNow)}
          </span>
        </div>
        {!running && (
          <p className="small muted" style={{ margin: 0, textAlign: "center" }}>
            <span className="hide-mobile">
              Hold <Kbd>Space</Kbd> and release to start memo. Press and release <Kbd>Space</Kbd> to start solving, any key to stop.
            </span>
            <span className="show-mobile">Hold and release to start memo. Tap to start solving, tap again to stop.</span>
          </p>
        )}
        {running && <p className="small muted" style={{ margin: 0 }}>{ts === "memo" ? "Press and release Space (or tap) when the blindfold goes on" : "Any key or tap stops the timer"} · Esc cancels</p>}
        {!running && last && (
          <div className="row" style={{ justifyContent: "center", marginTop: 6 }}>
            {(["ok", "+2", "dnf"] as Penalty[]).map((p, i) => (
              <button key={p} type="button" className={"btn small" + (last.penalty === p ? " primary" : "")} onClick={() => setPenalty(p)}>
                {p === "ok" ? "OK" : p.toUpperCase()} <Kbd>{i + 1}</Kbd>
              </button>
            ))}
            {last.penalty === "dnf" && (
              <select className="select" style={{ height: 34 }} aria-label="DNF cause" value={last.dnfCause ?? ""} onChange={(e) => patchSolve(last.id, { dnfCause: e.target.value || undefined })}>
                <option value="">Why was it a DNF?</option>
                {DNF_CAUSES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            )}
          </div>
        )}
      </section>

      <div className="grid-2">
        <Card title="Statistics" aside={`${stats.count} solves`}>
          <div className="stat-grid">
            {statCell("Best single", f(stats.best))}
            {statCell("Mean of 3", f(stats.mo3))}
            {statCell("Best mo3", f(stats.bestMo3))}
            {statCell("Success rate", isNaN(stats.success) ? "–" : Math.round(stats.success * 100) + "%")}
            {statCell("Avg memo", f(stats.avgMemo))}
            {statCell("Avg execution", f(stats.avgExec))}
          </div>
          {stats.causes.length > 0 && (
            <div className="stack" style={{ gap: 6 }}>
              <span className="small muted">DNF causes</span>
              {stats.causes.map(([c, n]) => (
                <div key={c} className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
                  <span className="small" style={{ width: 150, flex: "0 0 auto" }}>{c}</span>
                  <div style={{ flex: 1, height: 8, borderRadius: 4, background: "var(--bg)" }}>
                    <div style={{ width: `${(n / stats.causes[0][1]) * 100}%`, height: "100%", borderRadius: 4, background: "var(--red)", opacity: 0.8 }} />
                  </div>
                  <span className="mono small">{n}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card title="Memo vs execution" aside="Last 50">
          <SplitChart solves={solves.slice(-50)} offset={Math.max(0, solves.length - 50)} />
        </Card>
      </div>

      <div className="grid-2">
        <Card title="Solves">
          {solves.length === 0 ? (
            <div className="empty">No solves in this session yet.</div>
          ) : (
            <div style={{ maxHeight: 380, overflow: "auto" }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Total</th>
                    <th>Memo</th>
                    <th>Exec</th>
                    <th>mo3</th>
                  </tr>
                </thead>
                <tbody>
                  {solves
                    .map((s, i) => ({ s, i }))
                    .reverse()
                    .map(({ s, i }) => (
                      <SolveRow key={s.id} s={s} i={i} solves={solves} sel={selected === s.id} onSel={() => setSelected(selected === s.id ? null : s.id)} />
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        {sel && (
          <Card title={`Solve ${solves.indexOf(sel) + 1}`} aside={new Date(sel.date).toLocaleString()}>
            <div className="alg-box small">
              {sel.scramble}
              {sel.rotation && <div className="muted">then {sel.rotation}</div>}
            </div>
            <div className="stat-grid">
              {statCell("Total", sel.penalty === "dnf" ? "DNF" : fmtMs(solveTime(sel)))}
              {statCell("Memo", fmtMs(sel.memoMs))}
              {statCell("Execution", fmtMs(sel.execMs))}
              {sel.stats && statCell("Targets", `${sel.stats.corners.targets}c · ${sel.stats.edges.targets}e`)}
            </div>
            <div className="row">
              {(["ok", "+2", "dnf"] as Penalty[]).map((p) => (
                <button key={p} type="button" className={"btn small" + (sel.penalty === p ? " primary" : "")} onClick={() => patchSolve(sel.id, { penalty: p })}>
                  {p === "ok" ? "OK" : p.toUpperCase()}
                </button>
              ))}
              {sel.penalty === "dnf" && (
                <select className="select" style={{ height: 34 }} aria-label="DNF cause" value={sel.dnfCause ?? ""} onChange={(e) => patchSolve(sel.id, { dnfCause: e.target.value || undefined })}>
                  <option value="">Untagged</option>
                  {DNF_CAUSES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              )}
              <button
                type="button"
                className="btn small ghost danger"
                onClick={() => {
                  deleteSolve(sel.id);
                  setSelected(null);
                }}
              >
                <Icons.X /> Delete
              </button>
            </div>
          </Card>
        )}
      </div>
    </PageLayout>
  );
}

function SolveRow({ s, i, solves, sel, onSel }: { s: SolveRecord; i: number; solves: SolveRecord[]; sel: boolean; onSel: () => void }) {
  const t = solveTime(s);
  let mo3 = "";
  if (i >= 2) {
    const xs = solves.slice(i - 2, i + 1).map(solveTime);
    mo3 = xs.some((x) => !isFinite(x)) ? "DNF" : fmtMs(xs.reduce((a, b) => a + b, 0) / 3);
  }
  return (
    <tr className={sel ? "sel" : ""} onClick={onSel}>
      <td className="muted">{i + 1}</td>
      <td style={{ color: s.penalty === "dnf" ? "var(--red)" : undefined, fontWeight: 700 }}>
        {s.penalty === "dnf" ? `DNF(${fmtMs(s.memoMs + s.execMs)})` : fmtMs(t) + (s.penalty === "+2" ? "+" : "")}
      </td>
      <td style={{ color: "var(--memo)" }}>{fmtMs(s.memoMs)}</td>
      <td style={{ color: "var(--exec)" }}>{fmtMs(s.execMs)}</td>
      <td className="muted">{mo3}</td>
    </tr>
  );
}

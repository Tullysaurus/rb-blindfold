"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { HIDDEN_TIME, HideTimerToggle } from "@/components/blocks";
import Cube3D from "@/components/Cube3D";
import { PageLayout } from "@/components/Shell";
import { Card, Hr, Kbd, Label, Seg, Select, Toggle } from "@/components/ui";
import { useKey } from "@/hooks/useKey";
import { caseAlg, caseHighlight, caseKey, caseState, ctxFor, isPairMethod, targets, validPair, type Ctx } from "@/lib/cases";
import { METHOD_NAMES } from "@/lib/cube/methods";
import { stickerName, type PieceType } from "@/lib/cube/model";
import { expanded, fmtMs } from "@/lib/practice";
import { useApp } from "@/lib/store";

type Pool = "all" | "todo" | "learned" | "slow" | "letters";
interface DCase {
  x: number;
  y?: number;
  key: string;
}

export default function DrillView() {
  const settings = useApp((s) => s.settings);
  const learned = useApp((s) => s.learned);
  const drill = useApp((s) => s.drillTimes);
  const { addDrillTime } = useApp.getState();
  const scheme = settings.scheme;
  const [type, setType] = useState<PieceType>("corner");
  const ctx: Ctx = useMemo(() => ctxFor(settings.methods, type), [settings.methods, type]);
  const pair = isPairMethod(ctx.method);
  const [pool, setPool] = useState<Pool>("all");
  const [letters, setLetters] = useState("");
  const [showCube, setShowCube] = useState(true);
  const [autoAlg, setAutoAlg] = useState(false);

  const cases = useMemo<DCase[]>(() => {
    const ts = targets(ctx, scheme);
    let list: DCase[] = pair
      ? ts.flatMap((x) => ts.filter((y) => validPair(ctx, x, y)).map((y) => ({ x, y, key: caseKey(ctx, x, y) })))
      : ts.map((x) => ({ x, key: caseKey(ctx, x) }));
    if (pool === "todo") list = list.filter((c) => !learned[c.key]);
    if (pool === "learned") list = list.filter((c) => learned[c.key]);
    if (pool === "letters") {
      const set = new Set(letters.toUpperCase().replace(/[^A-Z]/g, "").split(""));
      list = list.filter((c) => set.has(scheme[c.x]) || (c.y !== undefined && set.has(scheme[c.y])));
    }
    if (pool === "slow") {
      const avg = (c: DCase) => {
        const t = drill[c.key];
        return t?.length ? t.reduce((a, b) => a + b, 0) / t.length : -1;
      };
      list = list.filter((c) => avg(c) >= 0).sort((a, b) => avg(b) - avg(a)).slice(0, 20);
    }
    return list;
    // learned / drill times are read when the pool is chosen, not on every recorded time
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, scheme, pair, pool, letters]);

  const [cur, setCur] = useState<DCase | null>(null);
  const [running, setRunning] = useState(false);
  const [t0, setT0] = useState(0);
  const [now, setNow] = useState(0);
  const [reveal, setReveal] = useState(false);
  const [recent, setRecent] = useState<{ c: DCase; ms: number }[]>([]);
  const lastKey = useRef<string | null>(null);

  const pick = () => {
    if (!cases.length) return null;
    let c = cases[Math.floor(Math.random() * cases.length)];
    if (cases.length > 1 && c.key === lastKey.current) c = cases[(cases.indexOf(c) + 1) % cases.length];
    lastKey.current = c.key;
    return c;
  };
  // a new pool: wait for Space to deal the first case
  const [seenCases, setSeenCases] = useState(cases);
  if (seenCases !== cases) {
    setSeenCases(cases);
    setCur(null);
    setRunning(false);
    setReveal(false);
  }

  useEffect(() => {
    if (!running) return;
    let raf = 0;
    const loop = () => {
      setNow(performance.now());
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running]);

  const advance = () => {
    if (!cur) {
      // first press shows a case; the next press starts its timer
      setCur(pick());
      return;
    }
    if (!running) {
      setT0(performance.now());
      setNow(performance.now());
      setRunning(true);
      return;
    }
    const ms = performance.now() - t0;
    addDrillTime(cur.key, ms);
    setRecent((r) => [{ c: cur, ms }, ...r].slice(0, 12));
    // show the next case, but wait for a press before timing it
    setCur(pick());
    setReveal(false);
    setRunning(false);
  };
  // a held Space never repeats: stopping happens on press, starting on release
  const [armed, setArmed] = useState(false);
  useKey(
    (e) => {
      if (e.code !== "Space") return;
      e.preventDefault();
      if (armed && cur && !running) advance();
      setArmed(false);
    },
    true,
    "keyup",
  );
  useKey((e) => {
    if (e.code === "Space") {
      e.preventDefault();
      if (e.repeat) return;
      if (cur && !running) setArmed(true);
      else advance();
    } else if (e.key === "a" || e.key === "A") setReveal((v) => !v);
    else if (e.key === "Escape") setRunning(false);
    else if (e.key === "s" || e.key === "S") {
      setRunning(false);
      setCur(pick());
      setReveal(false);
    }
  });

  const ca = useMemo(() => (cur ? caseAlg(ctx, cur.x, cur.y) : null), [cur, ctx]);
  const alg = ca?.main?.alg ?? ca?.extra.find((e) => e.alg)?.alg?.alg ?? null;
  const st = useMemo(() => caseState(alg), [alg]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const hl = useMemo(() => (cur ? caseHighlight(ctx, cur.x, cur.y) : null), [cur?.key]);

  const slowest = useMemo(() => {
    const keys = new Set(cases.map((c) => c.key));
    return Object.entries(drill)
      .filter(([k]) => keys.has(k))
      .map(([k, t]) => ({ k, avg: t.reduce((a, b) => a + b, 0) / t.length, n: t.length }))
      .sort((a, b) => b.avg - a.avg)
      .slice(0, 8);
  }, [drill, cases]);
  const labelOf = (k: string) => {
    const parts = k.split("|");
    return [parts[4], parts[5]].filter((p) => p !== "-").map((i) => scheme[Number(i)]).join("");
  };

  const sidebar = (
    <>
      <Label>Drill</Label>
      <Seg<PieceType> label="Pieces" value={type} options={[["corner", "Corners"], ["edge", "Edges"]]} onChange={setType} />
      <div className="small" style={{ padding: "10px 12px", borderRadius: 9, background: "var(--surface)" }}>
        <span className="muted">Method </span>
        {METHOD_NAMES[ctx.method]} · buffer <span className="mono">{stickerName(ctx.cfg.buffer)}</span>
        <div className="tiny muted" style={{ marginTop: 4 }}>Uses your methods from Settings.</div>
      </div>
      <Select<Pool>
        id="drill-pool"
        label={pair ? "Which pairs" : "Which letters"}
        value={pool}
        options={[["all", "All"], ["todo", "Not learned yet"], ["learned", "Learned"], ["slow", "My 20 slowest"], ["letters", "Containing letters…"]]}
        onChange={setPool}
      />
      {pool === "letters" && (
        <div className="field">
          <label className="field-label" htmlFor="drill-letters">Only cases with these letters</label>
          <input id="drill-letters" className="input mono" value={letters} onChange={(e) => setLetters(e.target.value)} placeholder="e.g. BDF" />
        </div>
      )}
      <span className="small muted">{cases.length} cases in the pool</span>
      <Hr />
      <Toggle label="Show the case on the cube" checked={showCube} onChange={setShowCube} />
      <Toggle label="Always show the alg" checked={autoAlg} onChange={setAutoAlg} />
      <HideTimerToggle />
      <div className="hide-mobile" style={{ marginTop: "auto", display: "grid", gridTemplateColumns: "auto 1fr", gap: "8px 10px", alignItems: "center", fontSize: 13, color: "var(--muted)" }}>
        <Kbd>Space</Kbd>
        <span>Start timer / stop and next</span>
        <Kbd>A</Kbd>
        <span>Show the alg</span>
        <Kbd>S</Kbd>
        <span>Skip</span>
        <Kbd>Esc</Kbd>
        <span>Cancel timing</span>
      </div>
    </>
  );

  return (
    <PageLayout sidebar={sidebar}>
      <div className="grid-2">
        <Card>
          {!cur ? (
            cases.length ? (
              <button type="button" className="empty" onClick={advance} style={{ background: "none", border: 0, cursor: "pointer", padding: "80px 20px" }}>
                <span style={{ fontSize: 18, color: "var(--text)" }}>{cases.length} cases ready</span>
                <br />
                Press <Kbd>Space</Kbd> or tap to show the first one. It won&apos;t be timed until you press again.
              </button>
            ) : (
              <div className="empty">No cases match. Try another pool.</div>
            )
          ) : (
            <>
              <div className="spread">
                <span className="small muted">{pair ? "Pair" : "Letter"} · {stickerName(cur.x)}{cur.y !== undefined ? ` → ${stickerName(cur.y)}` : ""}</span>
                {learned[cur.key] && <span className="pill" style={{ color: "var(--green)" }}>learned</span>}
              </div>
              <button
                type="button"
                onClick={advance}
                style={{ background: "none", border: 0, cursor: "pointer", padding: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}
                aria-label={running ? "Done, next case" : "Start"}
              >
                <span className="mono" style={{ fontSize: "clamp(72px, 12vw, 120px)", fontWeight: 700, letterSpacing: "0.08em", lineHeight: 1 }}>
                  {scheme[cur.x]}
                  {cur.y !== undefined ? scheme[cur.y] : ""}
                </span>
                <span className="mono" style={{ fontSize: 28, color: armed ? "var(--green)" : running ? "var(--text)" : "var(--muted)" }}>{running && settings.timer.hide ? HIDDEN_TIME : fmtMs(running ? now - t0 : 0)}</span>
                <span className="small muted">{running ? "Do it on your cube, then Space (or tap) to stop" : "Set up the case, then press Space or tap to start the timer"}</span>
              </button>
              {showCube && hl && (
                <div className="cube-stage" style={{ maxWidth: 320 }}>
                  <Cube3D state={st} highlight={hl} letters={null} autoRotate={settings.cube.autoRotate} />
                </div>
              )}
              {reveal || autoAlg ? (
                ca && (
                  <div className="alg-box">
                    {ca.main && (
                      <>
                        <span className="alg-main">{ca.main.display}</span>
                        <br />
                        <span className="alg-sub">{expanded(ca.main.alg)}</span>
                      </>
                    )}
                    {ca.extra.map((e) => (
                      <div key={e.label} className="small">
                        <span className="muted">{e.label}: </span>
                        {e.alg?.display ?? "—"}
                      </div>
                    ))}
                  </div>
                )
              ) : (
                <button type="button" className="btn small ghost" onClick={() => setReveal(true)} style={{ alignSelf: "center" }}>
                  Show alg <Kbd>A</Kbd>
                </button>
              )}
            </>
          )}
        </Card>
        <div className="stack" style={{ gap: 16 }}>
          <Card title="This session" aside={recent.length ? `mean ${fmtMs(recent.reduce((a, r) => a + r.ms, 0) / recent.length)}` : undefined}>
            {recent.length === 0 ? (
              <div className="empty">Times show up here.</div>
            ) : (
              <div className="row" style={{ gap: 8 }}>
                {recent.map((r, i) => (
                  <span key={i} className="pill mono" style={{ color: "var(--text)" }}>
                    {scheme[r.c.x]}
                    {r.c.y !== undefined ? scheme[r.c.y] : ""} <span className="muted">{fmtMs(r.ms)}</span>
                  </span>
                ))}
              </div>
            )}
          </Card>
          <Card title="Slowest cases" aside="average of last 5">
            {slowest.length === 0 ? (
              <div className="empty">Drill a few cases to see which ones need work.</div>
            ) : (
              <div className="stack" style={{ gap: 6 }}>
                {slowest.map((s) => (
                  <div key={s.k} className="row" style={{ flexWrap: "nowrap", gap: 10 }}>
                    <span className="mono" style={{ width: 34, fontWeight: 700 }}>{labelOf(s.k)}</span>
                    <div style={{ flex: 1, height: 8, borderRadius: 4, background: "var(--bg)" }}>
                      <div style={{ width: `${(s.avg / slowest[0].avg) * 100}%`, height: "100%", borderRadius: 4, background: "var(--exec)" }} />
                    </div>
                    <span className="mono small" style={{ width: 54, textAlign: "right" }}>{fmtMs(s.avg)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </PageLayout>
  );
}

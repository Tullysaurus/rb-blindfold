"use client";

import { useMemo, useState } from "react";
import { caseAlg, caseHighlight, caseKey, caseState, editText, verifyAgainst, verifyCustom, type Ctx } from "@/lib/cases";
import { stickerName, type LetterScheme } from "@/lib/cube/model";
import { moveCount } from "@/lib/cube/moves";
import { expanded, fmtMs, namedIn } from "@/lib/practice";
import { useApp } from "@/lib/store";
import Cube3D, { type CubeAnim } from "./Cube3D";
import { Icons, Toggle } from "./ui";

const safeCount = (a: string) => {
  try {
    return moveCount(a);
  } catch {
    return 0;
  }
};

/** Cube + alg details for one case (letter or pair). `preview` = a case being hovered elsewhere. */
export default function CasePanel({ ctx, x, y, scheme, preview, editable = true }: { ctx: Ctx; x: number; y?: number; scheme: LetterScheme; preview?: { x: number; y?: number } | null; editable?: boolean }) {
  const cube = useApp((s) => s.settings.cube);
  const learned = useApp((s) => s.learned);
  const custom = useApp((s) => s.customAlgs);
  const namedAlgs = useApp((s) => s.namedAlgs);
  const drill = useApp((s) => s.drillTimes);
  const { toggleLearned, setCustomAlg } = useApp.getState();
  const [play, setPlay] = useState(0);
  /** null = not editing; "" = the main alg; otherwise an extra's key */
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [letters, setLetters] = useState(true);

  const key = caseKey(ctx, x, y);
  const customAlg = custom[key];
  const halfCustom = (ctx.method === "orozco" || ctx.method === "m2") && y === undefined ? `${custom[key + "|first"] ?? ""}|${custom[key + "|second"] ?? ""}` : "";
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ca = useMemo(() => caseAlg(ctx, x, y), [key, customAlg, halfCustom, namedAlgs]);
  const view = preview ?? { x, y };
  const vkey = caseKey(ctx, view.x, view.y);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const va = useMemo(() => (preview ? caseAlg(ctx, view.x, view.y) : ca), [vkey, ca]);
  const vAlg = va.main?.alg ?? va.extra.find((e) => e.alg)?.alg?.alg ?? null;
  const state = useMemo(() => caseState(vAlg), [vAlg]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const hl = useMemo(() => caseHighlight(ctx, view.x, view.y), [vkey]);

  const anim: CubeAnim | null = vAlg && (preview || play)
    ? { key: `${vkey}-${play}-${preview ? "p" : "s"}`, from: state, alg: vAlg, tps: cube.previewSpeed, loop: true, delay: preview ? cube.hoverDelay : 0 }
    : null;

  const title = [x, y].filter((v) => v !== undefined).map((i) => scheme[i!]).join("");
  const names = [x, y].filter((v) => v !== undefined).map((i) => stickerName(i!)).join(" → ");
  const times = drill[key];
  const canCustom = editable && (y !== undefined || ((ctx.method === "op" || ctx.method === "m2") && !!ca.main));

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="spread">
        <div className="stack" style={{ gap: 0 }}>
          <span className="mono" style={{ fontSize: 26, fontWeight: 700 }}>{title}</span>
          <span className="small muted">
            {names} · buffer {stickerName(ctx.cfg.buffer)}
          </span>
        </div>
        {preview && (
          <span className="tiny" style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--blue)" }}>
            <span className="pulse-dot" /> Previewing {[view.x, view.y].filter((v) => v !== undefined).map((i) => scheme[i!]).join("")}
          </span>
        )}
      </div>
      <div className="cube-stage" style={{ maxWidth: 360 }}>
        <Cube3D state={state} highlight={hl} letters={letters ? scheme : null} anim={anim} autoRotate={cube.autoRotate} />
      </div>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <button type="button" className="btn small" onClick={() => setPlay((p) => (p ? 0 : Date.now()))} disabled={!vAlg}>
          {play ? "Stop" : <><Icons.Play /> Play</>}
        </button>
        <label className="row small muted" style={{ gap: 6 }}>
          <input type="checkbox" checked={letters} onChange={(e) => setLetters(e.target.checked)} style={{ accentColor: "var(--accent)" }} /> Letters
        </label>
      </div>
      {ca.main && (
        <div className="alg-box">
          <span className="alg-main">{ca.main.display}</span>
          <br />
          <span className="alg-sub">{expanded(ca.main.alg)}</span>
          <div className="tiny muted" style={{ marginTop: 6, fontFamily: "var(--font-sans)" }}>
            {safeCount(ca.main.alg)} moves{custom[key] ? " · your custom alg" : ""}
            {namedIn(ca.main.display).map(([n, a]) => (
              <div key={n}>
                <span className="mono" style={{ color: "var(--text)" }}>{n}</span> = <span className="mono">{expanded(a)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {ca.extra.map((e) => (
        <div key={e.label} className="alg-box">
          <div className="tiny muted spread" style={{ fontFamily: "var(--font-sans)" }}>
            <span>
              {e.label}
              {e.key && custom[e.key] ? " · your custom alg" : ""}
            </span>
            {editable && e.key && e.want && editing === null && (
              <span className="row" style={{ gap: 4 }}>
                <button
                  type="button"
                  className="btn small ghost"
                  onClick={() => {
                    setDraft(custom[e.key!] ?? editText(e.alg));
                    setErr(null);
                    setEditing(e.key!);
                  }}
                >
                  {custom[e.key] ? "Edit" : "Use my own"}
                </button>
                {custom[e.key] && (
                  <button type="button" className="btn small ghost danger" onClick={() => setCustomAlg(e.key!, null)}>
                    Reset
                  </button>
                )}
              </span>
            )}
          </div>
          {e.alg ? (
            <>
              <span className="alg-main">{e.alg.display}</span>
              <br />
              <span className="alg-sub">{expanded(e.alg.alg)}</span>
            </>
          ) : (
            <span className="muted">Not needed</span>
          )}
        </div>
      ))}
      {!ca.main && !ca.extra.length && <div className="muted small">No alg for this case.</div>}
      <Toggle label="Learned" checked={!!learned[key]} onChange={() => toggleLearned(key)} />
      {times && times.length > 0 && (
        <div className="small muted">
          Drill average <span className="mono" style={{ color: "var(--text)" }}>{fmtMs(times.reduce((a, b) => a + b, 0) / times.length)}</span> over {times.length}
        </div>
      )}
      {canCustom && editing === null && (
        <div className="row">
          <button
            type="button"
            className="btn small"
            onClick={() => {
              setDraft(custom[key] ?? editText(ca.main));
              setErr(null);
              setEditing("");
            }}
          >
            {custom[key] ? "Edit your alg" : "Use my own alg"}
          </button>
          {custom[key] && (
            <button type="button" className="btn small ghost danger" onClick={() => setCustomAlg(key, null)}>
              Reset to default
            </button>
          )}
        </div>
      )}
      {editing !== null && (
        <div className="stack">
          <label className="small muted" htmlFor="custom-alg">
            {editing ? `${ca.extra.find((v) => v.key === editing)?.label}: your alg.` : "Your alg."} Commutator <span className="mono">[A, B]</span>, setup <span className="mono">[A: B]</span> and named algs like <span className="mono">T*</span>, <span className="mono">Ja*</span> or your own work.
          </label>
          <textarea
            id="custom-alg"
            className={"input mono" + (err ? " wrong" : "")}
            rows={3}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setErr(null);
            }}
            style={err ? { borderColor: "var(--red)" } : undefined}
          />
          {err && <span className="small" style={{ color: "var(--red)" }}>{err}</span>}
          <div className="row">
            <button
              type="button"
              className="btn small primary"
              onClick={() => {
                const ex = editing ? ca.extra.find((v) => v.key === editing) : undefined;
                const e = ex?.want ? verifyAgainst(draft, ex.want) : verifyCustom(ctx, x, y, draft);
                if (e) setErr(e);
                else {
                  setCustomAlg(editing || key, draft.trim());
                  setEditing(null);
                }
              }}
            >
              <Icons.Check /> Verify and save
            </button>
            <button type="button" className="btn small ghost" onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { HAS_HELPER, METHOD_NAMES, type CornerMethod, type EdgeMethod } from "@/lib/cube/methods";
import { stickerName } from "@/lib/cube/model";
import { useApp, type CubeView, type ScrambleType } from "@/lib/store";
import { useScramble, type Mode } from "@/lib/scramble/client";
import { Hr, Icons, Label, Select, Seg, Toggle } from "./ui";

export const EDGE_METHODS: [EdgeMethod, string][] = (["op", "m2", "orozco", "eka", "3style"] as EdgeMethod[]).map((m) => [m, METHOD_NAMES[m]]);
export const CORNER_METHODS: [CornerMethod, string][] = (["op", "orozco", "3style"] as CornerMethod[]).map((m) => [m, METHOD_NAMES[m]]);

export function stickerLabel(i: number, scheme: Record<number, string>) {
  return `${stickerName(i)} · ${scheme[i] ?? "?"}`;
}

export function MethodsBlock() {
  const settings = useApp((s) => s.settings);
  const update = useApp((s) => s.updateSettings);
  const m = settings.methods;
  const e = m.edges[m.edgeMethod], c = m.corners[m.cornerMethod];
  return (
    <>
      <Label>Methods</Label>
      <Select id="m-edges" label="Edges" value={m.edgeMethod} options={EDGE_METHODS} onChange={(v) => update((s) => void (s.methods.edgeMethod = v))} />
      <Select id="m-corners" label="Corners" value={m.cornerMethod} options={CORNER_METHODS} onChange={(v) => update((s) => void (s.methods.cornerMethod = v))} />
      <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 12px", padding: "10px 12px", borderRadius: 9, background: "var(--surface)", fontSize: 13 }}>
        <span className="muted">Edge buffer</span>
        <span className="mono">{stickerLabel(e.buffer, settings.scheme)}</span>
        {HAS_HELPER[m.edgeMethod] && e.helper !== undefined && (
          <>
            <span className="muted">Edge helper</span>
            <span className="mono">{stickerLabel(e.helper, settings.scheme)}</span>
          </>
        )}
        <span className="muted">Corner buffer</span>
        <span className="mono">{stickerLabel(c.buffer, settings.scheme)}</span>
        {HAS_HELPER[m.cornerMethod] && c.helper !== undefined && (
          <>
            <span className="muted">Corner helper</span>
            <span className="mono">{stickerLabel(c.helper, settings.scheme)}</span>
          </>
        )}
        <Link href="/settings#methods" className="small" style={{ gridColumn: "1 / -1" }}>
          Change buffers and helpers
        </Link>
      </div>
    </>
  );
}

/** Placeholder shown instead of a running time when the timer is hidden. */
export const HIDDEN_TIME = "···";

/** Toggle for hiding the running timer (one setting shared by every mode). */
export function HideTimerToggle() {
  const hide = useApp((s) => s.settings.timer.hide);
  const update = useApp((s) => s.updateSettings);
  return <Toggle label="Hide the timer while timing" hint="Your time is still recorded and shown when you stop." checked={hide} onChange={(v) => update((s) => void (s.timer.hide = v))} />;
}

export function ScrambleBlock() {
  const sc = useApp((s) => s.settings.scramble);
  const update = useApp((s) => s.updateSettings);
  return (
    <>
      <Label>Scrambles</Label>
      <Seg<ScrambleType>
        label="Scramble"
        value={sc.type}
        options={[["full", "Full"], ["corners", "Corners"], ["edges", "Edges"]]}
        onChange={(v) => update((s) => void (s.scramble.type = v))}
      />
      <Toggle label="Easy scrambles" hint="For beginners. Narrow what can come up" checked={sc.easy.enabled} onChange={(v) => update((s) => void (s.scramble.easy.enabled = v))} />
      {sc.easy.enabled && (
        <div className="stack" style={{ gap: 2, padding: "6px 12px", borderRadius: 9, background: "var(--surface)", border: "1px solid var(--border)" }}>
          <Check label="No parity" checked={sc.easy.noParity} onChange={(v) => update((s) => void (s.scramble.easy.noParity = v))} />
          <Check label="No flipped edges / twisted corners" checked={sc.easy.noFlipsTwists} onChange={(v) => update((s) => void (s.scramble.easy.noFlipsTwists = v))} />
          <Check label="At most 1 cycle break per type" checked={sc.easy.maxOneBreak} onChange={(v) => update((s) => void (s.scramble.easy.maxOneBreak = v))} />
        </div>
      )}
    </>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="small" style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 30, cursor: "pointer" }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ accentColor: "var(--accent)" }} />
      {label}
    </label>
  );
}

export function CubeViewBlock({ lettersKey = "cube" }: { lettersKey?: "cube" | "memorize" }) {
  const st = useApp((s) => s.settings);
  const update = useApp((s) => s.updateSettings);
  if (lettersKey === "memorize") {
    return (
      <>
        <Label>Cube</Label>
        <Toggle label="Show cube while memorizing" checked={st.memorize.showCube} onChange={(v) => update((s) => void (s.memorize.showCube = v))} />
        {st.memorize.showCube && (
          <>
            <Seg<CubeView> label="View" value={st.memorize.view} options={[["3d", "3D"], ["net", "Net"], ["both", "Both"]]} onChange={(v) => update((s) => void (s.memorize.view = v))} />
            <Toggle label="Letters on cube" checked={st.memorize.lettersCube} onChange={(v) => update((s) => void (s.memorize.lettersCube = v))} />
            <Toggle label="Letters on net" checked={st.memorize.lettersNet} onChange={(v) => update((s) => void (s.memorize.lettersNet = v))} />
          </>
        )}
      </>
    );
  }
  return (
    <>
      <Label>Cube</Label>
      <Seg<CubeView> label="View" value={st.cube.view} options={[["3d", "3D"], ["net", "Net"], ["both", "Both"]]} onChange={(v) => update((s) => void (s.cube.view = v))} />
      <Toggle label="Show letters" checked={st.cube.letters} onChange={(v) => update((s) => void (s.cube.letters = v))} />
      <Toggle label="Auto-rotate to targets" checked={st.cube.autoRotate} onChange={(v) => update((s) => void (s.cube.autoRotate = v))} />
    </>
  );
}

export function ScrambleBar({ mode, hidden = false, showStats = true }: { mode: Mode; hidden?: boolean; showStats?: boolean }) {
  const { scramble, loading, error, next } = useScramble(mode);
  const [copied, setCopied] = useState(false);
  const st = scramble?.stats;
  return (
    <div className="scramble-bar">
      {hidden ? (
        <div className="scramble-text muted">Scramble hidden while timing</div>
      ) : (
        <p className={"scramble-text" + (loading || !scramble ? " loading" : "")} aria-live="polite">
          {scramble ? scramble.scramble || "(solved)" : error ? "Couldn't make a scramble: " + error : "Generating scramble…"}
        </p>
      )}
      {!hidden && (
        <div className="scramble-row">
          {scramble?.rotation && (
            <span className="chip info">
              <Icons.Rotate />
              Then rotate <span className="mono">{scramble.rotation}</span> for white top, green front
            </span>
          )}
          <button type="button" className="chip" onClick={() => next()} disabled={loading}>
            <Icons.Refresh />
            New scramble <kbd className="kbd">N</kbd>
          </button>
          <button
            type="button"
            className="chip"
            aria-label="Copy scramble"
            onClick={() => {
              if (!scramble) return;
              void navigator.clipboard?.writeText(scramble.scramble);
              setCopied(true);
              setTimeout(() => setCopied(false), 1200);
            }}
          >
            {copied ? <Icons.Check /> : <Icons.Copy />}
          </button>
        </div>
      )}
      {!hidden && showStats && st && (
        <div className="stats-row" aria-label="Scramble stats">
          <span className="muted" style={{ fontWeight: 600 }}>Corners</span>
          <span><span className="k">targets</span><span className="v">{st.corners.targets}</span></span>
          <span><span className="k">breaks</span><span className="v">{st.corners.breaks}</span></span>
          <span><span className="k">twists</span><span className="v">{st.corners.twists}</span></span>
          <span className="sep" aria-hidden />
          <span className="muted" style={{ fontWeight: 600 }}>Edges</span>
          <span><span className="k">targets</span><span className="v">{st.edges.targets}</span></span>
          <span><span className="k">breaks</span><span className="v">{st.edges.breaks}</span></span>
          <span><span className="k">flips</span><span className="v">{st.edges.flips}</span></span>
          <span className="sep" aria-hidden />
          <span><span className="k">parity</span><span className="v">{st.parity ? "yes" : "no"}</span></span>
        </div>
      )}
    </div>
  );
}

export { Hr };

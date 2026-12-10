"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CORNER_METHODS, EDGE_METHODS, HideTimerToggle } from "@/components/blocks";
import InlineEditor from "@/components/InlineEditor";
import NetView from "@/components/NetView";
import { PageLayout } from "@/components/Shell";
import { Card, Icons, Seg, Select, Toggle } from "@/components/ui";
import { editText, verifyAgainst } from "@/lib/cases";
import {
  HAS_HELPER, METHOD_NAMES, m2Helper, validateConfig, validateParitySwap,
  type BufferConfig, type CornerMethod, type EdgeMethod, type ParitySwapConfig, type MethodId,
} from "@/lib/cube/methods";
import { checkParitySwap, defaultParitySwap, parityCases, paritySwapFor, paritySwapKey } from "@/lib/cube/solution";
import { STICKERS, TYPE_OF, samePiece, solved, speffz, stickerName, type PieceType } from "@/lib/cube/model";
import { useApp, type CubeView, type ScrambleType } from "@/lib/store";

const stickersOf = (t: PieceType) => STICKERS.filter((s) => TYPE_OF[s.index] === t).map((s) => s.index);

function MethodRow({ type, method, label, active }: { type: PieceType; method: MethodId; label: string; active: boolean }) {
  const settings = useApp((s) => s.settings);
  const update = useApp((s) => s.updateSettings);
  const scheme = settings.scheme;
  const saved: BufferConfig = type === "edge" ? settings.methods.edges[method as EdgeMethod] : settings.methods.corners[method as CornerMethod];
  const [draft, setDraft] = useState<BufferConfig>(saved);
  const err = validateConfig(type, method, draft);
  const opts = stickersOf(type).map((i) => [String(i), `${stickerName(i)} · ${scheme[i] ?? "?"}`] as [string, string]);
  const save = (c: BufferConfig) => {
    setDraft(c);
    if (!validateConfig(type, method, c))
      update((s) => {
        if (type === "edge") s.methods.edges[method as EdgeMethod] = c;
        else s.methods.corners[method as CornerMethod] = c;
      });
  };
  let derived: string | null = null;
  if (method === "m2" && !err) derived = stickerName(m2Helper(draft.buffer));
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(110px, 140px) 1fr 1fr", gap: 10, alignItems: "end", padding: "10px 12px", borderRadius: 10, background: active ? "rgba(242,181,68,0.06)" : "var(--bg)", border: `1px solid ${active ? "rgba(242,181,68,0.35)" : "transparent"}` }}>
      <div className="stack" style={{ gap: 2, alignSelf: "center" }}>
        <span style={{ fontWeight: 600 }}>{label}</span>
        {active && <span className="tiny" style={{ color: "var(--accent)" }}>in use</span>}
      </div>
      <Select id={`${type}-${method}-buf`} label="Buffer" value={String(draft.buffer)} options={opts} onChange={(v) => save({ ...draft, buffer: Number(v), helper: draft.helper !== undefined && samePiece(draft.helper, Number(v)) ? undefined : draft.helper })} />
      {HAS_HELPER[method] ? (
        <Select
          id={`${type}-${method}-help`}
          label="Helper"
          value={draft.helper === undefined ? "" : String(draft.helper)}
          options={[["", "Pick…"] as [string, string], ...opts.filter(([v]) => !samePiece(Number(v), draft.buffer))]}
          onChange={(v) => save({ ...draft, helper: v === "" ? undefined : Number(v) })}
        />
      ) : (
        <div className="field">
          <span className="field-label">Helper</span>
          <span className="small muted" style={{ height: 40, display: "flex", alignItems: "center" }}>{method === "m2" ? (derived ? `${derived} (set by the buffer)` : "—") : "Not used"}</span>
        </div>
      )}
      {err && (
        <span className="small" style={{ gridColumn: "1 / -1", color: "var(--red)" }}>
          {err}
        </span>
      )}
      <ParityRow type={type} method={method} />
    </div>
  );
}

/** Per method: account for parity by swapping two pieces in that memo. */
function ParityRow({ type, method }: { type: PieceType; method: MethodId }) {
  const saved = useApp((s) => (type === "edge" ? s.settings.methods.edgeParity[method as EdgeMethod] : s.settings.methods.cornerParity[method as CornerMethod]));
  const scheme = useApp((s) => s.settings.scheme);
  const update = useApp((s) => s.updateSettings);
  const [draft, setDraft] = useState<ParitySwapConfig>(saved);
  const err = validateParitySwap(draft.swap, type);
  const opts = stickersOf(type).map((i) => [String(i), `${stickerName(i)} · ${scheme[i] ?? "?"}`] as [string, string]);
  const save = (c: ParitySwapConfig) => {
    setDraft(c);
    if (!validateParitySwap(c.swap, type))
      update((s) => {
        if (type === "edge") s.methods.edgeParity[method as EdgeMethod] = c;
        else s.methods.cornerParity[method as CornerMethod] = c;
      });
  };
  const other = type === "edge" ? "corner" : "edge";
  return (
    <div className="stack" style={{ gridColumn: "1 / -1", gap: 8 }}>
      <Toggle
        label="Account for parity"
        hint={`With parity, trace the ${type}s as if these two were swapped, so they pair up evenly and parity is solved by one alg at the end. Turn it on for the ${other} method too to leave a single parity case (e.g. a Jb perm).`}
        checked={draft.account}
        onChange={(v) => save({ ...draft, account: v })}
      />
      {draft.account && (
        <div className="grid-2" style={{ gap: 10 }}>
          <Select id={`parity-${type}-${method}-a`} label="Swap" value={String(draft.swap[0])} options={opts} onChange={(v) => save({ ...draft, swap: [Number(v), draft.swap[1]] })} />
          <Select id={`parity-${type}-${method}-b`} label="With" value={String(draft.swap[1])} options={opts} onChange={(v) => save({ ...draft, swap: [draft.swap[0], Number(v)] })} />
        </div>
      )}
      {draft.account && err && <span className="small" style={{ color: "var(--red)" }}>{err}</span>}
    </div>
  );
}

/** The parity algs for the methods in use, each replaceable with the user's own. */
function ParityCard() {
  const m = useApp((s) => s.settings.methods);
  const scheme = useApp((s) => s.settings.scheme);
  const custom = useApp((s) => s.customAlgs);
  const setCustomAlg = useApp((s) => s.setCustomAlg);
  const [editing, setEditing] = useState<string | null>(null);
  const es = paritySwapFor(m, "edge"), cs = paritySwapFor(m, "corner");
  const eb = m.edges[m.edgeMethod].buffer;
  const cb = m.corners[m.cornerMethod].buffer;
  const accounted = !!(es || cs);
  const rows = useMemo(() => {
    try {
      if (accounted) {
        return {
          rows: parityCases(m)
            .map((c) => ({
              key: c.key,
              label: c.targets.length ? c.targets.map((t) => scheme[t] ?? "?").join(" ") : "Any",
              sub: c.targets.length ? `last ${c.type}: ${c.targets.map((t) => stickerName(t)).join(", ")}` : "every parity scramble",
              def: { display: c.def.map((s) => s.display).join(" · "), edit: c.def.map((s) => editText(s)).join(" ") },
              verify: (a: string) => verifyAgainst(a, c.want),
            }))
            .sort((a, b) => a.label.localeCompare(b.label)),
          error: null,
        };
      }
      const d = defaultParitySwap(eb, cb);
      return {
        rows: [{ key: paritySwapKey(eb, cb), label: "Swap", sub: "then commutators for the rest", def: { display: d.display, edit: editText(d) }, verify: checkParitySwap }],
        error: null,
      };
    } catch (e) {
      return { rows: [], error: (e as Error).message };
    }
  }, [m, accounted, eb, cb, scheme]);
  const swaps = [es, cs].filter((x): x is [number, number] => !!x).map(([a, b]) => `${stickerName(a)} and ${stickerName(b)}`).join(", ");
  const perCase = es && cs ? "so there's a single parity case" : es ? "so each last corner target has its own parity alg" : "so each last edge target has its own parity alg";
  return (
    <Card title={<span id="parity">Parity algs</span>} aside={`${METHOD_NAMES[m.edgeMethod]} edges · ${METHOD_NAMES[m.cornerMethod]} corners`}>
      <p className="small muted" style={{ margin: 0 }}>
        {accounted
          ? `Parity is accounted for in the memo (${swaps} swapped), ${perCase}. Click an alg to use your own; it is checked on a virtual cube.`
          : "Parity isn't accounted for in the memo: a parity swap alg is done, then commutators fix the rest. Click the alg to use your own; it must swap an odd number of edges and of corners. Turn on \u201cAccount for parity\u201d on a method to get one alg per case instead."}
      </p>
      {rows.error && <span className="small" style={{ color: "var(--red)" }}>{rows.error}</span>}
      {!rows.error && rows.rows.length === 0 && <span className="small muted">These methods need no parity alg with this swap.</span>}
      <div className="stack" style={{ gap: 6 }}>
        {rows.rows.map((r) => {
          const mine = custom[r.key];
          return (
            <div key={r.key} style={{ display: "grid", gridTemplateColumns: "minmax(64px, 120px) 1fr", gap: 12, alignItems: "center", padding: "8px 12px", borderRadius: 9, border: "1px solid var(--border)", background: "var(--bg)" }}>
              <span className="stack" style={{ gap: 2 }}>
                <span className="mono" style={{ fontWeight: 700 }}>{r.label}</span>
                <span className="tiny muted">{r.sub}</span>
              </span>
              <span className="mono small" style={{ overflowWrap: "anywhere" }}>
                {editing === r.key ? (
                  <InlineEditor
                    initial={mine ?? r.def.edit}
                    hasCustom={!!mine}
                    verify={r.verify}
                    onSave={(d) => {
                      setCustomAlg(r.key, d);
                      setEditing(null);
                    }}
                    onReset={() => {
                      setCustomAlg(r.key, null);
                      setEditing(null);
                    }}
                    onCancel={() => setEditing(null)}
                  />
                ) : (
                  <span className="alg-editable" title="Click to edit" role="button" tabIndex={0} onClick={() => setEditing(r.key)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setEditing(r.key))}>
                    <span style={{ color: mine ? "var(--accent)" : undefined }}>{mine ?? r.def.display}</span>
                    {mine && <span className="pill" style={{ color: "var(--accent)", marginLeft: 6 }}>mine</span>}
                  </span>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

export default function SettingsView() {
  const settings = useApp((s) => s.settings);
  const update = useApp((s) => s.updateSettings);
  const resetAll = useApp((s) => s.resetAll);
  const [selected, setSelected] = useState(-1);
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const scheme = settings.scheme;

  useEffect(() => {
    if (selected < 0) return;
    const on = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select")) return;
      if (/^[a-zA-Z0-9]$/.test(e.key)) {
        update((s) => void (s.scheme[selected] = e.key.toUpperCase()));
        // move to the next sticker of the same type
        const list = stickersOf(TYPE_OF[selected] as PieceType);
        setSelected(list[(list.indexOf(selected) + 1) % list.length]);
      } else if (e.key === "Escape") setSelected(-1);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [selected, update]);

  const dupes = (t: PieceType) => {
    const seen = new Map<string, number>();
    for (const i of stickersOf(t)) seen.set(scheme[i], (seen.get(scheme[i]) ?? 0) + 1);
    return [...seen.entries()].filter(([, n]) => n > 1).map(([l]) => l);
  };
  const dE = dupes("edge"), dC = dupes("corner");

  const exportData = () => {
    const raw = localStorage.getItem("rb-blindfold") ?? "{}";
    const blob = new Blob([raw], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `blindfold-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };
  const importData = async (f: File) => {
    try {
      const txt = await f.text();
      const parsed = JSON.parse(txt);
      if (!parsed.state) throw new Error("Not a backup file");
      localStorage.setItem("rb-blindfold", txt);
      await useApp.persist.rehydrate();
      setMsg("Backup restored.");
    } catch (e) {
      setMsg("Couldn't import: " + (e as Error).message);
    }
  };

  const m = settings.methods;
  return (
    <PageLayout>
      <div style={{ maxWidth: 1100, width: "100%", margin: "0 auto", display: "flex", flexDirection: "column", gap: 22 }}>
        <h1 className="display" style={{ margin: 0, fontSize: 26 }}>Settings</h1>
        <Card title={<span id="methods">Methods, buffers and helpers</span>}>
          <p className="small muted" style={{ margin: 0 }}>
            Pick a buffer (and a helper where the method uses one) for every method. Every alg in the app is generated for your choices and checked on a virtual cube. Old Pochmann&apos;s helper is the piece its swap alg exchanges with (T-perm: UL, Y-perm: RDF). Orozco and Eka use theirs as the intermediate target.
          </p>
          <div className="grid-2" style={{ gap: 16 }}>
            <div className="stack">
              <Select id="set-edge" label="Edge method in use" value={m.edgeMethod} options={EDGE_METHODS} onChange={(v) => update((s) => void (s.methods.edgeMethod = v))} />
              {EDGE_METHODS.map(([id, name]) => (
                <MethodRow key={id + JSON.stringify(m.edges[id]) + JSON.stringify(m.edgeParity[id])} type="edge" method={id} label={name} active={m.edgeMethod === id} />
              ))}
            </div>
            <div className="stack">
              <Select id="set-corner" label="Corner method in use" value={m.cornerMethod} options={CORNER_METHODS} onChange={(v) => update((s) => void (s.methods.cornerMethod = v))} />
              {CORNER_METHODS.map(([id, name]) => (
                <MethodRow key={id + JSON.stringify(m.corners[id]) + JSON.stringify(m.cornerParity[id])} type="corner" method={id} label={name} active={m.cornerMethod === id} />
              ))}
            </div>
          </div>
          <p className="tiny muted" style={{ margin: 0 }}>
            Execution order follows the methods: with Old Pochmann corners, edges are solved first; otherwise corners go first when edges use Old Pochmann. Parity is placed where your methods need it, or folded into the edge memo when you account for it.
          </p>
        </Card>

        <ParityCard />

        <Card title="Letter scheme" aside="Speffz by default">
          <p className="small muted" style={{ margin: 0 }}>
            Click a sticker, then type its letter. The selection moves on to the next sticker so you can type a whole face.
          </p>
          <div className="row" style={{ alignItems: "flex-start", gap: 24 }}>
            <NetView state={solved()} cell={34} letters={scheme} selected={selected} onPick={setSelected} label="Letter scheme editor" />
            <div className="stack" style={{ minWidth: 200 }}>
              {selected >= 0 ? (
                <div className="small">
                  Editing <span className="mono">{stickerName(selected)}</span> ({TYPE_OF[selected]}), now <span className="mono" style={{ color: "var(--accent)" }}>{scheme[selected]}</span>
                  <div className="muted tiny">Type a letter · Esc to stop</div>
                </div>
              ) : (
                <div className="small muted">No sticker selected</div>
              )}
              {(dE.length > 0 || dC.length > 0) && (
                <div className="small" style={{ color: "var(--red)" }}>
                  {dE.length > 0 && <div>Repeated edge letters: {dE.join(", ")}</div>}
                  {dC.length > 0 && <div>Repeated corner letters: {dC.join(", ")}</div>}
                </div>
              )}
              <button type="button" className="btn small" onClick={() => update((s) => void (s.scheme = speffz()))}>
                Reset to Speffz
              </button>
            </div>
          </div>
        </Card>

        <div className="grid-2">
          <Card title="Scrambles">
            <Seg label="Orientation" value={settings.scramble.wca ? "wca" : "fixed"} options={[["wca", "WCA random"], ["fixed", "White top, green front"]]} onChange={(v) => update((s) => void (s.scramble.wca = v === "wca"))} />
            <p className="tiny muted" style={{ margin: 0 }}>WCA blind scrambles end with wide moves that leave the cube in a random orientation. The app tells you the rotation back.</p>
            <Seg<ScrambleType> label="Pieces" value={settings.scramble.type} options={[["full", "Full"], ["corners", "Corners only"], ["edges", "Edges only"]]} onChange={(v) => update((s) => void (s.scramble.type = v))} />
            <Toggle label="Easy scrambles" checked={settings.scramble.easy.enabled} onChange={(v) => update((s) => void (s.scramble.easy.enabled = v))} />
            {settings.scramble.easy.enabled && (
              <>
                <Toggle label="No parity" checked={settings.scramble.easy.noParity} onChange={(v) => update((s) => void (s.scramble.easy.noParity = v))} />
                <Toggle label="No flipped edges / twisted corners" checked={settings.scramble.easy.noFlipsTwists} onChange={(v) => update((s) => void (s.scramble.easy.noFlipsTwists = v))} />
                <Toggle label="At most 1 cycle break per type" checked={settings.scramble.easy.maxOneBreak} onChange={(v) => update((s) => void (s.scramble.easy.maxOneBreak = v))} />
              </>
            )}
          </Card>
          <Card title="Virtual cube">
            <Seg<CubeView> label="View" value={settings.cube.view} options={[["3d", "3D"], ["net", "Net"], ["both", "Both"]]} onChange={(v) => update((s) => void (s.cube.view = v))} />
            <Toggle label="Letters on the cube" checked={settings.cube.letters} onChange={(v) => update((s) => void (s.cube.letters = v))} />
            <Toggle label="Auto-rotate to show targets" checked={settings.cube.autoRotate} onChange={(v) => update((s) => void (s.cube.autoRotate = v))} />
            <Range label="Step animation speed" unit="turns/s" min={2} max={14} step={0.5} value={settings.cube.speed} onChange={(v) => update((s) => void (s.cube.speed = v))} />
            <Range label="Hover preview speed" unit="turns/s" min={0.5} max={8} step={0.5} value={settings.cube.previewSpeed} onChange={(v) => update((s) => void (s.cube.previewSpeed = v))} />
            <Range label="Hover delay" unit="ms" min={0} max={1000} step={50} value={settings.cube.hoverDelay} onChange={(v) => update((s) => void (s.cube.hoverDelay = v))} />
          </Card>
        </div>

        <Card title="Timer">
          <HideTimerToggle />
          <p className="tiny muted" style={{ margin: 0 }}>Applies to Memorize, Drill and Solve. Each of those pages has the same switch in its sidebar.</p>
        </Card>

        <Card title="Your data" aside="Stored in this browser">
          <p className="small muted" style={{ margin: 0 }}>
            Solves, memo history, learned cases, custom algs and settings live in this browser&apos;s local storage. Export a backup to move them to another device.
          </p>
          <div className="row">
            <button type="button" className="btn small" onClick={exportData}>
              <Icons.Download /> Export backup
            </button>
            <button type="button" className="btn small" onClick={() => fileRef.current?.click()}>
              <Icons.Upload /> Import backup
            </button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])} />
            <button
              type="button"
              className="btn small danger"
              onClick={() => {
                if (confirm("Delete all solves, memo history, learned cases, custom algs and settings?")) resetAll();
              }}
            >
              Clear everything
            </button>
          </div>
          {msg && <span className="small">{msg}</span>}
        </Card>
      </div>
    </PageLayout>
  );
}

function Range({ label, unit, min, max, step, value, onChange }: { label: string; unit: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void }) {
  const id = label.replace(/\s+/g, "-").toLowerCase();
  return (
    <div className="field">
      <div className="spread">
        <label className="field-label" htmlFor={id}>{label}</label>
        <span className="mono small">
          {value} {unit}
        </span>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ accentColor: "var(--accent)" }} />
    </div>
  );
}

"use client";

import { useMemo, useRef, useState } from "react";
import { CORNER_METHODS, EDGE_METHODS, stickerLabel } from "@/components/blocks";
import CasePanel from "@/components/CasePanel";
import NamedAlgsBlock from "@/components/NamedAlgs";
import { PageLayout } from "@/components/Shell";
import { Card, Hr, Icons, Kbd, Label, Seg, Select } from "@/components/ui";
import { caseAlg, caseKey, editText, isPairMethod, targets, validPair, verifyAgainst, verifyCustom, type Ctx } from "@/lib/cases";
import { HAS_HELPER, METHOD_NAMES, type MethodId } from "@/lib/cube/methods";
import { stickerName, TYPE_OF, type PieceType } from "@/lib/cube/model";
import { moveCount } from "@/lib/cube/moves";
import { useApp } from "@/lib/store";

type Filter = "all" | "learned" | "todo" | "custom";
type Sel = { x: number; y?: number };

const count = (a: string | undefined) => {
  if (!a) return 0;
  try {
    return moveCount(a);
  } catch {
    return 0;
  }
};

export default function AlgorithmsView() {
  const settings = useApp((s) => s.settings);
  const learned = useApp((s) => s.learned);
  const custom = useApp((s) => s.customAlgs);
  const namedAlgs = useApp((s) => s.namedAlgs);
  const drill = useApp((s) => s.drillTimes);
  const { setCustomAlg } = useApp.getState();
  const scheme = settings.scheme;
  const [type, setType] = useState<PieceType>("edge");
  const [methodByType, setMethodByType] = useState<Record<PieceType, MethodId>>({
    edge: settings.methods.edgeMethod,
    corner: settings.methods.cornerMethod,
  });
  const method = methodByType[type];
  const cfg = type === "edge" ? settings.methods.edges[method as keyof typeof settings.methods.edges] : settings.methods.corners[method as keyof typeof settings.methods.corners];
  const ctx: Ctx = useMemo(() => ({ type, method, cfg }), [type, method, cfg]);
  const pair = isPairMethod(method);
  const [orozcoView, setOrozcoView] = useState<"letters" | "pairs">("letters");
  const showGrid = pair && !(method === "orozco" && orozcoView === "letters");
  const [filter, setFilter] = useState<Filter>("all");
  const [colorBy, setColorBy] = useState<"learned" | "drill">("learned");
  const [sel, setSel] = useState<Sel | null>(null);
  const [hover, setHover] = useState<Sel | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ key: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const ts = useMemo(() => targets(ctx, scheme), [ctx, scheme]);
  // move counts for the grid (lazy-ish: computed once per context/custom change)
  const grid = useMemo(() => {
    if (!showGrid) return null;
    const m = new Map<string, number>();
    for (const x of ts) for (const y of ts) if (validPair(ctx, x, y)) m.set(`${x}-${y}`, count(caseAlg(ctx, x, y).main?.alg));
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showGrid, ts, ctx, custom, namedAlgs]);

  const drillAvg = (k: string) => {
    const t = drill[k];
    return t && t.length ? t.reduce((a, b) => a + b, 0) / t.length : null;
  };
  const allAvgs = useMemo(() => Object.values(drill).map((t) => t.reduce((a, b) => a + b, 0) / t.length), [drill]);
  const [lo, hi] = allAvgs.length ? [Math.min(...allAvgs), Math.max(...allAvgs)] : [0, 1];

  const pass = (k: string) => (filter === "all" ? true : filter === "learned" ? !!learned[k] : filter === "todo" ? !learned[k] : !!(custom[k] || custom[k + "|first"] || custom[k + "|second"]));
  const cellStyle = (k: string): React.CSSProperties | undefined => {
    if (colorBy !== "drill") return undefined;
    const a = drillAvg(k);
    if (a === null) return undefined;
    const t = hi > lo ? (a - lo) / (hi - lo) : 0.5;
    // fast = light blue wash, slow = deep blue
    return { background: `rgba(79,142,240,${(0.18 + 0.62 * t).toFixed(2)})`, color: "var(--text)" };
  };

  const exportCsv = () => {
    const rows: string[] = ["first,second,alg"];
    if (pair) {
      for (const x of ts) for (const y of ts) {
        if (!validPair(ctx, x, y)) continue;
        const a = caseAlg(ctx, x, y).main;
        if (a) rows.push(`${scheme[x]},${scheme[y]},"${a.alg}"`);
      }
    } else for (const x of ts) {
      const a = caseAlg(ctx, x).main;
      if (a) rows.push(`${scheme[x]},,"${a.alg}"`);
    }
    const blob = new Blob([rows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const el = document.createElement("a");
    el.href = url;
    el.download = `${method}-${type}s-${stickerName(cfg.buffer)}.csv`;
    el.click();
    URL.revokeObjectURL(url);
  };
  const importCsv = async (f: File) => {
    const text = await f.text();
    const byLetter = (l: string) => Number(Object.keys(scheme).find((k) => TYPE_OF[+k] === type && scheme[+k] === l.trim().toUpperCase()));
    let ok = 0, bad = 0;
    for (const line of text.split(/\r?\n/)) {
      const m = /^\s*([A-Za-z])\s*[,;\t]\s*([A-Za-z]?)\s*[,;\t]\s*"?(.*?)"?\s*$/.exec(line);
      if (!m) continue;
      const x = byLetter(m[1]);
      const y = m[2] ? byLetter(m[2]) : undefined;
      if (isNaN(x) || (y !== undefined && isNaN(y)) || !m[3]) { bad++; continue; }
      if (verifyCustom(ctx, x, y, m[3])) { bad++; continue; }
      const def = caseAlg(ctx, x, y).main?.alg;
      if (def !== m[3].trim()) setCustomAlg(caseKey(ctx, x, y), m[3].trim());
      ok++;
    }
    setToast(`Imported ${ok} alg${ok === 1 ? "" : "s"}${bad ? `, ${bad} didn't verify and were skipped` : ""}.`);
    setTimeout(() => setToast(null), 4000);
  };

  const methods = type === "edge" ? EDGE_METHODS : CORNER_METHODS;
  const sidebar = (
    <>
      <Label>Show</Label>
      <Seg<PieceType> label="Pieces" value={type} options={[["edge", "Edges"], ["corner", "Corners"]]} onChange={(v) => { setType(v); setSel(null); setEditing(null); }} />
      <Select id="alg-method" label="Method" value={method} options={methods as [MethodId, string][]} onChange={(v) => { setMethodByType((s) => ({ ...s, [type]: v })); setSel(null); setEditing(null); }} />
      <div className="small" style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 12px", padding: "10px 12px", borderRadius: 9, background: "var(--surface)" }}>
        <span className="muted">Buffer</span>
        <span className="mono">{stickerLabel(cfg.buffer, scheme)}</span>
        {HAS_HELPER[method] && cfg.helper !== undefined && (
          <>
            <span className="muted">Helper</span>
            <span className="mono">{stickerLabel(cfg.helper, scheme)}</span>
          </>
        )}
      </div>
      {method === "orozco" && <Seg label="Orozco view" value={orozcoView} options={[["letters", "Letters"], ["pairs", "Pair grid"]]} onChange={setOrozcoView} />}
      <Hr />
      <Label>Filter</Label>
      <Seg<Filter> label="Cases" value={filter} options={[["all", "All"], ["todo", "To do"], ["learned", "Done"], ["custom", "Mine"]]} onChange={setFilter} />
      {showGrid && <Seg label="Colour cells by" value={colorBy} options={[["learned", "Learned"], ["drill", "Drill time"]]} onChange={setColorBy} />}
      <Hr />
      <Label>Your algs</Label>
      <p className="small muted" style={{ margin: 0 }}>
        Edit any alg by clicking it (or open a case and use the panel). You can also import a CSV of <span className="mono">first,second,alg</span> rows (letters from your scheme). Every alg is checked on a virtual cube before it&apos;s saved.
      </p>
      <div className="row">
        <button type="button" className="btn small" onClick={() => fileRef.current?.click()}>
          <Icons.Upload /> Import CSV
        </button>
        <button type="button" className="btn small" onClick={exportCsv}>
          <Icons.Download /> Export
        </button>
        <input ref={fileRef} type="file" accept=".csv,text/csv,text/plain" hidden onChange={(e) => e.target.files?.[0] && importCsv(e.target.files[0]).then(() => (e.target.value = ""))} />
      </div>
      <Hr />
      <NamedAlgsBlock />
    </>
  );

  const learnedCount = pair
    ? ts.flatMap((x) => ts.filter((y) => validPair(ctx, x, y)).map((y) => caseKey(ctx, x, y))).filter((k) => learned[k]).length
    : ts.filter((x) => learned[caseKey(ctx, x)]).length;
  const total = pair && showGrid ? ts.length * ts.length - ts.length - (type === "edge" ? ts.length : 2 * ts.length) : ts.length;

  return (
    <PageLayout sidebar={sidebar}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 22, alignItems: "flex-start" }}>
        <Card
          style={{ flex: "1 1 560px" }}
          title={`${METHOD_NAMES[method]} · ${type === "edge" ? "Edges" : "Corners"}`}
          aside={`${learnedCount} learned${showGrid ? "" : ` of ${total}`}`}
        >
          {showGrid ? (
            <>
              <p className="small muted" style={{ margin: 0 }}>
                Rows are the first letter, columns the second. Numbers are move counts. Hover to play the case on the cube, click to open it.
              </p>
              <div className="pgrid-wrap" onMouseLeave={() => setHover(null)}>
                <table className="pgrid">
                  <thead>
                    <tr>
                      <th />
                      {ts.map((y) => (
                        <th key={y}>{scheme[y]}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {ts.map((x) => (
                      <tr key={x}>
                        <th>{scheme[x]}</th>
                        {ts.map((y) => {
                          if (!validPair(ctx, x, y)) return <td key={y} className="na" />;
                          const k = caseKey(ctx, x, y);
                          const show = pass(k);
                          const isSel = sel?.x === x && sel?.y === y;
                          return (
                            <td
                              key={y}
                              className={(colorBy === "learned" && learned[k] ? "learned " : "") + (custom[k] ? "custom " : "") + (isSel ? "sel" : "")}
                              style={{ ...(cellStyle(k) ?? {}), opacity: show ? 1 : 0.18 }}
                              title={`${scheme[x]}${scheme[y]}`}
                              onMouseEnter={() => setHover({ x, y })}
                              onClick={() => setSel({ x, y })}
                            >
                              {grid?.get(`${x}-${y}`) || ""}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {colorBy === "drill" && (
                <div className="row tiny muted" style={{ gap: 8 }}>
                  <span>Faster</span>
                  <span style={{ width: 120, height: 8, borderRadius: 4, background: "linear-gradient(90deg, rgba(79,142,240,0.18), rgba(79,142,240,0.8))" }} />
                  <span>Slower</span>
                  <span>· blank = not drilled</span>
                </div>
              )}
            </>
          ) : (
            <div className="stack" style={{ gap: 6 }} onMouseLeave={() => setHover(null)}>
              <p className="small muted" style={{ margin: 0 }}>
                Click an alg to edit it. <Kbd>Enter</Kbd> checks it on a virtual cube and saves, <Kbd>Esc</Kbd> cancels. You can write <span className="mono">[A, B]</span>, <span className="mono">[A: B]</span> and named algs like <span className="mono">T*</span>.
              </p>
              {ts.map((x) => {
                const k = caseKey(ctx, x);
                if (!pass(k)) return null;
                const ca = caseAlg(ctx, x);
                const isSel = sel?.x === x && sel.y === undefined;
                const lines: { label?: string; editKey: string; alg: string | undefined; display: string; want?: number[] }[] = ca.main
                  ? [{ editKey: k, alg: editText(ca.main), display: ca.main.display }]
                  : ca.extra.map((e) => ({
                      label: e.label === "First in pair" ? "1st" : e.label === "Second in pair" ? "2nd" : e.label,
                      editKey: e.key ?? "",
                      alg: e.alg ? editText(e.alg) : undefined,
                      display: e.alg?.display ?? "—",
                      want: e.want,
                    }));
                return (
                  <div
                    key={x}
                    role="button"
                    tabIndex={0}
                    onMouseEnter={() => setHover({ x })}
                    onFocus={() => setHover({ x })}
                    onClick={() => setSel({ x })}
                    onKeyDown={(e) => {
                      if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                        e.preventDefault();
                        setSel({ x });
                      }
                    }}
                    style={{
                      display: "grid", gridTemplateColumns: "36px 64px 1fr auto", gap: 12, alignItems: "center", textAlign: "left",
                      padding: "8px 12px", borderRadius: 9, border: `1px solid ${isSel ? "var(--blue)" : "var(--border)"}`, background: isSel ? "rgba(110,168,254,0.08)" : "var(--bg)", cursor: "pointer",
                    }}
                  >
                    <span className="mono" style={{ fontSize: 18, fontWeight: 700 }}>{scheme[x]}</span>
                    <span className="small muted mono">{stickerName(x)}</span>
                    <span className="mono small stack" style={{ overflowWrap: "anywhere", gap: 4 }}>
                      {lines.length === 0 && <span className="muted">—</span>}
                      {lines.map((l) =>
                        editing && editing.key === l.editKey && l.editKey ? (
                          <InlineEditor
                            key={l.editKey}
                            label={l.label}
                            initial={custom[l.editKey] ?? l.alg ?? ""}
                            hasCustom={!!custom[l.editKey]}
                            verify={(d) => (l.want ? verifyAgainst(d, l.want) : verifyCustom(ctx, x, undefined, d))}
                            onSave={(d) => {
                              setCustomAlg(l.editKey, d);
                              setEditing(null);
                            }}
                            onReset={() => {
                              setCustomAlg(l.editKey, null);
                              setEditing(null);
                            }}
                            onCancel={() => setEditing(null)}
                          />
                        ) : (
                          <span
                            key={l.editKey || l.label}
                            className={l.editKey ? "alg-editable" : undefined}
                            title={l.editKey ? "Click to edit" : undefined}
                            onClick={(e) => {
                              if (!l.editKey) return;
                              e.stopPropagation();
                              setSel({ x });
                              setEditing({ key: l.editKey });
                            }}
                          >
                            {l.label && <span className="muted">{l.label} </span>}
                            <span style={{ color: ca.main ? "var(--accent)" : undefined }}>{l.display}</span>
                            {!ca.main && custom[l.editKey] && <span className="pill" style={{ color: "var(--accent)", marginLeft: 6 }}>mine</span>}
                          </span>
                        ),
                      )}
                    </span>
                    <span className="row" style={{ gap: 6 }}>
                      {custom[k] && <span className="pill" style={{ color: "var(--accent)" }}>mine</span>}
                      {learned[k] && <span style={{ color: "var(--green)" }}><Icons.Check /></span>}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
        <Card style={{ flex: "0 1 400px", position: "sticky", top: 80 }}>
          {sel ? (
            <CasePanel key={caseKey(ctx, sel.x, sel.y)} ctx={ctx} x={sel.x} y={sel.y} scheme={scheme} preview={hover && (hover.x !== sel.x || hover.y !== sel.y) ? hover : null} />
          ) : hover ? (
            <CasePanel key="hover" ctx={ctx} x={hover.x} y={hover.y} scheme={scheme} preview={hover} editable={false} />
          ) : (
            <div className="empty">Hover a {showGrid ? "cell" : "letter"} to watch its alg, click to open it.</div>
          )}
        </Card>
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}
    </PageLayout>
  );
}

/** A one-line alg editor that checks the alg on a virtual cube before saving. */
function InlineEditor({ label, initial, hasCustom, verify, onSave, onReset, onCancel }: {
  label?: string; initial: string; hasCustom: boolean;
  verify: (alg: string) => string | null; onSave: (alg: string) => void; onReset: () => void; onCancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const save = () => {
    const d = draft.trim();
    if (!d) return onReset();
    if (d === initial.trim() && !hasCustom) return onCancel();
    const e = verify(d);
    if (e) setErr(e);
    else onSave(d);
  };
  return (
    <span className="stack" style={{ gap: 4 }} onClick={(e) => e.stopPropagation()}>
      <span className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
        {label && <span className="muted">{label}</span>}
        <input
          className="input mono small"
          autoFocus
          value={draft}
          aria-label={label ? `${label} alg` : "Alg"}
          aria-invalid={!!err}
          spellCheck={false}
          autoComplete="off"
          style={{ flex: 1, minWidth: 0, height: 32, padding: "0 8px", ...(err ? { borderColor: "var(--red)" } : {}) }}
          onFocus={(e) => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)}
          onChange={(e) => {
            setDraft(e.target.value);
            setErr(null);
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") {
              e.preventDefault();
              save();
            } else if (e.key === "Escape") {
              e.preventDefault();
              onCancel();
            }
          }}
        />
      </span>
      <span className="row" style={{ gap: 4, fontFamily: "var(--font-sans)" }}>
        <button type="button" className="btn small primary" onClick={save}>
          <Icons.Check /> Save
        </button>
        <button type="button" className="btn small ghost" onClick={onCancel}>
          Cancel
        </button>
        {hasCustom && (
          <button type="button" className="btn small ghost danger" onClick={onReset}>
            Reset to default
          </button>
        )}
      </span>
      {err && <span className="small" style={{ color: "var(--red)", fontFamily: "var(--font-sans)" }}>{err}</span>}
    </span>
  );
}

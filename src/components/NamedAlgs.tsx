"use client";

import { useState } from "react";
import { builtinNamedAlgs, checkNamedAlg } from "@/lib/cube/moves";
import { useApp } from "@/lib/store";
import { Icons, Label } from "./ui";

/** Lists the built-in named algs and lets the user add, edit and delete their own. */
export default function NamedAlgsBlock() {
  const named = useApp((s) => s.namedAlgs);
  const { setNamedAlg } = useApp.getState();
  /** null = closed; "" = adding a new one; otherwise the name being edited */
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [alg, setAlg] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const open = (n: string | null) => {
    setEditing(n ?? "");
    setName(n ?? "");
    setAlg(n ? named[n] : "");
    setErr(null);
  };
  const save = () => {
    let n = name.trim();
    if (n && !n.endsWith("*")) n += "*";
    const a = alg.trim();
    if (!a) return setErr("Type the alg's moves.");
    const others = { ...named };
    if (editing) delete others[editing];
    const clash = Object.keys(others).find((k) => k.toLowerCase() === n.toLowerCase());
    if (clash) return setErr(`You already have ${clash}.`);
    const e = checkNamedAlg(n, a, others);
    if (e) return setErr(e);
    if (editing && editing !== n) setNamedAlg(editing, null);
    setNamedAlg(n, a);
    setEditing(null);
  };
  const entries = Object.entries(named).sort(([a], [b]) => a.localeCompare(b));

  return (
    <>
      <Label>Named algs</Label>
      <p className="small muted" style={{ margin: 0 }}>
        Use these by name inside any alg, e.g. <span className="mono">[R: T*]</span>. Names always end with <span className="mono">*</span>.
      </p>
      {entries.length > 0 && (
        <div className="stack" style={{ gap: 4 }}>
          {entries.map(([n, a]) => (
            <div key={n} className="small" style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "0 8px", alignItems: "center" }}>
              <span className="mono" style={{ color: "var(--accent)" }}>{n}</span>
              <span className="row" style={{ gap: 2, flexWrap: "nowrap", gridRow: "1 / 3", gridColumn: 2 }}>
                <button type="button" className="btn small ghost" onClick={() => open(n)}>Edit</button>
                <button
                  type="button"
                  className="btn small ghost danger"
                  onClick={() => {
                    if (confirm(`Delete ${n}? Your algs that use it will go back to the default.`)) setNamedAlg(n, null);
                  }}
                >
                  Delete
                </button>
              </span>
              <span className="mono tiny muted" style={{ overflowWrap: "anywhere" }}>{a}</span>
            </div>
          ))}
        </div>
      )}
      {editing === null ? (
        <div className="row">
          <button type="button" className="btn small" onClick={() => open(null)}>
            + Add a named alg
          </button>
        </div>
      ) : (
        <div
          className="stack"
          style={{ gap: 6 }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              save();
            } else if (e.key === "Escape") setEditing(null);
          }}
        >
          <input className="input mono small" placeholder="Name, e.g. Sune*" aria-label="Name" value={name} autoFocus spellCheck={false} autoComplete="off" onChange={(e) => { setName(e.target.value); setErr(null); }} style={{ height: 34 }} />
          <input className="input mono small" placeholder="R U R' U R U2 R'" aria-label="Moves" value={alg} spellCheck={false} autoComplete="off" onChange={(e) => { setAlg(e.target.value); setErr(null); }} style={{ height: 34 }} />
          {err && <span className="small" style={{ color: "var(--red)" }}>{err}</span>}
          <div className="row" style={{ gap: 4 }}>
            <button type="button" className="btn small primary" onClick={save}>
              <Icons.Check /> Save
            </button>
            <button type="button" className="btn small ghost" onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </div>
      )}
      <details className="small">
        <summary className="muted" style={{ cursor: "pointer" }}>Built-in names</summary>
        <div className="stack" style={{ gap: 4, marginTop: 6 }}>
          {builtinNamedAlgs().map(({ name: n, alg: a }) => (
            <div key={n} style={{ display: "grid", gridTemplateColumns: "92px 1fr", gap: 8 }}>
              <span className="mono">{n}</span>
              <span className="mono tiny muted" style={{ overflowWrap: "anywhere" }}>{a}</span>
            </div>
          ))}
        </div>
      </details>
    </>
  );
}

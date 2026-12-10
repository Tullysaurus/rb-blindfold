"use client";

import { useState } from "react";
import { Icons } from "./ui";

export default function InlineEditor({ label, initial, hasCustom, verify, onSave, onReset, onCancel }: {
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

"use client";

import type { ReactNode } from "react";

export const Label = ({ children }: { children: ReactNode }) => <div className="label">{children}</div>;
export const Hr = () => <hr className="hr" />;
export const Kbd = ({ children }: { children: ReactNode }) => <kbd className="kbd">{children}</kbd>;

export function Seg<T extends string>({ label, value, options, onChange, disabled, note }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void; disabled?: T[]; note?: React.ReactNode }) {
  return (
    <div className="field">
      <div className="field-label">{label}</div>
      <div className="seg" role="group" aria-label={label} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map(([v, t]) => (
          <button key={v} type="button" aria-pressed={v === value} disabled={disabled?.includes(v)} onClick={() => onChange(v)}>
            {t}
          </button>
        ))}
      </div>
      {note && <div className="tiny muted" style={{ marginTop: 6 }}>{note}</div>}
    </div>
  );
}

export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <span className="t-text">
        <span>{label}</span>
        {hint && <span className="t-hint">{hint}</span>}
      </span>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => onChange(!checked)} />
    </label>
  );
}

export function Select<T extends string>({ id, label, value, options, onChange }: { id: string; label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Card({ title, aside, children, className, style }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <section className={"card " + (className ?? "")} style={style}>
      {(title || aside) && (
        <div className="card-head">
          {title && <h2>{title}</h2>}
          {aside && <span className="small muted">{aside}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

const I = (d: ReactNode, size = 16) =>
  function Icon() {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {d}
      </svg>
    );
  };
export const Icons = {
  Cube: I(<><path d="M12 2 3 7v10l9 5 9-5V7z" /><path d="M3 7l9 5 9-5M12 12v10" /></>, 22),
  Gear: I(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>, 20),
  Refresh: I(<><path d="M21 12a9 9 0 1 1-3-6.7L21 8" /><path d="M21 3v5h-5" /></>),
  Copy: I(<><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></>),
  Rotate: I(<><path d="M3 12a9 9 0 0 0 15 6.7" /><path d="M21 12A9 9 0 0 0 6 5.3" /><path d="M3 5v5h5M21 19v-5h-5" /></>),
  Check: I(<path d="M20 6 9 17l-5-5" />),
  Left: I(<path d="M15 18 9 12l6-6" />),
  Right: I(<path d="m9 18 6-6-6-6" />),
  X: I(<path d="M18 6 6 18M6 6l12 12" />),
  Menu: I(<path d="M4 6h16M4 12h16M4 18h16" />, 20),
  Download: I(<path d="M12 3v12M7 10l5 5 5-5M4 21h16" />),
  Upload: I(<path d="M12 21V9M7 14l5-5 5 5M4 3h16" />),
  Eye: I(<><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>),
  Play: I(<path d="M7 4v16l13-8z" />),
  Timer: I(<><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2M9 2h6" /></>, 20),
  Brain: I(<><path d="M9 3a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V6a3 3 0 0 0-3-3z" /><path d="M15 3a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1" /></>, 20),
  Target: I(<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>, 20),
  Book: I(<><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z" /><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" /></>, 20),
};

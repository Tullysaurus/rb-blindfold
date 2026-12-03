"use client";

import { useState } from "react";
import { fmtMs } from "@/lib/practice";
import type { SolveRecord } from "@/lib/store";

/** Stacked bars per solve: memo (bottom) + execution (top). DNFs are hatched. */
export default function SplitChart({ solves, offset = 0 }: { solves: SolveRecord[]; offset?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = 200, padL = 40, padB = 20, padT = 8;
  if (!solves.length) return <div className="empty">Your memo and execution split will show here.</div>;
  const max = Math.max(...solves.map((s) => s.memoMs + s.execMs)) * 1.1;
  const step = Math.max(1, Math.ceil(max / 1000 / 4 / 10) * 10) * 1000; // gridline every N*10 s
  const ticks: number[] = [];
  for (let t = 0; t <= max; t += step) ticks.push(t);
  const n = solves.length;
  const slot = (W - padL) / n;
  const bw = Math.min(24, slot - 2);
  const y = (ms: number) => H - padB - (ms / max) * (H - padB - padT);
  const h = hover !== null ? solves[hover] : null;
  return (
    <div style={{ position: "relative" }}>
      <div className="row tiny muted" style={{ gap: 16, marginBottom: 6 }}>
        <span className="row" style={{ gap: 6 }}>
          <span style={{ width: 10, height: 10, borderRadius: 2, background: "var(--memo)" }} />
          Memo
        </span>
        <span className="row" style={{ gap: 6 }}>
          <span style={{ width: 10, height: 10, borderRadius: 2, background: "var(--exec)" }} />
          Execution
        </span>
        <span className="row" style={{ gap: 6 }}>
          <span style={{ width: 10, height: 10, borderRadius: 2, background: "repeating-linear-gradient(135deg, var(--faint) 0 2px, transparent 2px 4px)" }} />
          DNF
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label="Memo and execution time per solve">
        <defs>
          <pattern id="dnfhatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="4" height="4" fill="transparent" />
            <rect width="1.6" height="4" fill="rgba(14,16,20,0.55)" />
          </pattern>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W} y1={y(t)} y2={y(t)} stroke="#232833" strokeWidth={1} />
            <text x={padL - 6} y={y(t) + 4} textAnchor="end" fontSize={10} fill="#9AA3B2" fontFamily="var(--font-mono)">
              {Math.round(t / 1000)}s
            </text>
          </g>
        ))}
        {solves.map((s, i) => {
          const x = padL + i * slot + (slot - bw) / 2;
          const ym = y(s.memoMs), yt = y(s.memoMs + s.execMs);
          const base = y(0);
          const dnf = s.penalty === "dnf";
          const r = Math.min(4, bw / 2);
          const memoH = Math.max(0, base - ym);
          const execH = Math.max(0, ym - yt - 2);
          return (
            <g key={s.id} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} opacity={hover === null || hover === i ? 1 : 0.55}>
              <rect x={padL + i * slot} y={padT} width={slot} height={H - padT - padB} fill="transparent" />
              <rect x={x} y={ym} width={bw} height={memoH} fill="var(--memo)" />
              {dnf && <rect x={x} y={ym} width={bw} height={memoH} fill="url(#dnfhatch)" />}
              {execH > 0 && <path d={`M${x},${ym - 2} v${-(execH - r)} q0,${-r} ${r},${-r} h${bw - 2 * r} q${r},0 ${r},${r} v${execH - r} z`} fill="var(--exec)" />}
              {dnf && execH > 0 && <path d={`M${x},${ym - 2} v${-(execH - r)} q0,${-r} ${r},${-r} h${bw - 2 * r} q${r},0 ${r},${r} v${execH - r} z`} fill="url(#dnfhatch)" />}
            </g>
          );
        })}
        <line x1={padL} x2={W} y1={y(0)} y2={y(0)} stroke="#2A303B" strokeWidth={1} />
      </svg>
      {h && hover !== null && (
        <div
          className="popover"
          style={{ position: "absolute", top: 24, left: `min(calc(${((padL + hover * (W - padL) / n) / W) * 100}% + 12px), calc(100% - 200px))`, width: 190, borderColor: "var(--border)" }}
        >
          <span className="tiny muted">Solve {offset + hover + 1}</span>
          <span className="mono" style={{ fontWeight: 700, fontSize: 16 }}>{h.penalty === "dnf" ? `DNF (${fmtMs(h.memoMs + h.execMs)})` : fmtMs(h.memoMs + h.execMs + (h.penalty === "+2" ? 2000 : 0)) + (h.penalty === "+2" ? "+" : "")}</span>
          <span className="small"><span className="mono">{fmtMs(h.memoMs)}</span> <span className="muted">memo</span></span>
          <span className="small"><span className="mono">{fmtMs(h.execMs)}</span> <span className="muted">execution</span></span>
          {h.dnfCause && <span className="tiny" style={{ color: "var(--red)" }}>{h.dnfCause}</span>}
        </div>
      )}
    </div>
  );
}

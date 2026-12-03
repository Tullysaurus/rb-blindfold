"use client";

import { FACE_COLORS, type Highlight } from "@/lib/cube/colors";
import { STICKERS, TYPE_OF, type Face, type LetterScheme, type State } from "@/lib/cube/model";

const POS: Record<Face, [number, number]> = { U: [1, 0], L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1], D: [1, 2] };

interface Props {
  state: State;
  cell?: number;
  letters?: LetterScheme | null;
  highlight?: Highlight | null;
  selected?: number;
  onPick?: (i: number) => void;
  label?: string;
  /** letters drawn for every sticker even if solved colors are hidden (scheme editor) */
  className?: string;
}

export default function NetView({ state, cell = 22, letters, highlight, selected = -1, onPick, label, className }: Props) {
  const fw = cell * 3 + 6;
  const W = fw * 4, H = fw * 3;
  const ring = new Set(highlight?.ring ?? []);
  const tint = new Set(highlight?.tint ?? []);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width={W}
      height={H}
      role="img"
      aria-label={label ?? "Cube net"}
      className={className}
      style={{ display: "block", maxWidth: "100%", height: "auto" }}
    >
      {STICKERS.map((s) => {
        const [fx, fy] = POS[s.face];
        const k = s.index % 9;
        const r = Math.floor(k / 3), c = k % 3;
        const x = fx * fw + c * cell + 2, y = fy * fw + r * cell + 2;
        const sz = cell - 3;
        const isSel = s.index === selected;
        const isRing = ring.has(s.index);
        const letter = letters && TYPE_OF[s.index] !== "center" ? letters[s.index] : null;
        const pickable = !!onPick && TYPE_OF[s.index] !== "center";
        return (
          <g
            key={s.index}
            onClick={pickable ? () => onPick!(s.index) : undefined}
            style={pickable ? { cursor: "pointer" } : undefined}
          >
            <rect
              x={x}
              y={y}
              width={sz}
              height={sz}
              rx={3}
              fill={FACE_COLORS[STICKERS[state[s.index]].face]}
              stroke={isSel ? "#F2B544" : isRing ? "#FFFFFF" : "none"}
              strokeWidth={isSel || isRing ? 2.5 : 0}
            />
            {tint.has(s.index) && !isRing && <rect x={x} y={y} width={sz} height={sz} rx={3} fill="#FFFFFF" fillOpacity={0.3} />}
            {letter && (
              <text
                x={x + sz / 2}
                y={y + sz / 2 + cell * 0.17}
                textAnchor="middle"
                fontFamily="var(--font-mono), monospace"
                fontSize={Math.round(cell * 0.46)}
                fontWeight={700}
                fill="rgba(10,12,16,0.78)"
              >
                {letter}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

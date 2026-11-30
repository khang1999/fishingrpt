import { compassPoint } from "@/lib/format/direction";

const TICKS = Array.from({ length: 16 }, (_, i) => i * 22.5);

/** Small compass: the arrow points where the wind blows toward; the label names where it comes from. */
export function WindCompass({ fromDeg, size = 112 }: { fromDeg: number; size?: number }) {
  const c = 50;
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role="img"
      aria-label={`Wind from ${compassPoint(fromDeg)}, ${Math.round(fromDeg)} degrees`}
      className="shrink-0"
    >
      <circle cx={c} cy={c} r={38} fill="none" stroke="var(--rule-strong)" strokeWidth={1} />
      {TICKS.map((deg) => {
        const major = deg % 90 === 0;
        const rad = (deg * Math.PI) / 180;
        const r0 = major ? 33 : 35.5;
        return (
          <line
            key={deg}
            x1={c + Math.sin(rad) * r0}
            y1={c - Math.cos(rad) * r0}
            x2={c + Math.sin(rad) * 38}
            y2={c - Math.cos(rad) * 38}
            stroke={major ? "var(--ink-muted)" : "var(--rule-strong)"}
            strokeWidth={1}
          />
        );
      })}
      {(["N", "E", "S", "W"] as const).map((label, i) => {
        const rad = (i * 90 * Math.PI) / 180;
        return (
          <text
            key={label}
            x={c + Math.sin(rad) * 46}
            y={c - Math.cos(rad) * 46}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={8.5}
            fontWeight={label === "N" ? 600 : 400}
            fill="var(--ink-muted)"
          >
            {label}
          </text>
        );
      })}
      <g transform={`rotate(${fromDeg + 180} ${c} ${c})`}>
        <line x1={c} y1={c + 26} x2={c} y2={c - 20} stroke="var(--wind)" strokeWidth={3} strokeLinecap="round" />
        <path d={`M ${c} ${c - 30} L ${c - 7} ${c - 17} L ${c + 7} ${c - 17} Z`} fill="var(--wind)" />
      </g>
      <circle cx={c} cy={c} r={2.5} fill="var(--surface)" stroke="var(--wind)" strokeWidth={1.5} />
    </svg>
  );
}

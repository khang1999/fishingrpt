import type { ReactNode } from "react";

/**
 * Explanatory diagrams for the Learn articles. They are schematic, drawn from simple
 * curves rather than any station's data, and use theme colors so they work in dark mode.
 */

// Narrow enough that 12-unit text stays legible when a figure shrinks to a phone's width
const W = 520;
const H = 240;
const PAD = { left: 36, right: 12, top: 28, bottom: 34 };
const plotW = W - PAD.left - PAD.right;
const plotH = H - PAD.top - PAD.bottom;

/** Mixed semidiurnal tide over 24 hours, in feet: two highs and two unequal lows. */
const tideFt = (h: number) =>
  1.6 + 1.5 * Math.cos((2 * Math.PI * (h - 5)) / 12.42) + 0.35 * Math.cos((2 * Math.PI * (h - 4)) / 24.84);
/** Current speed proxy: flow follows the rate of change, but turns later than the tide. */
const currentKn = (h: number, lagHours: number) => -Math.sin((2 * Math.PI * (h - lagHours - 5)) / 12.42);

const Y_MIN = -0.8;
const Y_MAX = 3.9;
const x = (h: number) => PAD.left + (h / 24) * plotW;
const y = (ft: number) => PAD.top + ((Y_MAX - ft) / (Y_MAX - Y_MIN)) * plotH;

function path(fn: (h: number) => number, scaleY: (v: number) => number = y): string {
  return Array.from({ length: 145 }, (_, i) => {
    const h = (i / 144) * 24;
    return `${i ? "L" : "M"}${x(h).toFixed(1)} ${scaleY(fn(h)).toFixed(1)}`;
  }).join(" ");
}

/** Local extremes of the schematic tide, found numerically. */
function extremes() {
  const out: { h: number; ft: number; type: "high" | "low" }[] = [];
  for (let i = 1; i < 24 * 12; i++) {
    const [a, b, c] = [(i - 1) / 12, i / 12, (i + 1) / 12].map(tideFt);
    if (b > a && b > c) out.push({ h: i / 12, ft: b, type: "high" });
    if (b < a && b < c) out.push({ h: i / 12, ft: b, type: "low" });
  }
  return out;
}

const hourLabel = (h: number) => (h % 24 === 0 ? "12 AM" : h === 12 ? "12 PM" : h < 12 ? `${h} AM` : `${h - 12} PM`);

function Axes() {
  return (
    <g fontSize={12} fill="var(--ink-muted)">
      {[0, 6, 12, 18, 24].map((h) => (
        <g key={h}>
          <line x1={x(h)} x2={x(h)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--rule)" />
          <text x={x(h)} y={H - PAD.bottom + 16} textAnchor={h === 0 ? "start" : h === 24 ? "end" : "middle"}>
            {hourLabel(h)}
          </text>
        </g>
      ))}
      {[0, 2].map((ft) => (
        <text key={ft} x={PAD.left - 6} y={y(ft) + 4} textAnchor="end">
          {ft} ft
        </text>
      ))}
    </g>
  );
}

export function Figure({ caption, children }: { caption: ReactNode; children: ReactNode }) {
  return (
    <figure className="my-8">
      <div className="border-y border-rule py-3">{children}</div>
      <figcaption className="mt-2 text-[13px] leading-relaxed text-ink-muted">{caption}</figcaption>
    </figure>
  );
}

export function TideChartFigure() {
  const events = extremes();
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="A tide curve over one day with two high and two low tides"
      className="mx-auto h-auto w-full max-w-[620px]"
    >
      <Axes />
      <line x1={PAD.left} x2={W - PAD.right} y1={y(0)} y2={y(0)} stroke="var(--ink-muted)" strokeDasharray="4 3" />
      <text x={x(0) + 4} y={y(0) - 6} fontSize={12} fill="var(--ink-secondary)">
        0 ft = MLLW
      </text>
      <path d={`${path(tideFt)} L${x(24)} ${y(Y_MIN)} L${x(0)} ${y(Y_MIN)} Z`} fill="var(--tide)" fillOpacity={0.08} />
      <path d={path(tideFt)} fill="none" stroke="var(--tide)" strokeWidth={2.5} strokeLinecap="round" />
      {events.map((e) => (
        <g key={e.h}>
          <circle cx={x(e.h)} cy={y(e.ft)} r={4} fill="var(--surface)" stroke="var(--tide)" strokeWidth={2} />
          <text
            x={x(e.h)}
            y={e.type === "high" ? y(e.ft) - 10 : y(e.ft) + 18}
            textAnchor={e.h > 22 ? "end" : e.h < 2 ? "start" : "middle"}
            fontSize={12}
            fill="var(--ink)"
          >
            {e.type === "high" ? "High" : "Low"} {e.ft.toFixed(1)} ft
          </text>
        </g>
      ))}
      <text x={x(8.6)} y={y(3.1)} fontSize={12} fill="var(--ink-secondary)">
        Falling (ebb)
      </text>
      <text x={x(15.8)} y={y(2.45)} fontSize={12} fill="var(--ink-secondary)" textAnchor="end">
        Rising (flood)
      </text>
    </svg>
  );
}

export function SlackWaterFigure() {
  const lag = 1.2;
  const cy = (v: number) => PAD.top + plotH / 2 - v * (plotH / 2 - 6);
  // The current crosses zero (slack) `lag` hours after each high and low tide
  const slack = Array.from({ length: 5 }, (_, k) => 5 + lag + (k - 1) * 6.21).filter((h) => h > 0.5 && h < 23.5);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="Tide height and tidal current over one day, with slack water after each high and low tide"
      className="mx-auto h-auto w-full max-w-[620px]"
    >
      <Axes />
      {slack.map((h) => (
        <rect
          key={h}
          x={x(h - 0.4)}
          y={PAD.top}
          width={x(0.8) - x(0)}
          height={plotH}
          fill="var(--ink)"
          fillOpacity={0.06}
        />
      ))}
      <line x1={PAD.left} x2={W - PAD.right} y1={cy(0)} y2={cy(0)} stroke="var(--rule-strong)" />
      <path
        d={path((h) => currentKn(h, lag), cy)}
        fill="none"
        stroke="var(--accent)"
        strokeWidth={2}
        strokeDasharray="6 4"
      />
      <path d={path(tideFt)} fill="none" stroke="var(--tide)" strokeWidth={2.5} strokeLinecap="round" />
      <g fontSize={12} fill="var(--ink-secondary)">
        <line x1={PAD.left} x2={PAD.left + 20} y1={11} y2={11} stroke="var(--tide)" strokeWidth={2.5} />
        <text x={PAD.left + 26} y={15}>
          Tide height
        </text>
        <line
          x1={PAD.left + 110}
          x2={PAD.left + 130}
          y1={11}
          y2={11}
          stroke="var(--accent)"
          strokeWidth={2}
          strokeDasharray="6 4"
        />
        <text x={PAD.left + 136} y={15}>
          Current
        </text>
        <rect x={PAD.left + 210} y={4} width={12} height={12} fill="var(--ink)" fillOpacity={0.08} />
        <text x={PAD.left + 228} y={15}>
          Slack
        </text>
      </g>
    </svg>
  );
}

export function SolunarFigure() {
  const top = 48;
  const band = 44;
  const periods = [
    { start: 4.4, end: 6.4, kind: "major", label: "Moon overhead" },
    { start: 16.9, end: 18.9, kind: "major", label: "Moon underfoot" },
    { start: 11.2, end: 12.2, kind: "minor", label: "Moonset" },
    { start: 22.8, end: 23.8, kind: "minor", label: "Moonrise" },
  ] as const;
  return (
    <svg
      viewBox={`0 0 ${W} 124`}
      role="img"
      aria-label="A day with two two-hour major periods and two one-hour minor periods"
      className="mx-auto h-auto w-full max-w-[620px]"
    >
      {[0, 6, 12, 18, 24].map((h) => (
        <g key={h}>
          <line x1={x(h)} x2={x(h)} y1={top - 6} y2={top + band + 6} stroke="var(--rule)" />
          <text
            x={x(h)}
            y={top + band + 22}
            fontSize={12}
            fill="var(--ink-muted)"
            textAnchor={h === 0 ? "start" : h === 24 ? "end" : "middle"}
          >
            {hourLabel(h)}
          </text>
        </g>
      ))}
      <rect x={x(0)} y={top} width={plotW} height={band} fill="none" stroke="var(--rule-strong)" />
      {periods.map((p) => {
        // Labels near the end of the day align to it instead of running off the figure
        const atEnd = p.end > 23;
        const labelX = atEnd ? x(p.end) : (x(p.start) + x(p.end)) / 2;
        const anchor = atEnd ? "end" : "middle";
        return (
          <g key={p.label}>
            <rect
              x={x(p.start)}
              y={p.kind === "major" ? top : top + band / 4}
              width={x(p.end) - x(p.start)}
              height={p.kind === "major" ? band : band / 2}
              fill="var(--accent)"
              fillOpacity={p.kind === "major" ? 0.75 : 0.35}
            />
            <text x={labelX} y={top - 26} textAnchor={anchor} fontSize={12} fill="var(--ink)">
              {p.kind === "major" ? "Major" : "Minor"}
            </text>
            <text x={labelX} y={top - 12} textAnchor={anchor} fontSize={12} fill="var(--ink-secondary)">
              {p.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

import type { TidalWindow, TimeRange } from "@/lib/forecast/day";
import type { TideEvent } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Lightweight SVG tide curve for small multiples; no chart library. */
export function MiniTideCurve({
  points,
  range,
  yMin,
  yMax,
  windows = [],
  events = [],
  now = null,
  filled = false,
  className,
}: {
  points: [number, number][];
  range: TimeRange;
  yMin: number;
  yMax: number;
  windows?: readonly TidalWindow[];
  events?: readonly TideEvent[];
  now?: number | null;
  filled?: boolean;
  className?: string;
}) {
  const { start, end } = range;
  const H = 30;
  const x = (t: number) => ((t - start) / (end - start)) * 100;
  const y = (h: number) => H - 2 - ((h - yMin) / (yMax - yMin || 1)) * (H - 6);
  const line = points.map(([t, h], i) => `${i ? "L" : "M"}${x(t).toFixed(2)},${y(h).toFixed(2)}`).join("");
  return (
    <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" className={cn("h-8 w-full", className)} aria-hidden>
      {windows
        .filter((w) => w.end > start && w.start < end)
        .map((w) => (
          <rect
            key={w.eventTime}
            x={x(Math.max(w.start, start))}
            width={x(Math.min(w.end, end)) - x(Math.max(w.start, start))}
            y={0}
            height={H}
            fill="var(--tide)"
            opacity={w.type === "high" ? 0.14 : 0.06}
          />
        ))}
      {filled && points.length > 1 && (
        <path d={`${line}L${x(points[points.length - 1][0])},${H}L${x(points[0][0])},${H}Z`} fill="var(--tide-fill)" />
      )}
      <path d={line} fill="none" stroke="var(--tide)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      {now !== null && now >= start && now < end && (
        <line
          x1={x(now)}
          x2={x(now)}
          y1={0}
          y2={H}
          stroke="var(--ink)"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      )}
      {events.map((e) => {
        const t = Date.parse(e.time);
        if (t < start || t >= end) return null;
        return (
          <line
            key={e.time}
            x1={x(t)}
            x2={x(t)}
            y1={y(e.heightM) - 2}
            y2={y(e.heightM) + 2}
            stroke="var(--tide)"
            strokeWidth={5}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </svg>
  );
}

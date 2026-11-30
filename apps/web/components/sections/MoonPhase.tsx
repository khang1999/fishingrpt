/**
 * Moon disc lit according to the ecliptic phase angle (0 new, 180 full), as seen
 * from the northern hemisphere: waxing light on the right, waning on the left.
 */
export function MoonPhase({ angle, size = 56 }: { angle: number; size?: number }) {
  const r = 20;
  const c = 24;
  const a = ((angle % 360) + 360) % 360;
  const waxing = a < 180;
  const rx = Math.abs(Math.cos((a * Math.PI) / 180)) * r;
  // Gibbous phases bulge the terminator past the center line
  const gibbous = a > 90 && a < 270;
  const limbSweep = waxing ? 1 : 0;
  const terminatorSweep = waxing ? (gibbous ? 1 : 0) : gibbous ? 0 : 1;
  const lit = `M ${c} ${c - r} A ${r} ${r} 0 0 ${limbSweep} ${c} ${c + r} A ${rx} ${r} 0 0 ${terminatorSweep} ${c} ${c - r} Z`;
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden className="shrink-0">
      <circle cx={c} cy={c} r={r} fill="var(--surface-sunken)" stroke="var(--rule-strong)" strokeWidth={1} />
      <path d={lit} fill="var(--solunar-minor)" />
      <circle cx={c} cy={c} r={r} fill="none" stroke="var(--rule-strong)" strokeWidth={1} />
    </svg>
  );
}

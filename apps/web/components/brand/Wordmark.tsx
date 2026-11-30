import { cn } from "@/lib/utils";

/**
 * The Fishing Report mark: one tide cycle with a high-water marker, drawn the way the
 * integrated forecast draws tides. Path data is shared with the favicon and social images.
 */
export const MARK_PATH = "M2 11C4.4 11 5.6 5 8.5 5S12.6 17 15.5 17 19.6 11 22 11";
export const MARK_DOT = { cx: 8.5, cy: 5, r: 2.1 };
/** The datum line the tide is measured from. */
export const MARK_BASELINE = "M2.5 21.5h19";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className={cn("size-5 text-tide", className)}>
      <path d={MARK_PATH} stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" />
      <circle {...MARK_DOT} fill="var(--surface)" stroke="currentColor" strokeWidth={1.8} />
      <path d={MARK_BASELINE} stroke="currentColor" strokeOpacity={0.45} strokeWidth={1.6} strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <BrandMark />
      <span className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Fishing Report</span>
    </span>
  );
}

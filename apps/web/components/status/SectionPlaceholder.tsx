import { cn } from "@/lib/utils";

interface SectionPlaceholderProps {
  height: number;
  label: string;
  className?: string;
}

/** Reserves the final footprint of a section that has no content yet. */
export function SectionPlaceholder({ height, label, className }: SectionPlaceholderProps) {
  return (
    <div className={cn("rounded-sm bg-surface-sunken/70", className)} style={{ height }}>
      <span className="sr-only">{label} is not available yet.</span>
    </div>
  );
}

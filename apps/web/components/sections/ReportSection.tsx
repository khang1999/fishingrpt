import type { ReactNode, Ref } from "react";

import { cn } from "@/lib/utils";

/** A report section with an anchor target, heading, optional controls and an unobtrusive footnote. */
export function ReportSection({
  id,
  title,
  aside,
  footer,
  children,
  className,
  sectionRef,
}: {
  id: string;
  title: string;
  aside?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
  sectionRef?: Ref<HTMLElement>;
}) {
  return (
    <section
      ref={sectionRef}
      id={id}
      data-report-section
      tabIndex={-1}
      aria-labelledby={`${id}-heading`}
      className={cn("mt-12 border-t border-rule pt-7 focus:outline-none", className)}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id={`${id}-heading`} className="text-lg font-semibold text-ink">
          {title}
        </h2>
        {aside}
      </div>
      <div className="mt-4">{children}</div>
      {footer && <div className="mt-3">{footer}</div>}
    </section>
  );
}

/** Small uppercase-free caption used above tables and grouped values. */
export function SubHeading({ children, className }: { children: ReactNode; className?: string }) {
  return <h3 className={cn("text-[13px] font-medium text-ink-secondary", className)}>{children}</h3>;
}

/** Compact table typography shared by report tables. */
export const TABLE = {
  /** Wraps a table so narrow screens scroll it sideways instead of wrapping every cell. */
  scroll: "relative overflow-x-auto",
  table: "w-full whitespace-nowrap border-collapse text-sm tabular-nums",
  th: "border-b border-rule-strong py-1.5 pr-4 text-left text-xs font-medium text-ink-muted",
  td: "border-b border-rule py-2 pr-4 align-baseline text-ink",
};

/** Lets wide content scroll sideways on narrow screens; focusable so the keyboard can scroll it too. */
export function ScrollRegion({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className={cn(TABLE.scroll, className)}>
      {children}
    </div>
  );
}

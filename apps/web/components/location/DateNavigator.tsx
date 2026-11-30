"use client";

import { formatLocalDateLabel } from "@/lib/format/time";
import { useReportDate } from "@/lib/forecast/report-date";
import { cn } from "@/lib/utils";

/** Compact date control. Changing the day updates every section together. */
export function DateNavigator() {
  const { week, date, setDate } = useReportDate();

  if (week.length === 0) {
    return <div aria-hidden className="h-8 w-[476px] max-w-full rounded-md bg-surface-sunken/70" />;
  }

  return (
    <div
      role="group"
      aria-label="Forecast date"
      className="relative flex max-w-full overflow-x-auto rounded-md border border-rule"
    >
      {week.map((day, i) => {
        const selected = day === date;
        const [weekday, , dayOfMonth] = formatLocalDateLabel(day, "short").replace(",", "").split(" ");
        return (
          <button
            key={day}
            type="button"
            aria-pressed={selected}
            aria-label={formatLocalDateLabel(day, "long")}
            onClick={() => setDate(day)}
            className={cn(
              "h-8 shrink-0 px-3 text-[13px] tabular-nums",
              i > 0 && "border-l border-rule",
              selected
                ? "bg-accent-soft font-medium text-accent"
                : "text-ink-secondary hover:bg-surface-sunken hover:text-ink",
            )}
          >
            {i === 0 ? "Today" : `${weekday} ${dayOfMonth}`}
          </button>
        );
      })}
    </div>
  );
}

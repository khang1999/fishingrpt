"use client";

import { formatLocalDateLabel } from "@/lib/format/time";
import { useReportDate } from "@/lib/forecast/report-date";
import { cn } from "@/lib/utils";

/** Compact date control. Changing the day updates every section together. */
export function DateNavigator() {
  const { week, date, setDate } = useReportDate();

  if (week.length === 0) {
    return <div aria-hidden className="h-8 w-full rounded-md bg-surface-sunken/70 md:w-[476px]" />;
  }

  return (
    <div
      role="group"
      aria-label="Forecast date"
      className="relative flex w-full max-w-full overflow-x-auto rounded-md border border-rule md:w-auto"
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
              // Seven days share a phone's width equally; wider screens size each to its label
              "h-8 min-w-0 flex-1 whitespace-nowrap px-0 text-xs tabular-nums md:flex-none md:shrink-0 md:px-3 md:text-[13px]",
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

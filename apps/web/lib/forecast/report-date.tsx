"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { useLocationScope } from "@/lib/analytics/location-scope";
import { locationProperties } from "@/lib/analytics/properties";
import { track } from "@/lib/analytics/track";
import { daysBetween, localDayRange, todayIn } from "@/lib/format/time";
import { useNow } from "@/lib/hooks/useNow";
import type { LocalDate } from "@/lib/types";

import type { TimeRange } from "./day";
import { dateParam, forecastWeek, resolveSelectedDate } from "./selected-date";

interface ReportDateValue {
  timeZone: string;
  /** Null until mounted: "today" depends on the visitor's clock. */
  now: number | null;
  date: LocalDate | null;
  today: LocalDate | null;
  isToday: boolean;
  range: TimeRange | null;
  week: LocalDate[];
  setDate: (date: LocalDate) => void;
}

const ReportDateContext = createContext<ReportDateValue | null>(null);

/** The selected forecast day, shared by every section and kept in `?date=`. */
export function ReportDateProvider({ timeZone, children }: { timeZone: string; children: ReactNode }) {
  const now = useNow(60_000);
  const location = useLocationScope();
  const [param, setParam] = useState<string | null>(null);

  useEffect(() => {
    const read = () => setParam(new URLSearchParams(window.location.search).get("date"));
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  // Changing the day replaces the history entry: Back leaves the location instead of stepping through dates
  const setDate = useCallback(
    (date: LocalDate) => {
      const nowMs = Date.now();
      const today = todayIn(timeZone, nowMs);
      const current = resolveSelectedDate(param, timeZone, nowMs).date;
      const url = new URL(window.location.href);
      const next = dateParam(date, today);
      if (next) url.searchParams.set("date", next);
      else url.searchParams.delete("date");
      window.history.replaceState(window.history.state, "", url);
      setParam(next);
      if (location && current !== date) {
        track("forecast_date_changed", {
          ...locationProperties(location),
          forecast_date: date,
          days_ahead: Math.max(0, daysBetween(today, date)),
        });
      }
    },
    [timeZone, param, location],
  );

  const value = useMemo<ReportDateValue>(() => {
    if (now === null) {
      return { timeZone, now, date: null, today: null, isToday: true, range: null, week: [], setDate };
    }
    const selected = resolveSelectedDate(param, timeZone, now);
    const [start, end] = localDayRange(selected.date, timeZone);
    return {
      timeZone,
      now,
      date: selected.date,
      today: selected.today,
      isToday: selected.offset === 0,
      range: { start, end },
      week: forecastWeek(selected.today),
      setDate,
    };
  }, [now, param, timeZone, setDate]);

  return <ReportDateContext.Provider value={value}>{children}</ReportDateContext.Provider>;
}

export function useReportDate(): ReportDateValue {
  const value = useContext(ReportDateContext);
  if (!value) throw new Error("useReportDate must be used inside ReportDateProvider");
  return value;
}

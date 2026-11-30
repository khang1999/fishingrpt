import type { Instant, LocalDate } from "@/lib/types";

export type TimeFormat = "12h" | "24h";

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string) {
  let f = partsFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsFormatters.set(timeZone, f);
  }
  return f;
}

export function toMs(instant: Instant | number): number {
  return typeof instant === "number" ? instant : Date.parse(instant);
}

export function toInstant(ms: number): Instant {
  return new Date(Math.round(ms / 1000) * 1000).toISOString().replace(".000Z", "Z");
}

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export function zonedParts(instant: Instant | number, timeZone: string): ZonedParts {
  const out: Record<string, number> = {};
  for (const part of partsFormatter(timeZone).formatToParts(toMs(instant))) {
    if (part.type !== "literal") out[part.type] = Number(part.value);
  }
  return out as unknown as ZonedParts;
}

/** Local wall-clock time minus UTC, in ms, at the given instant. */
export function timeZoneOffsetMs(instant: Instant | number, timeZone: string): number {
  const ms = toMs(instant);
  const p = zonedParts(ms, timeZone);
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return wall - Math.floor(ms / 1000) * 1000;
}

function parseLocalDate(date: LocalDate): [number, number, number] {
  const [y, m, d] = date.split("-").map(Number);
  return [y, m, d];
}

function formatLocalDate(y: number, m: number, d: number): LocalDate {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function isLocalDate(value: string): value is LocalDate {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = parseLocalDate(value);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function localDateOf(instant: Instant | number, timeZone: string): LocalDate {
  const p = zonedParts(instant, timeZone);
  return formatLocalDate(p.year, p.month, p.day);
}

export function todayIn(timeZone: string, now: number = Date.now()): LocalDate {
  return localDateOf(now, timeZone);
}

/** UTC ms of local midnight that starts `date` in `timeZone`. */
export function startOfLocalDay(date: LocalDate, timeZone: string): number {
  const [y, m, d] = parseLocalDate(date);
  const wallMidnight = Date.UTC(y, m - 1, d);
  const firstGuess = wallMidnight - timeZoneOffsetMs(wallMidnight, timeZone);
  // The offset at the true instant can differ from the guess across a DST change
  return wallMidnight - timeZoneOffsetMs(firstGuess, timeZone);
}

/** [start, end) of a local calendar day in UTC ms. Days are 23–25 hours around DST changes. */
export function localDayRange(date: LocalDate, timeZone: string): [number, number] {
  return [startOfLocalDay(date, timeZone), startOfLocalDay(addDays(date, 1), timeZone)];
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const [y, m, d] = parseLocalDate(date);
  const dt = new Date(Date.UTC(y, m - 1, d) + days * DAY_MS);
  return formatLocalDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function daysBetween(from: LocalDate, to: LocalDate): number {
  const [y1, m1, d1] = parseLocalDate(from);
  const [y2, m2, d2] = parseLocalDate(to);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / DAY_MS);
}

const timeFormatters = new Map<string, Intl.DateTimeFormat>();

/** "6:57 AM" or "06:57" in the location's timezone. */
export function formatTime(
  instant: Instant | number,
  timeZone: string,
  format: TimeFormat,
): string {
  const key = `${timeZone}|${format}`;
  let f = timeFormatters.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: format === "12h" ? "numeric" : "2-digit",
      minute: "2-digit",
      hourCycle: format === "12h" ? "h12" : "h23",
    });
    timeFormatters.set(key, f);
  }
  // ICU emits a narrow no-break space before AM/PM; normalize for consistent layout
  return f.format(toMs(instant)).replace(/\u202f/g, " ");
}

/** "4:50–6:50 PM", "11:09 PM–12:09 AM" or "16:50–18:50". */
export function formatTimeRange(
  start: Instant | number,
  end: Instant | number,
  timeZone: string,
  format: TimeFormat,
): string {
  const a = formatTime(start, timeZone, format);
  const b = formatTime(end, timeZone, format);
  if (format === "12h" && a.slice(-2) === b.slice(-2)) return `${a.slice(0, -3)}–${b}`;
  return `${a}–${b}`;
}

/** "in 45 min", "in 2 h 10 min" */
export function formatRelative(from: number, to: number): string {
  const minutes = Math.max(0, Math.round((to - from) / MINUTE_MS));
  return minutes === 0 ? "now" : `in ${formatDuration(minutes)}`;
}

/** "just now", "12 min ago", "3 h ago", "2 days ago" */
export function formatAge(from: number, now: number): string {
  const minutes = Math.max(0, Math.floor((now - from) / MINUTE_MS));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} days ago`;
}

/** "3 PM" or "15:00" for axis ticks. */
export function formatHourTick(instant: Instant | number, timeZone: string, format: TimeFormat): string {
  const text = formatTime(instant, timeZone, format);
  return format === "12h" ? text.replace(":00", "") : text;
}

const DATE_STYLES = {
  weekday: { weekday: "short" },
  short: { weekday: "short", month: "short", day: "numeric" },
  long: { weekday: "long", month: "long", day: "numeric", year: "numeric" },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

/** Formats a calendar date. LocalDate has no timezone, so it is rendered as a UTC date. */
export function formatLocalDateLabel(
  date: LocalDate,
  style: keyof typeof DATE_STYLES = "short",
): string {
  const [y, m, d] = parseLocalDate(date);
  return new Intl.DateTimeFormat("en-US", { ...DATE_STYLES[style], timeZone: "UTC" }).format(
    Date.UTC(y, m - 1, d),
  );
}

/** Short zone label such as "EST" or "PDT" at the given instant. */
export function formatTimeZoneName(timeZone: string, at: Instant | number = Date.now()): string {
  const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" })
    .formatToParts(toMs(at))
    .find((p) => p.type === "timeZoneName");
  return part?.value ?? timeZone;
}

/** "45 min", "2 h", "1 h 30 min" */
export function formatDuration(minutes: number): string {
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

export function minutesBetween(a: Instant | number, b: Instant | number): number {
  return (toMs(b) - toMs(a)) / MINUTE_MS;
}

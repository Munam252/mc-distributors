// Shared helpers for the 4 reports.

/** Beginning of given day (local time). */
export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** End of given day (local time). */
export function endOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

/** First day of the month containing d. */
export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

/** YYYY-MM-DD string of a Date, in local time. */
export function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Parse YYYY-MM-DD as local date (Date constructor with string is UTC, which we DON'T want). */
export function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/**
 * Common "quick-pick" date ranges used in reports + salesman performance pages.
 * Each preset returns { from, to } in local time.
 */
export type DatePresetKey =
  | "TODAY" | "LAST_7" | "LAST_15" | "THIS_MONTH" | "LAST_30" | "LAST_90";

export const DATE_PRESETS: { key: DatePresetKey; label: string }[] = [
  { key: "TODAY",      label: "Today" },
  { key: "LAST_7",     label: "Last 7 days" },
  { key: "LAST_15",    label: "Last 15 days" },
  { key: "THIS_MONTH", label: "This month" },
  { key: "LAST_30",    label: "Last 30 days" },
  { key: "LAST_90",    label: "Last 90 days" },
];

export function rangeForPreset(key: DatePresetKey, today: Date = new Date()): { from: Date; to: Date } {
  const t = startOfDay(today);
  const back = (days: number) => new Date(t.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  switch (key) {
    case "TODAY":      return { from: t,             to: today };
    case "LAST_7":     return { from: back(7),       to: today };
    case "LAST_15":    return { from: back(15),      to: today };
    case "LAST_30":    return { from: back(30),      to: today };
    case "LAST_90":    return { from: back(90),      to: today };
    case "THIS_MONTH": return { from: startOfMonth(today), to: today };
  }
}

/** Identify which preset (if any) matches the given range. Used to highlight the active button. */
export function matchPreset(from: Date, to: Date, today: Date = new Date()): DatePresetKey | null {
  const t = startOfDay(today);
  const f = startOfDay(from);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  // "to" usually equals today; we don't require it to match exactly to today's *time*, just day.
  if (!sameDay(to, today) && !sameDay(startOfDay(to), t)) return null;
  for (const p of DATE_PRESETS) {
    const r = rangeForPreset(p.key, today);
    if (sameDay(startOfDay(r.from), f)) return p.key;
  }
  return null;
}

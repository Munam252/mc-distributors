// M&C Distributors — display formatters.
// CLAUDE.md rule: use `Rs ` prefix and en-PK locale for numbers.

import type { Decimal } from "@prisma/client/runtime/library";

/** Format a money amount as "Rs 12,345.00" (no decimals if whole rupees). */
export function formatRs(value: number | string | Decimal): string {
  const n = typeof value === "number" ? value : Number(value.toString());
  if (!Number.isFinite(n)) return "Rs —";
  const hasFraction = Math.abs(n % 1) > 0.005;
  return `Rs ${n.toLocaleString("en-PK", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

/** Compact number e.g. 12,345 for counts. */
export function formatInt(value: number): string {
  return value.toLocaleString("en-PK");
}

/** Format ISO/Date to "29 May 2026" */
export function formatDate(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" });
}

/** Days between two dates, today-aware. */
export function daysBetween(a: Date, b: Date = new Date()): number {
  const ms = b.getTime() - a.getTime();
  return Math.floor(ms / (1000 * 60 * 60 * 24));
}

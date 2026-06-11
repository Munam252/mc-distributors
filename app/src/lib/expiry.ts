// M&C Distributors — batch expiry classification.
// Pharma rule: anything within 6 months is "near expiry" and should be flagged.

const DAY_MS = 24 * 60 * 60 * 1000;

export type ExpiryStatus = "EXPIRED" | "NEAR" | "OK";

/**
 * Classify a batch's expiry date relative to today.
 *   EXPIRED — already past expiry (or today)
 *   NEAR    — expires within the next 180 days
 *   OK      — more than 180 days remaining
 */
export function classifyExpiry(
  expiryDate: Date | string,
  today: Date = new Date(),
): { status: ExpiryStatus; daysToExpiry: number } {
  const exp = typeof expiryDate === "string" ? new Date(expiryDate) : expiryDate;
  const days = Math.floor((exp.getTime() - today.getTime()) / DAY_MS);
  let status: ExpiryStatus;
  if (days <= 0)       status = "EXPIRED";
  else if (days <= 180) status = "NEAR";
  else                  status = "OK";
  return { status, daysToExpiry: days };
}

/** Tailwind classes for the expiry status badge. */
export function expiryBadgeClass(status: ExpiryStatus): string {
  switch (status) {
    case "EXPIRED": return "bg-red-100 text-red-800";
    case "NEAR":    return "bg-amber-100 text-amber-800";
    case "OK":      return "bg-emerald-100 text-emerald-800";
  }
}

export function expiryLabel(status: ExpiryStatus, days: number): string {
  switch (status) {
    case "EXPIRED": return days === 0 ? "Expires today" : `Expired ${Math.abs(days)}d ago`;
    case "NEAR":    return `${days}d left`;
    case "OK":      return "OK";
  }
}

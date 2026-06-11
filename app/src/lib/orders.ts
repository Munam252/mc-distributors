// Display helpers for orders. Mirrors lib/sales.ts.

import type { OrderStatus } from "@prisma/client";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  BOOKED:     "Booked",
  APPROVED:   "Approved",
  DISPATCHED: "Dispatched",
  DELIVERED:  "Delivered",
  CANCELLED:  "Cancelled",
};

export const ORDER_STATUS_BADGE: Record<OrderStatus, string> = {
  BOOKED:     "bg-amber-100   text-amber-800",
  APPROVED:   "bg-sky-100     text-sky-800",
  DISPATCHED: "bg-brand-100   text-brand-800",
  DELIVERED:  "bg-emerald-100 text-emerald-800",
  CANCELLED:  "bg-stone-200   text-stone-700",
};

/** True if the order can still progress forward (vs. terminal Delivered/Cancelled). */
export function isOpenOrder(status: OrderStatus): boolean {
  return status === "BOOKED" || status === "APPROVED" || status === "DISPATCHED";
}

// Display helpers shared across sales screens.

import type { PaymentMode, InvoiceStatus } from "@prisma/client";

export const PAYMENT_LABEL: Record<PaymentMode, string> = {
  CASH:    "Cash",
  CREDIT:  "Credit",
  ONLINE:  "Online",
  COUNTER: "Counter",
};

export const PAYMENT_BADGE: Record<PaymentMode, string> = {
  CASH:    "bg-emerald-100 text-emerald-800",
  CREDIT:  "bg-amber-100   text-amber-800",
  ONLINE:  "bg-sky-100     text-sky-800",
  COUNTER: "bg-violet-100  text-violet-800",
};

export const STATUS_LABEL: Record<InvoiceStatus, string> = {
  POSTED:    "Posted",
  RETURNED:  "Returned",
  CANCELLED: "Cancelled",
};

export const STATUS_BADGE: Record<InvoiceStatus, string> = {
  POSTED:    "bg-emerald-100 text-emerald-800",
  RETURNED:  "bg-stone-200   text-stone-700",
  CANCELLED: "bg-red-100     text-red-800",
};

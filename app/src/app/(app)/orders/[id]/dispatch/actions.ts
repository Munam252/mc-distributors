"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  InvoiceStatus,
  LedgerRefType,
  OrderStatus,
  PaymentMode,
  Prisma,
} from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { COMPANY } from "@/lib/company";

// Each dispatch line carries the source order_item it came from so we can
// attribute the invoice line back to the right salesman.
const lineSchema = z.object({
  orderId:     z.string().min(1),
  orderItemId: z.string().min(1),
  batchId:     z.string().min(1, "Pick a batch"),
  qty:         z.number().int().positive(),
  rate:        z.number().min(0),
});

const dispatchSchema = z.object({
  // Multi-order: 1+ orders, all for the same party. Required (caller derives
  // from query string ?orders=).
  orderIds:    z.array(z.string().min(1)).min(1, "At least one order is required"),
  paymentMode: z.nativeEnum(PaymentMode),
  discount:    z.coerce.number().min(0).default(0),
  dueDate:     z.string().optional().or(z.literal("")),
  notes:       z.string().max(500).optional(),
  lines:       z.array(lineSchema).min(1, "Pick at least one line"),
});

export type DispatchFormState = {
  error?:       string;
  fieldErrors?: Record<string, string>;
};

function roundPaisa(n: number): number {
  return Math.round(n * 100) / 100;
}

async function nextInvoiceNo(tx: Prisma.TransactionClient, date: Date): Promise<string> {
  const year = date.getFullYear();
  const c = await tx.counter.upsert({
    where:  { key: `invoice-${year}` },
    create: { key: `invoice-${year}`, value: 1 },
    update: { value: { increment: 1 } },
  });
  return `INV-${year}-${String(c.value).padStart(4, "0")}`;
}

/**
 * Dispatch one or more APPROVED orders together as a single invoice.
 *
 * - All orders must be for the SAME party (we enforce in the transaction).
 * - All orders must currently be APPROVED.
 * - Each dispatched line carries an `orderId` + we store `salesmanId` on the
 *   invoice_item so commission can roll up per salesman later.
 * - Invoice's header salesman is set to the salesman whose orders contributed
 *   the most value — a sensible default; per-line attribution is authoritative.
 *
 * On success: invoice is created, all source orders flip to DISPATCHED and
 * get their `invoiceId` set; user is redirected to the invoice view.
 */
export async function dispatchOrderAction(
  _prev: DispatchFormState,
  formData: FormData,
): Promise<DispatchFormState> {
  const me = await requireRole("ADMIN", "WAREHOUSE");

  let lines: unknown;
  try { lines = JSON.parse(String(formData.get("lines") ?? "[]")); }
  catch { return { error: "Invalid lines payload." }; }

  let orderIds: unknown;
  try { orderIds = JSON.parse(String(formData.get("orderIds") ?? "[]")); }
  catch { return { error: "Invalid orderIds payload." }; }

  const parsed = dispatchSchema.safeParse({
    orderIds,
    paymentMode: String(formData.get("paymentMode") ?? ""),
    discount:    String(formData.get("discount") ?? "0"),
    dueDate:     String(formData.get("dueDate") ?? "") || undefined,
    notes:       String(formData.get("notes") ?? "") || undefined,
    lines,
  });
  if (!parsed.success) {
    const fe: Record<string, string> = {};
    for (const i of parsed.error.issues) {
      const k = i.path[0]?.toString();
      if (k && !fe[k]) fe[k] = i.message;
    }
    return { error: "Please fix the highlighted fields.", fieldErrors: fe };
  }
  const d = parsed.data;

  let newInvoiceId: string;
  try {
    newInvoiceId = await prisma.$transaction(async (tx) => {
      // Load all orders + their items
      const orders = await tx.order.findMany({
        where: { id: { in: d.orderIds } },
        include: { party: true, items: true },
      });

      if (orders.length !== d.orderIds.length) throw new Error("One or more orders not found.");
      for (const o of orders) {
        if (o.status !== "APPROVED") throw new Error(`Order ${o.orderNo} must be APPROVED to dispatch (currently ${o.status}).`);
      }

      // All orders must be for the SAME party
      const partyId = orders[0].partyId;
      if (!orders.every((o) => o.partyId === partyId)) {
        throw new Error("All dispatched orders must be for the same party.");
      }
      const party = orders[0].party;
      if (!party.active) throw new Error("Party is inactive.");

      // Build a fast lookup: orderItemId → { order, item }
      const orderItemMap = new Map<string, { order: typeof orders[number]; item: typeof orders[number]["items"][number] }>();
      for (const o of orders) {
        for (const it of o.items) orderItemMap.set(it.id, { order: o, item: it });
      }

      // Validate each dispatch line against its source order_item + batch stock
      type FullLine = {
        order:        typeof orders[number];
        orderItem:    typeof orders[number]["items"][number];
        batchId:      string;
        qty:          number;
        rate:         number;
        costPrice:    number;
      };
      const fullLines: FullLine[] = [];
      for (const ln of d.lines) {
        const ref = orderItemMap.get(ln.orderItemId);
        if (!ref)                              throw new Error("Dispatch line doesn't match any order line.");
        if (ref.order.id !== ln.orderId)       throw new Error("Order/line mismatch.");
        if (ln.qty > ref.item.qty)             throw new Error(`Cannot dispatch ${ln.qty} of an item only ordered for ${ref.item.qty}.`);
        const batch = await tx.batch.findUnique({ where: { id: ln.batchId } });
        if (!batch)                            throw new Error("Batch not found.");
        if (batch.productId !== ref.item.productId) throw new Error("Selected batch does not belong to this product.");
        if (batch.qtyInStock < ln.qty)        throw new Error(`Not enough stock in batch ${batch.batchNo} (have ${batch.qtyInStock}, need ${ln.qty}).`);
        fullLines.push({
          order: ref.order, orderItem: ref.item,
          batchId: ln.batchId, qty: ln.qty, rate: ln.rate,
          costPrice: Number(batch.costPrice),
        });
      }

      // Totals
      const subtotal  = fullLines.reduce((s, l) => s + l.qty * l.rate, 0);
      const afterDisc = Math.max(0, subtotal - d.discount);
      const taxAmount = roundPaisa(afterDisc * (COMPANY.withholdingTaxRatePct / 100));
      const total     = afterDisc + taxAmount;

      const now = new Date();
      const invoiceNo = await nextInvoiceNo(tx, now);
      const dueDate = d.dueDate
        ? new Date(d.dueDate)
        : d.paymentMode === PaymentMode.CREDIT
          ? new Date(now.getTime() + COMPANY.defaultCreditTermsDays * 24 * 60 * 60 * 1000)
          : now;

      // Pick the "primary" salesman for the invoice header: whoever contributed
      // the most value. Per-line attribution is the source of truth.
      const valuePerSalesman = new Map<string, number>();
      for (const l of fullLines) {
        const sid = l.order.salesmanId;
        valuePerSalesman.set(sid, (valuePerSalesman.get(sid) ?? 0) + l.qty * l.rate);
      }
      const primarySalesman = [...valuePerSalesman.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];

      // 1) Invoice header
      const inv = await tx.invoice.create({
        data: {
          invoiceNo,
          partyId:     partyId,
          createdById: me.sub,
          salesmanId:  primarySalesman,
          type:        party.type,
          paymentMode: d.paymentMode,
          subtotal,
          discount:    d.discount,
          taxAmount,
          total,
          date:        now,
          dueDate,
          status:      InvoiceStatus.POSTED,
          notes:       d.notes,
        },
      });

      // 2) Items (with per-line salesman + source order) + batch decrement
      await tx.invoiceItem.createMany({
        data: fullLines.map((l) => ({
          invoiceId:  inv.id,
          productId:  l.orderItem.productId,
          batchId:    l.batchId,
          orderId:    l.order.id,
          salesmanId: l.order.salesmanId,
          qty:        l.qty,
          rate:       l.rate,
          costPrice:  l.costPrice,
          amount:     l.qty * l.rate,
        })),
      });
      for (const l of fullLines) {
        await tx.batch.update({
          where: { id: l.batchId },
          data:  { qtyInStock: { decrement: l.qty } },
        });
      }

      // 3) Credit ledger if CREDIT payment mode
      if (d.paymentMode === PaymentMode.CREDIT) {
        const newBalance = Number(party.balance) + total;
        const orderNos = orders.map((o) => o.orderNo).join(", ");
        await tx.ledgerEntry.create({
          data: {
            partyId: partyId,
            refType: LedgerRefType.INVOICE,
            refId:   inv.id,
            debit:   total,
            credit:  0,
            balance: newBalance,
            date:    now,
            notes:   `Invoice ${invoiceNo} (from order${orders.length > 1 ? "s" : ""} ${orderNos})`,
          },
        });
        await tx.party.update({
          where: { id: partyId },
          data:  { balance: newBalance },
        });
      }

      // 4) Flip all source orders to DISPATCHED + link to this invoice
      await tx.order.updateMany({
        where: { id: { in: d.orderIds } },
        data: {
          status:         OrderStatus.DISPATCHED,
          dispatchedAt:   now,
          dispatchedById: me.sub,
          invoiceId:      inv.id,
        },
      });

      return inv.id;
    });
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : "Failed to dispatch order." };
  }

  // Broad revalidation since many surfaces change at once
  revalidatePath("/orders");
  revalidatePath("/my-orders");
  revalidatePath("/sales");
  revalidatePath("/inventory");
  revalidatePath("/dashboard");
  redirect(`/sales/${newInvoiceId}`);
}

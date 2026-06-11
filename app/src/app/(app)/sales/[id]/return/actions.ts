"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { InvoiceStatus, LedgerRefType, PaymentMode, Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// Each return-line tells us which original invoice_item we're returning
// and how many units (must be <= remaining returnable qty).
const itemSchema = z.object({
  invoiceItemId: z.string().min(1),
  qty:           z.number().int().nonnegative(),
});

const returnSchema = z.object({
  invoiceId: z.string().min(1, "Missing invoice"),
  notes:     z.string().max(500).optional(),
  items:     z.array(itemSchema).min(1, "Pick at least one line to return"),
});

export type ReturnFormState = {
  error?:       string;
  fieldErrors?: Record<string, string>;
};

async function nextReturnNo(tx: Prisma.TransactionClient, date: Date): Promise<string> {
  const year = date.getFullYear();
  const key = `return-${year}`;
  const c = await tx.counter.upsert({
    where:  { key },
    create: { key, value: 1 },
    update: { value: { increment: 1 } },
  });
  return `RET-${year}-${String(c.value).padStart(4, "0")}`;
}

export async function createReturnAction(
  _prev: ReturnFormState,
  formData: FormData,
): Promise<ReturnFormState> {
  const me = await requireRole("ADMIN", "ACCOUNTANT");

  let items: unknown;
  try { items = JSON.parse(String(formData.get("items") ?? "[]")); }
  catch { return { error: "Invalid line items payload." }; }

  const parsed = returnSchema.safeParse({
    invoiceId: String(formData.get("invoiceId") ?? ""),
    notes:     String(formData.get("notes") ?? "") || undefined,
    items,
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

  // Drop empty (qty=0) lines after validation
  const requested = d.items.filter((i) => i.qty > 0);
  if (requested.length === 0) {
    return { error: "Enter at least one quantity to return." };
  }

  let newReturnId: string;
  try {
    newReturnId = await prisma.$transaction(async (tx) => {
      // Load the invoice with items + existing returns to compute remaining returnable qty
      const inv = await tx.invoice.findUnique({
        where: { id: d.invoiceId },
        include: {
          items:   true,
          returns: { include: { items: true } },
          party:   true,
        },
      });
      if (!inv) throw new Error("Invoice not found.");
      if (inv.status === "CANCELLED") throw new Error("Cannot return on a cancelled invoice.");

      // Build map of already-returned qty per invoice_item
      const alreadyReturned = new Map<string, number>();
      for (const r of inv.returns) {
        for (const it of r.items) {
          // we'll match return-items to invoice-items via (batchId, productId, rate)
          // Cleaner: store original invoiceItemId on SalesReturnItem in the future.
          // For now, sum by batchId — sufficient for the qty check.
          alreadyReturned.set(it.batchId, (alreadyReturned.get(it.batchId) ?? 0) + it.qty);
        }
      }

      // Validate each requested return line
      const itemMap = new Map(inv.items.map((it) => [it.id, it]));
      let total = 0;
      const createItems: {
        invoiceItem: typeof inv.items[number];
        qty:         number;
      }[] = [];
      for (const r of requested) {
        const orig = itemMap.get(r.invoiceItemId);
        if (!orig) throw new Error("Invoice line not found in this invoice.");
        const prev = alreadyReturned.get(orig.batchId) ?? 0;
        const max  = orig.qty - prev;
        if (r.qty > max) {
          throw new Error(
            `Cannot return ${r.qty} of "${orig.productId}" — only ${max} returnable on this line.`,
          );
        }
        createItems.push({ invoiceItem: orig, qty: r.qty });
        total += r.qty * Number(orig.rate);
      }

      const date = new Date();
      const returnNo = await nextReturnNo(tx, date);

      // 1) Insert return header
      const ret = await tx.salesReturn.create({
        data: {
          returnNo,
          invoiceId:   inv.id,
          partyId:     inv.partyId,
          createdById: me.sub,
          total,
          date,
          notes:       d.notes,
        },
      });

      // 2) Insert items + restore stock to batches
      for (const c of createItems) {
        await tx.salesReturnItem.create({
          data: {
            returnId:  ret.id,
            productId: c.invoiceItem.productId,
            batchId:   c.invoiceItem.batchId,
            qty:       c.qty,
            rate:      c.invoiceItem.rate,
            costPrice: c.invoiceItem.costPrice,
            amount:    new Prisma.Decimal(c.qty).mul(c.invoiceItem.rate),
          },
        });
        await tx.batch.update({
          where: { id: c.invoiceItem.batchId },
          data:  { qtyInStock: { increment: c.qty } },
        });
      }

      // 3) If original invoice was CREDIT, party owes less now → ledger credit + balance decrement
      if (inv.paymentMode === PaymentMode.CREDIT) {
        const newBalance = Number(inv.party.balance) - total;
        await tx.ledgerEntry.create({
          data: {
            partyId: inv.partyId,
            refType: LedgerRefType.RETURN,
            refId:   ret.id,
            debit:   0,
            credit:  total,
            balance: newBalance,
            date,
            notes:   `Return ${returnNo} against ${inv.invoiceNo}`,
          },
        });
        await tx.party.update({
          where: { id: inv.partyId },
          data:  { balance: newBalance },
        });
      }
      // Note: for non-credit invoices (cash/online/counter), money was already
      // received. A "return refund" would need a separate cash-out flow. For
      // MVP we just restore stock and record the return; the cash refund is
      // assumed to be handled outside the system (or recorded later via
      // a future "refund" flow).

      // 4) Update invoice status if FULLY returned (every line at qty 0 remaining)
      const remainingByBatch = new Map<string, number>();
      for (const it of inv.items) {
        const prev = alreadyReturned.get(it.batchId) ?? 0;
        const justReturned = createItems
          .filter((c) => c.invoiceItem.batchId === it.batchId)
          .reduce((s, c) => s + c.qty, 0);
        remainingByBatch.set(it.batchId, it.qty - prev - justReturned);
      }
      const fullyReturned = Array.from(remainingByBatch.values()).every((v) => v <= 0);
      if (fullyReturned) {
        await tx.invoice.update({
          where: { id: inv.id },
          data:  { status: InvoiceStatus.RETURNED },
        });
      }

      return ret.id;
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Failed to record return.";
    return { error: msg };
  }

  revalidatePath("/sales");
  revalidatePath(`/sales/${d.invoiceId}`);
  revalidatePath("/inventory");
  revalidatePath("/reports/daily-sales");
  revalidatePath("/reports/wholesale-vs-retail");
  redirect(`/sales/${d.invoiceId}?returned=${newReturnId}`);
}

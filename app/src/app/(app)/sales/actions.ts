"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  InvoiceStatus,
  LedgerRefType,
  PaymentMode,
  Prisma,
} from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { COMPANY } from "@/lib/company";

// ─────────────────────────────────────────────
// Input shape
// ─────────────────────────────────────────────
//
// Wire format:
//   - party, payment, discount, notes — top-level form fields
//   - items — JSON-encoded array in a single hidden field (the form will
//     manage line items client-side and serialise on submit). This avoids
//     repeated-field-name parsing and works cleanly with React.

// Note: we don't use z.uuid() because some seeded IDs are non-RFC-compliant
// shapes that Postgres accepts but Zod's strict validator rejects (e.g. version
// nibble must be 1-8). The DB lookups inside the transaction will fail loudly
// if these IDs don't resolve to real rows, which is the actual safety we want.
const idSchema = z.string().min(1, "Required");

const itemSchema = z.object({
  productId: idSchema,
  batchId:   idSchema,
  qty:       z.number().int().positive(),
  rate:      z.number().min(0),
});

const invoiceSchema = z.object({
  partyId:     idSchema,
  paymentMode: z.nativeEnum(PaymentMode),
  discount:    z.coerce.number().min(0).default(0),
  dueDate:     z.string().optional().or(z.literal("")),  // YYYY-MM-DD; empty → auto
  notes:       z.string().max(500).optional(),
  items:       z.array(itemSchema).min(1, "Add at least one item"),
});

export type InvoiceFormState = {
  error?:       string;
  fieldErrors?: Record<string, string>;
};

// ─────────────────────────────────────────────
// Helper: generate INV-YYYY-#### invoice number atomically
// ─────────────────────────────────────────────

/** Round to 2 decimal places (paisa) to avoid floating-point dust in totals. */
function roundPaisa(n: number): number {
  return Math.round(n * 100) / 100;
}

async function nextInvoiceNo(
  tx: Prisma.TransactionClient,
  date: Date,
): Promise<string> {
  const year = date.getFullYear();
  const key  = `invoice-${year}`;
  const c = await tx.counter.upsert({
    where:  { key },
    create: { key, value: 1 },
    update: { value: { increment: 1 } },
  });
  return `INV-${year}-${String(c.value).padStart(4, "0")}`;
}

// ─────────────────────────────────────────────
// createInvoiceAction
// ─────────────────────────────────────────────

export async function createInvoiceAction(
  _prev: InvoiceFormState,
  formData: FormData,
): Promise<InvoiceFormState> {
  const me = await requireRole("ADMIN", "ACCOUNTANT");

  // Parse + validate input
  let items: unknown;
  try {
    items = JSON.parse(String(formData.get("items") ?? "[]"));
  } catch {
    return { error: "Invalid line items payload." };
  }

  const parsed = invoiceSchema.safeParse({
    partyId:     String(formData.get("partyId") ?? ""),
    paymentMode: String(formData.get("paymentMode") ?? ""),
    discount:    String(formData.get("discount") ?? "0"),
    dueDate:     String(formData.get("dueDate") ?? "") || undefined,
    notes:       String(formData.get("notes") ?? "") || undefined,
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

  // Compute totals from the validated items
  const subtotal  = d.items.reduce((s, it) => s + it.qty * it.rate, 0);
  const afterDisc = Math.max(0, subtotal - d.discount);
  // 236H withholding tax (only applied to credit/wholesale-style sales in practice
  // but we keep it simple: applied to all non-counter sales for now).
  const taxAmount = roundPaisa(afterDisc * (COMPANY.withholdingTaxRatePct / 100));
  const total     = afterDisc + taxAmount;

  // ─── Atomic transaction ──────────────────
  // Insert invoice + items, decrement batches, write ledger if credit,
  // update party balance — all-or-nothing.
  let newInvoiceId: string;
  try {
    newInvoiceId = await prisma.$transaction(async (tx) => {
      // 1) Party check (must be active)
      const party = await tx.party.findUnique({ where: { id: d.partyId } });
      if (!party)          throw new Error("Party not found.");
      if (!party.active)   throw new Error("Party is inactive.");

      // 2) For each item: confirm batch belongs to product, has enough stock,
      //    and snapshot its current cost price.
      const lineCostPrices: number[] = [];
      for (const it of d.items) {
        const batch = await tx.batch.findUnique({ where: { id: it.batchId } });
        if (!batch)                          throw new Error(`Batch not found.`);
        if (batch.productId !== it.productId) throw new Error("Batch does not belong to selected product.");
        if (batch.qtyInStock < it.qty)       throw new Error(`Not enough stock in batch ${batch.batchNo} (have ${batch.qtyInStock}, need ${it.qty}).`);
        lineCostPrices.push(Number(batch.costPrice));
      }

      // 3) Generate invoice number
      const date = new Date();
      const invoiceNo = await nextInvoiceNo(tx, date);

      // Due date: use what the user picked, or auto-fall back to +N days for credit / same day otherwise.
      const dueDate = d.dueDate
        ? new Date(d.dueDate)
        : d.paymentMode === PaymentMode.CREDIT
          ? new Date(date.getTime() + COMPANY.defaultCreditTermsDays * 24 * 60 * 60 * 1000)
          : date;

      // 4) Create invoice header
      const inv = await tx.invoice.create({
        data: {
          invoiceNo,
          partyId:     party.id,
          createdById: me.sub,
          type:        party.type,
          paymentMode: d.paymentMode,
          subtotal,
          discount:    d.discount,
          taxAmount,
          total,
          date,
          dueDate,
          status:      InvoiceStatus.POSTED,
          notes:       d.notes,
        },
      });

      // 5) Create items + decrement batch stock
      await tx.invoiceItem.createMany({
        data: d.items.map((it, i) => ({
          invoiceId: inv.id,
          productId: it.productId,
          batchId:   it.batchId,
          qty:       it.qty,
          rate:      it.rate,
          costPrice: lineCostPrices[i],
          amount:    it.qty * it.rate,
        })),
      });
      for (const it of d.items) {
        await tx.batch.update({
          where: { id: it.batchId },
          data:  { qtyInStock: { decrement: it.qty } },
        });
      }

      // 6) If credit sale, write ledger debit + update party balance.
      //    Non-credit sales (cash/online/counter) settle immediately so no ledger entry.
      if (d.paymentMode === PaymentMode.CREDIT) {
        const newBalance = Number(party.balance) + total;
        await tx.ledgerEntry.create({
          data: {
            partyId: party.id,
            refType: LedgerRefType.INVOICE,
            refId:   inv.id,
            debit:   total,
            credit:  0,
            balance: newBalance,
            date,
            notes:   `Invoice ${invoiceNo}`,
          },
        });
        await tx.party.update({
          where: { id: party.id },
          data:  { balance: newBalance },
        });
      }

      return inv.id;
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Failed to create invoice.";
    return { error: msg };
  }

  // Revalidate everything affected
  revalidatePath("/sales");
  revalidatePath("/inventory");
  revalidatePath(`/parties/${d.partyId}`);
  redirect(`/sales/${newInvoiceId}`);
}

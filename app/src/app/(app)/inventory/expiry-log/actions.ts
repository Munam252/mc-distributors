"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ExpiryEventType, Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const eventSchema = z.object({
  batchId: z.string().min(1, "Pick a batch"),
  qty:     z.coerce.number().int().positive("Quantity must be greater than 0"),
  type:    z.nativeEnum(ExpiryEventType),
  date:    z.string().refine((s) => !Number.isNaN(Date.parse(s)), "Invalid date"),
  notes:   z.string().trim().max(500).optional(),
});

export type ExpiryFormState = {
  error?:       string;
  fieldErrors?: Record<string, string>;
};

export async function recordExpiryEventAction(
  _prev: ExpiryFormState,
  formData: FormData,
): Promise<ExpiryFormState> {
  const me = await requireRole("ADMIN", "WAREHOUSE");

  const parsed = eventSchema.safeParse({
    batchId: String(formData.get("batchId") ?? ""),
    qty:     String(formData.get("qty") ?? "0"),
    type:    String(formData.get("type") ?? ""),
    date:    String(formData.get("date") ?? new Date().toISOString().slice(0, 10)),
    notes:   String(formData.get("notes") ?? "") || undefined,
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

  try {
    await prisma.$transaction(async (tx) => {
      const batch = await tx.batch.findUnique({ where: { id: d.batchId } });
      if (!batch) throw new Error("Batch not found.");
      if (batch.qtyInStock < d.qty) {
        throw new Error(`Only ${batch.qtyInStock} units in stock for this batch.`);
      }

      const value = new Prisma.Decimal(d.qty).mul(batch.costPrice);

      // 1) Log the event (audit trail)
      await tx.expiryLog.create({
        data: {
          batchId:      d.batchId,
          recordedById: me.sub,
          type:         d.type,
          qty:          d.qty,
          value,
          date:         new Date(d.date),
          notes:        d.notes,
        },
      });

      // 2) Decrement batch stock
      await tx.batch.update({
        where: { id: d.batchId },
        data:  { qtyInStock: { decrement: d.qty } },
      });
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Failed to record event.";
    return { error: msg };
  }

  revalidatePath("/inventory");
  revalidatePath("/inventory/expiry-log");
  revalidatePath("/reports/expiry-damage");
  redirect("/inventory/expiry-log");
}

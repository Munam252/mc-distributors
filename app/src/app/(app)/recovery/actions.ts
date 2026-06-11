"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { LedgerRefType, RecoveryMode } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// ─────────────────────────────────────────────
// Validation
// ─────────────────────────────────────────────
//
// IDs use min-length string (not z.string().uuid()) because Postgres accepts
// some UUID shapes that Zod's strict validator rejects. DB lookups verify
// the row actually exists.

const paymentSchema = z.object({
  partyId:  z.string().min(1, "Pick a party"),
  amount:   z.coerce.number().positive("Amount must be greater than 0").max(99_999_999),
  mode:     z.nativeEnum(RecoveryMode),
  chequeNo: z.string().trim().max(50).optional(),
  date:     z.string().refine((s) => !Number.isNaN(Date.parse(s)), "Invalid date"),
  notes:    z.string().trim().max(500).optional(),
}).refine((d) => d.mode !== "CHEQUE" || !!d.chequeNo, {
  message: "Cheque number is required for cheque payments",
  path: ["chequeNo"],
});

export type RecoveryFormState = {
  error?:       string;
  fieldErrors?: Record<string, string>;
};

// ─────────────────────────────────────────────
// Record payment
// ─────────────────────────────────────────────

export async function recordPaymentAction(
  _prev: RecoveryFormState,
  formData: FormData,
): Promise<RecoveryFormState> {
  const me = await requireRole("ADMIN", "ACCOUNTANT");

  const parsed = paymentSchema.safeParse({
    partyId:  String(formData.get("partyId") ?? ""),
    amount:   String(formData.get("amount") ?? "0"),
    mode:     String(formData.get("mode") ?? ""),
    chequeNo: (String(formData.get("chequeNo") ?? "") || undefined),
    date:     String(formData.get("date") ?? new Date().toISOString().slice(0, 10)),
    notes:    (String(formData.get("notes") ?? "") || undefined),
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

  // ─── Atomic transaction ──────────────────
  let newPaymentId: string;
  try {
    newPaymentId = await prisma.$transaction(async (tx) => {
      const party = await tx.party.findUnique({ where: { id: d.partyId } });
      if (!party)        throw new Error("Party not found.");
      if (!party.active) throw new Error("Party is inactive.");

      const newBalance = Number(party.balance) - d.amount;

      // 1) Payment record (source of truth)
      const payment = await tx.payment.create({
        data: {
          partyId:      party.id,
          recordedById: me.sub,
          amount:       d.amount,
          mode:         d.mode,
          chequeNo:     d.chequeNo,
          date:         new Date(d.date),
          notes:        d.notes,
        },
      });

      // 2) Ledger credit (so the party's running balance line shows it)
      await tx.ledgerEntry.create({
        data: {
          partyId: party.id,
          refType: LedgerRefType.PAYMENT,
          refId:   payment.id,
          debit:   0,
          credit:  d.amount,
          balance: newBalance,
          date:    payment.date,
          notes:   `Payment via ${d.mode}${d.chequeNo ? ` (cheque ${d.chequeNo})` : ""}`,
        },
      });

      // 3) Update party balance
      await tx.party.update({
        where: { id: party.id },
        data:  { balance: newBalance },
      });

      return payment.id;
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Failed to record payment.";
    return { error: msg };
  }

  revalidatePath("/recovery");
  revalidatePath(`/parties/${d.partyId}`);
  redirect(`/recovery?recorded=${newPaymentId}`);
}

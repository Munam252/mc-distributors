"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// ─────────────────────────────────────────────
// Validation
// ─────────────────────────────────────────────
//
// NOTE on the `qtyInStock` field:
//   While Sales/Returns don't exist yet, this is editable directly so admin/warehouse
//   can correct opening-stock mistakes. Once the Sales module lands, qty becomes
//   read-only here and the proper way to change it will be a "Stock Adjustment"
//   form that requires a reason and writes an audit-log entry.

const batchSchema = z.object({
  batchNo:    z.string().trim().min(1, "Batch number is required").max(60),
  expiryDate: z.string().refine((s) => !Number.isNaN(Date.parse(s)), "Invalid date"),
  qtyInStock: z.coerce.number().int().min(0, "Quantity cannot be negative").max(9_999_999),
  costPrice:  z.coerce.number().min(0, "Cost cannot be negative").max(9_999_999),
});

// Note on IDs: we accept any non-empty string here rather than Zod's strict
// .uuid(). The Prisma lookups (productId / batchId) validate existence — the
// only meaningful check — and this avoids false rejections on non-RFC-strict
// UUID shapes used in some seed data.

export type BatchFormState = { error?: string; fieldErrors?: Record<string, string> };

function asFieldErrors(issues: z.ZodIssue[]): Record<string, string> {
  const fe: Record<string, string> = {};
  for (const i of issues) {
    const k = i.path[0]?.toString();
    if (k && !fe[k]) fe[k] = i.message;
  }
  return fe;
}

function readForm(fd: FormData) {
  return {
    batchNo:    String(fd.get("batchNo") ?? ""),
    expiryDate: String(fd.get("expiryDate") ?? ""),
    qtyInStock: String(fd.get("qtyInStock") ?? "0"),
    costPrice:  String(fd.get("costPrice") ?? "0"),
  };
}

// ─────────────────────────────────────────────
// Create
// ─────────────────────────────────────────────

export async function createBatchAction(
  _prev: BatchFormState,
  formData: FormData,
): Promise<BatchFormState> {
  await requireRole("ADMIN", "WAREHOUSE");

  const productId = String(formData.get("productId") ?? "");
  if (!productId) return { error: "Missing product id." };

  const parsed = batchSchema.safeParse(readForm(formData));
  if (!parsed.success) {
    return { error: "Please fix the highlighted fields.", fieldErrors: asFieldErrors(parsed.error.issues) };
  }

  const d = parsed.data;
  const expiry = new Date(d.expiryDate);
  if (expiry.getTime() <= Date.now()) {
    return { error: "Expiry date must be in the future.", fieldErrors: { expiryDate: "Must be a future date" } };
  }

  try {
    await prisma.batch.create({
      data: {
        productId,
        batchNo:    d.batchNo,
        expiryDate: expiry,
        qtyInStock: d.qtyInStock,
        costPrice:  d.costPrice,
      },
    });
  } catch (e: unknown) {
    if ((e as { code?: string }).code === "P2002") {
      return { error: "A batch with this number already exists for this product.",
               fieldErrors: { batchNo: "Already exists" } };
    }
    throw e;
  }

  revalidatePath(`/products/${productId}`);
  revalidatePath("/inventory");
  redirect(`/products/${productId}`);
}

// ─────────────────────────────────────────────
// Update
// ─────────────────────────────────────────────

export async function updateBatchAction(
  _prev: BatchFormState,
  formData: FormData,
): Promise<BatchFormState> {
  await requireRole("ADMIN", "WAREHOUSE");

  const batchId = String(formData.get("batchId") ?? "");
  if (!batchId) return { error: "Missing batch id." };

  const parsed = batchSchema.safeParse(readForm(formData));
  if (!parsed.success) {
    return { error: "Please fix the highlighted fields.", fieldErrors: asFieldErrors(parsed.error.issues) };
  }

  const d = parsed.data;
  const expiry = new Date(d.expiryDate);
  // Note: we do NOT block past expiry on update — sometimes you're editing a
  // historic batch and the expiry has legitimately passed.

  const existing = await prisma.batch.findUnique({ where: { id: batchId } });
  if (!existing) return { error: "Batch not found." };

  try {
    await prisma.batch.update({
      where: { id: batchId },
      data: {
        batchNo:    d.batchNo,
        expiryDate: expiry,
        qtyInStock: d.qtyInStock,
        costPrice:  d.costPrice,
      },
    });
  } catch (e: unknown) {
    if ((e as { code?: string }).code === "P2002") {
      return { error: "A batch with this number already exists for this product.",
               fieldErrors: { batchNo: "Already exists" } };
    }
    throw e;
  }

  revalidatePath(`/products/${existing.productId}`);
  revalidatePath("/inventory");
  redirect(`/products/${existing.productId}`);
}

// ─────────────────────────────────────────────
// Delete
// ─────────────────────────────────────────────

export async function deleteBatchAction(formData: FormData): Promise<void> {
  await requireRole("ADMIN", "WAREHOUSE");

  const batchId = String(formData.get("batchId") ?? "");
  if (!batchId) return;

  const existing = await prisma.batch.findUnique({ where: { id: batchId } });
  if (!existing) return;

  // SAFETY: once Sales/Returns exist, this needs to check there are no
  // invoice_items referencing this batch. For now nothing references it.
  await prisma.batch.delete({ where: { id: batchId } });

  revalidatePath(`/products/${existing.productId}`);
  revalidatePath("/inventory");
  redirect(`/products/${existing.productId}`);
}

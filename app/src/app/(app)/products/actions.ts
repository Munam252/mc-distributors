"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// ─────────────────────────────────────────────
// Validation
// ─────────────────────────────────────────────

const productSchema = z.object({
  name:           z.string().trim().min(1, "Name is required").max(160),
  unit:           z.string().trim().min(1, "Unit is required").max(40),
  code:           z.string().trim().max(40).optional().or(z.literal("")),
  pack:           z.string().trim().max(40).optional().or(z.literal("")),
  tradePrice:     z.coerce.number().min(0).max(9_999_999).optional(),
  manufacturerId: z.string().trim().min(1).optional().or(z.literal("")),
  groupName:      z.string().trim().max(80).optional().or(z.literal("")),
  groupCode:      z.string().trim().max(40).optional().or(z.literal("")),
  retailPrice:    z.coerce.number().min(0, "Price cannot be negative").max(9_999_999),
  wholesalePrice: z.coerce.number().min(0, "Price cannot be negative").max(9_999_999),
  reorderLevel:   z.coerce.number().int().min(0).max(9_999_999),
});

function readForm(fd: FormData) {
  return {
    name:           String(fd.get("name") ?? ""),
    unit:           String(fd.get("unit") ?? ""),
    code:           String(fd.get("code") ?? ""),
    pack:           String(fd.get("pack") ?? ""),
    tradePrice:     String(fd.get("tradePrice") ?? "0"),
    manufacturerId: String(fd.get("manufacturerId") ?? ""),
    groupName:      String(fd.get("groupName") ?? ""),
    groupCode:      String(fd.get("groupCode") ?? ""),
    retailPrice:    String(fd.get("retailPrice") ?? "0"),
    wholesalePrice: String(fd.get("wholesalePrice") ?? "0"),
    reorderLevel:   String(fd.get("reorderLevel") ?? "0"),
  };
}

function toCreateData(d: z.infer<typeof productSchema>) {
  return {
    name:           d.name,
    unit:           d.unit,
    code:           d.code || null,
    pack:           d.pack || null,
    tradePrice:     d.tradePrice && d.tradePrice > 0 ? d.tradePrice : null,
    manufacturerId: d.manufacturerId || null,
    groupName:      d.groupName || null,
    groupCode:      d.groupCode || null,
    retailPrice:    d.retailPrice,
    wholesalePrice: d.wholesalePrice,
    reorderLevel:   d.reorderLevel,
  };
}

export type ProductFormState = { error?: string; fieldErrors?: Record<string, string> };

function asFieldErrors(issues: z.ZodIssue[]): Record<string, string> {
  const fe: Record<string, string> = {};
  for (const i of issues) {
    const key = i.path[0]?.toString();
    if (key && !fe[key]) fe[key] = i.message;
  }
  return fe;
}

// ─────────────────────────────────────────────
// Create
// ─────────────────────────────────────────────

export async function createProductAction(
  _prev: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  await requireRole("ADMIN", "WAREHOUSE");

  const parsed = productSchema.safeParse(readForm(formData));
  if (!parsed.success) {
    return { error: "Please fix the highlighted fields.", fieldErrors: asFieldErrors(parsed.error.issues) };
  }

  const created = await prisma.product.create({ data: toCreateData(parsed.data) });
  revalidatePath("/products");
  revalidatePath("/inventory");
  redirect(`/products/${created.id}`);
}

// ─────────────────────────────────────────────
// Update
// ─────────────────────────────────────────────

export async function updateProductAction(
  _prev: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  await requireRole("ADMIN", "WAREHOUSE");

  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Missing product id." };

  const parsed = productSchema.safeParse(readForm(formData));
  if (!parsed.success) {
    return { error: "Please fix the highlighted fields.", fieldErrors: asFieldErrors(parsed.error.issues) };
  }

  await prisma.product.update({ where: { id }, data: toCreateData(parsed.data) });
  revalidatePath("/products");
  revalidatePath(`/products/${id}`);
  revalidatePath("/inventory");
  redirect(`/products/${id}`);
}

// ─────────────────────────────────────────────
// Deactivate / Reactivate (soft delete)
// ─────────────────────────────────────────────

export async function deactivateProductAction(formData: FormData): Promise<void> {
  await requireRole("ADMIN", "WAREHOUSE");
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await prisma.product.update({ where: { id }, data: { active: false } });
  revalidatePath("/products");
  revalidatePath(`/products/${id}`);
  revalidatePath("/inventory");
}

export async function reactivateProductAction(formData: FormData): Promise<void> {
  await requireRole("ADMIN", "WAREHOUSE");
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await prisma.product.update({ where: { id }, data: { active: true } });
  revalidatePath("/products");
  revalidatePath(`/products/${id}`);
  revalidatePath("/inventory");
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PartyType } from "@prisma/client";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// ─────────────────────────────────────────────
// Validation
// ─────────────────────────────────────────────

const partySchema = z.object({
  name:           z.string().trim().min(1, "Name is required").max(120),
  phone:          z.string().trim().max(20).optional().or(z.literal("")),
  address:        z.string().trim().max(300).optional().or(z.literal("")),
  type:           z.nativeEnum(PartyType),
  route:          z.string().trim().max(80).optional().or(z.literal("")),
  // Regulatory fields (printed on invoices)
  region:         z.string().trim().max(80).optional().or(z.literal("")),
  licenseNo:      z.string().trim().max(40).optional().or(z.literal("")),
  licenseExpiry:  z.string().optional().or(z.literal("")),
  ntn:            z.string().trim().max(40).optional().or(z.literal("")),
  nic:            z.string().trim().max(40).optional().or(z.literal("")),
  gst:            z.string().trim().max(40).optional().or(z.literal("")),
  filer:          z.coerce.boolean(),
  // Financials
  creditLimit:    z.coerce.number().min(0, "Credit limit cannot be negative").max(99_999_999),
  openingBalance: z.coerce.number().max(99_999_999),
});

function readForm(fd: FormData) {
  return {
    name:           String(fd.get("name") ?? ""),
    phone:          String(fd.get("phone") ?? ""),
    address:        String(fd.get("address") ?? ""),
    type:           String(fd.get("type") ?? ""),
    route:          String(fd.get("route") ?? ""),
    region:         String(fd.get("region") ?? ""),
    licenseNo:      String(fd.get("licenseNo") ?? ""),
    licenseExpiry:  String(fd.get("licenseExpiry") ?? ""),
    ntn:            String(fd.get("ntn") ?? ""),
    nic:            String(fd.get("nic") ?? ""),
    gst:            String(fd.get("gst") ?? ""),
    filer:          fd.get("filer") === "on" || fd.get("filer") === "true" || fd.get("filer") === "1",
    creditLimit:    String(fd.get("creditLimit") ?? "0"),
    openingBalance: String(fd.get("openingBalance") ?? "0"),
  };
}

function toPartyData(d: z.infer<typeof partySchema>) {
  return {
    name:           d.name,
    phone:          d.phone || null,
    address:        d.address || null,
    type:           d.type,
    route:          d.route || null,
    region:         d.region || null,
    licenseNo:      d.licenseNo || null,
    licenseExpiry:  d.licenseExpiry ? new Date(d.licenseExpiry) : null,
    ntn:            d.ntn || null,
    nic:            d.nic || null,
    gst:            d.gst || null,
    filer:          d.filer,
    creditLimit:    d.creditLimit,
  };
}

export type PartyFormState = { error?: string; fieldErrors?: Record<string, string> };

// ─────────────────────────────────────────────
// Create
// ─────────────────────────────────────────────

export async function createPartyAction(
  _prev: PartyFormState,
  formData: FormData,
): Promise<PartyFormState> {
  await requireRole("ADMIN", "ACCOUNTANT");

  const parsed = partySchema.safeParse(readForm(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) {
      const key = i.path[0]?.toString();
      if (key && !fieldErrors[key]) fieldErrors[key] = i.message;
    }
    return { error: "Please fix the highlighted fields.", fieldErrors };
  }
  const d = parsed.data;

  // New party's balance starts at the opening balance.
  // (Once Sales + Recovery exist, balance is recomputed from ledger entries.)
  const created = await prisma.party.create({
    data: {
      ...toPartyData(d),
      openingBalance: d.openingBalance,
      balance:        d.openingBalance,
    },
  });

  revalidatePath("/parties");
  redirect(`/parties/${created.id}`);
}

// ─────────────────────────────────────────────
// Update
// ─────────────────────────────────────────────

export async function updatePartyAction(
  _prev: PartyFormState,
  formData: FormData,
): Promise<PartyFormState> {
  await requireRole("ADMIN", "ACCOUNTANT");

  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Missing party id." };

  const parsed = partySchema.safeParse(readForm(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) {
      const key = i.path[0]?.toString();
      if (key && !fieldErrors[key]) fieldErrors[key] = i.message;
    }
    return { error: "Please fix the highlighted fields.", fieldErrors };
  }
  const d = parsed.data;

  // We update name/phone/etc, but the live `balance` is sales/recovery driven —
  // changing openingBalance after creation is rare and best logged. For now we
  // simply update opening balance and leave the live balance untouched.
  await prisma.party.update({
    where: { id },
    data: {
      ...toPartyData(d),
      openingBalance: d.openingBalance,
    },
  });

  revalidatePath("/parties");
  revalidatePath(`/parties/${id}`);
  redirect(`/parties/${id}`);
}

// ─────────────────────────────────────────────
// Deactivate / Reactivate (soft delete)
// ─────────────────────────────────────────────

export async function deactivatePartyAction(id: string): Promise<void> {
  await requireRole("ADMIN", "ACCOUNTANT");
  await prisma.party.update({ where: { id }, data: { active: false } });
  revalidatePath("/parties");
  revalidatePath(`/parties/${id}`);
}

export async function reactivatePartyAction(id: string): Promise<void> {
  await requireRole("ADMIN", "ACCOUNTANT");
  await prisma.party.update({ where: { id }, data: { active: true } });
  revalidatePath("/parties");
  revalidatePath(`/parties/${id}`);
}

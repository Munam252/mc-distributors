"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  name:             z.string().trim().min(1, "Name is required").max(160),
  code:             z.string().trim().max(40).optional().or(z.literal("")),
  phone:            z.string().trim().max(40).optional().or(z.literal("")),
  email:            z.string().trim().toLowerCase().max(160).optional().or(z.literal("")),
  address:          z.string().trim().max(300).optional().or(z.literal("")),
  ntn:              z.string().trim().max(40).optional().or(z.literal("")),
  stn:              z.string().trim().max(40).optional().or(z.literal("")),
  licenseNo:        z.string().trim().max(40).optional().or(z.literal("")),
  licenseExpiry:    z.string().optional().or(z.literal("")),
  paymentTermsDays: z.coerce.number().int().min(0).max(365).default(30),
  notes:            z.string().trim().max(500).optional().or(z.literal("")),
}).refine(
  (d) => !d.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email),
  { message: "Enter a valid email", path: ["email"] },
);

export type ManufacturerFormState = {
  error?:       string;
  fieldErrors?: Record<string, string>;
};

function readForm(fd: FormData) {
  return {
    name:             String(fd.get("name") ?? ""),
    code:             String(fd.get("code") ?? ""),
    phone:            String(fd.get("phone") ?? ""),
    email:            String(fd.get("email") ?? ""),
    address:          String(fd.get("address") ?? ""),
    ntn:              String(fd.get("ntn") ?? ""),
    stn:              String(fd.get("stn") ?? ""),
    licenseNo:        String(fd.get("licenseNo") ?? ""),
    licenseExpiry:    String(fd.get("licenseExpiry") ?? ""),
    paymentTermsDays: String(fd.get("paymentTermsDays") ?? "30"),
    notes:            String(fd.get("notes") ?? ""),
  };
}

function toData(d: z.infer<typeof schema>) {
  return {
    name:             d.name,
    code:             d.code || null,
    phone:            d.phone || null,
    email:            d.email || null,
    address:          d.address || null,
    ntn:              d.ntn || null,
    stn:              d.stn || null,
    licenseNo:        d.licenseNo || null,
    licenseExpiry:    d.licenseExpiry ? new Date(d.licenseExpiry) : null,
    paymentTermsDays: d.paymentTermsDays,
    notes:            d.notes || null,
  };
}

function asFieldErrors(issues: z.ZodIssue[]): Record<string, string> {
  const fe: Record<string, string> = {};
  for (const i of issues) {
    const k = i.path[0]?.toString();
    if (k && !fe[k]) fe[k] = i.message;
  }
  return fe;
}

export async function createManufacturerAction(
  _prev: ManufacturerFormState,
  formData: FormData,
): Promise<ManufacturerFormState> {
  await requireRole("ADMIN", "WAREHOUSE");
  const parsed = schema.safeParse(readForm(formData));
  if (!parsed.success) {
    return { error: "Please fix the highlighted fields.", fieldErrors: asFieldErrors(parsed.error.issues) };
  }
  const created = await prisma.manufacturer.create({ data: toData(parsed.data) });
  revalidatePath("/manufacturers");
  redirect(`/manufacturers/${created.id}`);
}

export async function updateManufacturerAction(
  _prev: ManufacturerFormState,
  formData: FormData,
): Promise<ManufacturerFormState> {
  await requireRole("ADMIN", "WAREHOUSE");
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Missing manufacturer id." };

  const parsed = schema.safeParse(readForm(formData));
  if (!parsed.success) {
    return { error: "Please fix the highlighted fields.", fieldErrors: asFieldErrors(parsed.error.issues) };
  }
  await prisma.manufacturer.update({ where: { id }, data: toData(parsed.data) });
  revalidatePath("/manufacturers");
  revalidatePath(`/manufacturers/${id}`);
  redirect(`/manufacturers/${id}`);
}

export async function deactivateManufacturerAction(formData: FormData): Promise<void> {
  await requireRole("ADMIN", "WAREHOUSE");
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await prisma.manufacturer.update({ where: { id }, data: { active: false } });
  revalidatePath("/manufacturers");
  revalidatePath(`/manufacturers/${id}`);
}

export async function reactivateManufacturerAction(formData: FormData): Promise<void> {
  await requireRole("ADMIN", "WAREHOUSE");
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await prisma.manufacturer.update({ where: { id }, data: { active: true } });
  revalidatePath("/manufacturers");
  revalidatePath(`/manufacturers/${id}`);
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Prisma, UserRole } from "@prisma/client";
import { getCurrentUser, hashPassword, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// ─────────────────────────────────────────────
// Validation
// ─────────────────────────────────────────────

const ROLES = ["ADMIN", "SALESMAN", "ACCOUNTANT", "WAREHOUSE"] as const;

const baseFields = {
  name:          z.string().trim().min(1, "Name is required").max(120),
  email:         z.string().trim().toLowerCase().email("Enter a valid email").max(160),
  roles:         z.array(z.enum(ROLES)).min(1, "Pick at least one role"),
  route:         z.string().trim().max(80).optional().or(z.literal("")),
  monthlyTarget: z.coerce.number().min(0).max(99_999_999).optional(),
};

const createSchema = z.object({
  ...baseFields,
  password: z.string().min(6, "Password must be at least 6 characters").max(120),
});

const updateSchema = z.object({
  ...baseFields,
});

const passwordSchema = z.object({
  password: z.string().min(6, "Password must be at least 6 characters").max(120),
});

export type UserFormState = {
  error?:       string;
  fieldErrors?: Record<string, string>;
  ok?:          string;
};

function asFieldErrors(issues: z.ZodIssue[]): Record<string, string> {
  const fe: Record<string, string> = {};
  for (const i of issues) {
    const k = i.path[0]?.toString();
    if (k && !fe[k]) fe[k] = i.message;
  }
  return fe;
}

function readRoles(fd: FormData): UserRole[] {
  // checkboxes share the same name "roles"; FormData.getAll returns all selected
  return fd.getAll("roles").map(String).filter((r): r is UserRole =>
    (ROLES as readonly string[]).includes(r),
  );
}

// ─────────────────────────────────────────────
// Create
// ─────────────────────────────────────────────

export async function createUserAction(
  _prev: UserFormState,
  formData: FormData,
): Promise<UserFormState> {
  await requireRole("ADMIN");

  const parsed = createSchema.safeParse({
    name:          String(formData.get("name") ?? ""),
    email:         String(formData.get("email") ?? ""),
    password:      String(formData.get("password") ?? ""),
    roles:         readRoles(formData),
    route:         String(formData.get("route") ?? "") || undefined,
    monthlyTarget: String(formData.get("monthlyTarget") ?? "") || undefined,
  });
  if (!parsed.success) {
    return { error: "Please fix the highlighted fields.", fieldErrors: asFieldErrors(parsed.error.issues) };
  }
  const d = parsed.data;

  try {
    await prisma.user.create({
      data: {
        name:          d.name,
        email:         d.email,
        passwordHash:  hashPassword(d.password),
        roles:         d.roles,
        route:         d.route || null,
        monthlyTarget: d.monthlyTarget != null && d.monthlyTarget > 0 ? d.monthlyTarget : null,
      },
    });
  } catch (e: unknown) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { error: "A user with this email already exists.", fieldErrors: { email: "Already in use" } };
    }
    throw e;
  }

  revalidatePath("/settings/users");
  redirect("/settings/users");
}

// ─────────────────────────────────────────────
// Update
// ─────────────────────────────────────────────

export async function updateUserAction(
  _prev: UserFormState,
  formData: FormData,
): Promise<UserFormState> {
  const me = await requireRole("ADMIN");
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Missing user id." };

  const parsed = updateSchema.safeParse({
    name:          String(formData.get("name") ?? ""),
    email:         String(formData.get("email") ?? ""),
    roles:         readRoles(formData),
    route:         String(formData.get("route") ?? "") || undefined,
    monthlyTarget: String(formData.get("monthlyTarget") ?? "") || undefined,
  });
  if (!parsed.success) {
    return { error: "Please fix the highlighted fields.", fieldErrors: asFieldErrors(parsed.error.issues) };
  }
  const d = parsed.data;

  // Self-protection: you can't strip your own ADMIN role.
  if (id === me.sub && !d.roles.includes("ADMIN")) {
    return {
      error: "You cannot remove your own Admin role — you would lose access to Settings.",
      fieldErrors: { roles: "Keep ADMIN on your own account" },
    };
  }

  try {
    await prisma.user.update({
      where: { id },
      data: {
        name:          d.name,
        email:         d.email,
        roles:         d.roles,
        route:         d.route || null,
        monthlyTarget: d.monthlyTarget != null && d.monthlyTarget > 0 ? d.monthlyTarget : null,
      },
    });
  } catch (e: unknown) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { error: "Another user already has this email.", fieldErrors: { email: "Already in use" } };
    }
    throw e;
  }

  revalidatePath("/settings/users");
  revalidatePath(`/settings/users/${id}/edit`);
  redirect("/settings/users");
}

// ─────────────────────────────────────────────
// Change password
// ─────────────────────────────────────────────

export async function changePasswordAction(
  _prev: UserFormState,
  formData: FormData,
): Promise<UserFormState> {
  await requireRole("ADMIN");
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Missing user id." };

  const parsed = passwordSchema.safeParse({ password: String(formData.get("password") ?? "") });
  if (!parsed.success) {
    return { error: "Please fix the highlighted fields.", fieldErrors: asFieldErrors(parsed.error.issues) };
  }

  await prisma.user.update({
    where: { id },
    data:  { passwordHash: hashPassword(parsed.data.password) },
  });

  revalidatePath(`/settings/users/${id}/edit`);
  return { ok: "Password updated." };
}

// ─────────────────────────────────────────────
// Activate / Deactivate
// ─────────────────────────────────────────────

export async function setUserActiveAction(formData: FormData): Promise<void> {
  const me = await requireRole("ADMIN");
  const id     = String(formData.get("id") ?? "");
  const active = formData.get("active") === "1";
  if (!id) return;

  // Self-protection
  if (id === me.sub && !active) {
    // Trying to deactivate self — silently no-op. Edit page enforces this in UI too.
    return;
  }

  await prisma.user.update({ where: { id }, data: { active } });
  revalidatePath("/settings/users");
  revalidatePath(`/settings/users/${id}/edit`);
}

/** Helper used by the edit page to know who's logged in (cleaner than re-reading cookies). */
export async function getCurrentUserId(): Promise<string | null> {
  const me = await getCurrentUser();
  return me?.sub ?? null;
}

"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { UserRole } from "@prisma/client";
import {
  landingPathForRole,
  requireUser,
  startSessionAs,
} from "@/lib/auth";

/**
 * Mid-session role switch from the topbar dropdown.
 * Re-signs the JWT with the new activeRole and lands the user
 * on the role-appropriate home page.
 */
export async function switchRoleAction(formData: FormData): Promise<void> {
  const me = await requireUser(); // ensures real session
  const next = String(formData.get("role") ?? "") as UserRole;

  if (!me.roles.includes(next)) redirect("/forbidden");
  if (next === me.activeRole) {
    // No-op, but refresh anyway so any cached server components see the same data.
    revalidatePath("/", "layout");
    return;
  }

  await startSessionAs(me.sub, next);
  redirect(landingPathForRole(next));
}

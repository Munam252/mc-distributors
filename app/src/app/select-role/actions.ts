"use server";

import { redirect } from "next/navigation";
import type { UserRole } from "@prisma/client";
import {
  clearPendingCookie,
  getPending,
  landingPathForRole,
  startSessionAs,
} from "@/lib/auth";

/**
 * User clicked a role card on /select-role.
 * Verifies the pending cookie, ensures they actually hold that role,
 * issues the real session cookie, and lands them.
 */
export async function chooseRoleAction(formData: FormData): Promise<void> {
  const pending = await getPending();
  if (!pending) redirect("/login");

  const role = String(formData.get("role") ?? "") as UserRole;
  if (!pending.roles.includes(role)) redirect("/forbidden");

  await startSessionAs(pending.sub, role);
  await clearPendingCookie();
  redirect(landingPathForRole(role));
}

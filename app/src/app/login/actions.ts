"use server";

import { redirect } from "next/navigation";
import {
  clearPendingCookie,
  clearSessionCookie,
  landingPathForRole,
  login,
  setPendingCookie,
  startSessionAs,
} from "@/lib/auth";

export type LoginActionState = { error?: string };

/**
 * Login action.
 * - Single-role user → sign session with that role → land
 * - Multi-role user  → store a short-lived "pending" cookie → /select-role
 */
export async function loginAction(
  _prev: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const email    = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const result = await login({ email, password });
  if (!result.ok) return { error: result.error };

  if (result.roles.length === 1) {
    await startSessionAs(result.userId, result.roles[0]);
    redirect(landingPathForRole(result.roles[0]));
  }

  // Multi-role: park identity in a pending cookie, send to chooser.
  await setPendingCookie({
    sub:   result.userId,
    name:  result.name,
    roles: result.roles,
  });
  redirect("/select-role");
}

export async function logoutAction(): Promise<void> {
  await clearSessionCookie();
  await clearPendingCookie();
  redirect("/login");
}

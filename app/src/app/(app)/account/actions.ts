"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { hashPassword, requireUser, verifyPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  currentPassword: z.string().min(1, "Enter your current password"),
  newPassword:     z.string().min(6, "New password must be at least 6 characters").max(120),
  confirmPassword: z.string(),
}).refine((d) => d.newPassword === d.confirmPassword, {
  message: "Passwords don't match",
  path:    ["confirmPassword"],
}).refine((d) => d.newPassword !== d.currentPassword, {
  message: "New password must be different from the current one",
  path:    ["newPassword"],
});

export type ChangePasswordState = {
  error?:       string;
  fieldErrors?: Record<string, string>;
  ok?:          string;
};

export async function changeOwnPasswordAction(
  _prev: ChangePasswordState,
  formData: FormData,
): Promise<ChangePasswordState> {
  const me = await requireUser();

  const parsed = schema.safeParse({
    currentPassword: String(formData.get("currentPassword") ?? ""),
    newPassword:     String(formData.get("newPassword")     ?? ""),
    confirmPassword: String(formData.get("confirmPassword") ?? ""),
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

  // Re-fetch user to verify current password against the stored hash.
  const user = await prisma.user.findUnique({ where: { id: me.sub } });
  if (!user) return { error: "Your account no longer exists. Please log in again." };

  if (!verifyPassword(d.currentPassword, user.passwordHash)) {
    return { error: "Current password is incorrect.", fieldErrors: { currentPassword: "Incorrect" } };
  }

  await prisma.user.update({
    where: { id: user.id },
    data:  { passwordHash: hashPassword(d.newPassword) },
  });

  revalidatePath("/account");
  return { ok: "Password updated. Use the new one next time you sign in." };
}

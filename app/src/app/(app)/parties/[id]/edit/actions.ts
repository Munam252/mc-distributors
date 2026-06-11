"use server";

// Thin wrappers so the edit page can pass these to <form action={...}>
// directly — server-action functions, not server-component closures.

import { deactivatePartyAction, reactivatePartyAction } from "../../actions";

export async function deactivateById(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await deactivatePartyAction(id);
}

export async function reactivateById(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await reactivatePartyAction(id);
}

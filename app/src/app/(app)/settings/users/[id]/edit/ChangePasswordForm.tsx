"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { changePasswordAction, type UserFormState } from "../../actions";

export function ChangePasswordForm({ userId }: { userId: string }) {
  const [state, formAction] = useActionState<UserFormState, FormData>(changePasswordAction, {});

  return (
    <form action={formAction} className="flex flex-col sm:flex-row gap-3 items-start">
      <input type="hidden" name="id" value={userId} />
      <input
        name="password"
        type="password"
        required
        minLength={6}
        maxLength={120}
        autoComplete="new-password"
        placeholder="New password (min 6 chars)"
        className={`flex-1 max-w-sm rounded-lg border bg-white px-3 py-2 text-sm font-mono
                    focus:outline-none focus:ring-2 transition
                    ${state.fieldErrors?.password
                      ? "border-red-300 focus:border-red-500 focus:ring-red-400"
                      : "border-stone-300 focus:border-brand-500 focus:ring-brand-400"}`}
      />
      <SubmitBtn />
      {state.ok && <span className="text-xs text-emerald-700 self-center">{state.ok}</span>}
      {state.error && <span className="text-xs text-red-700 self-center">{state.error}</span>}
    </form>
  );
}

function SubmitBtn() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-lg bg-stone-800 px-3 py-2 text-sm font-semibold text-white shadow-sm
                 hover:bg-stone-900 disabled:opacity-60 disabled:cursor-not-allowed transition"
    >
      {pending ? "Updating…" : "Set password"}
    </button>
  );
}

"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { changeOwnPasswordAction, type ChangePasswordState } from "./actions";

export function ChangeMyPasswordForm() {
  const [state, formAction] = useActionState<ChangePasswordState, FormData>(
    changeOwnPasswordAction,
    {},
  );
  const fe = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="space-y-4 max-w-sm">
      <Field label="Current password" required error={fe.currentPassword}>
        <input
          name="currentPassword"
          type="password"
          required
          autoComplete="current-password"
          className={inpCls(fe.currentPassword)}
        />
      </Field>

      <Field label="New password" required error={fe.newPassword}
             hint="At least 6 characters.">
        <input
          name="newPassword"
          type="password"
          required
          minLength={6}
          maxLength={120}
          autoComplete="new-password"
          className={inpCls(fe.newPassword)}
        />
      </Field>

      <Field label="Confirm new password" required error={fe.confirmPassword}>
        <input
          name="confirmPassword"
          type="password"
          required
          minLength={6}
          maxLength={120}
          autoComplete="new-password"
          className={inpCls(fe.confirmPassword)}
        />
      </Field>

      {state.error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      )}
      {state.ok && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-sm text-emerald-800">
          ✓ {state.ok}
        </div>
      )}

      <SubmitBtn />
    </form>
  );
}

// ── helpers ─────────────────────────────────

function inpCls(err?: string) {
  return `w-full rounded-lg border bg-white px-3 py-2 text-sm font-mono
          focus:outline-none focus:ring-2 transition
          ${err
            ? "border-red-300 focus:border-red-500 focus:ring-red-400"
            : "border-stone-300 focus:border-brand-500 focus:ring-brand-400"}`;
}

function Field({
  label, required, error, hint, children,
}: { label: string; required?: boolean; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-stone-700 mb-1">
        {label}{required && <span className="text-red-500"> *</span>}
      </span>
      {children}
      {hint && !error && <span className="block text-xs text-stone-400 mt-1">{hint}</span>}
      {error && <span className="block text-xs text-red-600 mt-1">{error}</span>}
    </label>
  );
}

function SubmitBtn() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white shadow-sm
                 hover:bg-brand-700 disabled:opacity-60 disabled:cursor-not-allowed transition"
    >
      {pending ? "Updating…" : "Update password"}
    </button>
  );
}

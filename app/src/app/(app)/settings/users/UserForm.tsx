"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import type { UserRole } from "@prisma/client";
import { ROLE_LABEL, ROLE_DESCRIPTION } from "@/lib/auth-shared";
import type { UserFormState } from "./actions";

type Defaults = {
  id?:            string;
  name?:          string;
  email?:         string;
  roles?:         UserRole[];
  route?:         string | null;
  monthlyTarget?: number | null;
};

const ALL_ROLES: UserRole[] = ["ADMIN", "SALESMAN", "ACCOUNTANT", "WAREHOUSE"];

export function UserForm({
  action,
  defaults,
  submitLabel,
  hiddenId,
  showPassword,
  knownRoutes,
}: {
  action: (state: UserFormState, fd: FormData) => Promise<UserFormState>;
  defaults?: Defaults;
  submitLabel: string;
  hiddenId?: string;     // present on edit
  showPassword: boolean; // true on create; edit has a separate password section
  knownRoutes: string[];
}) {
  const [state, formAction] = useActionState<UserFormState, FormData>(action, {});
  const fe = state.fieldErrors ?? {};
  const defaultRoles = new Set(defaults?.roles ?? []);

  return (
    <form action={formAction} className="space-y-5">
      {hiddenId && <input type="hidden" name="id" value={hiddenId} />}

      <Field label="Name" required error={fe.name}>
        <input
          name="name" required maxLength={120}
          defaultValue={defaults?.name ?? ""}
          placeholder="Full name"
          className={inpCls(fe.name)}
        />
      </Field>

      <div className="grid sm:grid-cols-2 gap-5">
        <Field label="Email" required error={fe.email}>
          <input
            name="email" type="email" required maxLength={160}
            defaultValue={defaults?.email ?? ""}
            placeholder="user@mcdistributors.com"
            className={inpCls(fe.email)}
          />
        </Field>

        <Field label="Route (optional)" error={fe.route}
               hint="Useful for salesmen. Leave blank for office staff.">
          <input
            name="route" maxLength={80}
            defaultValue={defaults?.route ?? ""}
            list="settings-known-routes"
            placeholder="Hazro City, Attock Road, …"
            className={inpCls(fe.route)}
          />
          <datalist id="settings-known-routes">
            {knownRoutes.map((r) => <option key={r} value={r} />)}
          </datalist>
        </Field>
      </div>

      <Field label="Monthly sales target (Rs)" error={fe.monthlyTarget}
             hint="Salesman performance is measured against this. Leave blank for non-salesman roles.">
        <input
          name="monthlyTarget"
          type="number"
          step="0.01"
          min={0}
          defaultValue={defaults?.monthlyTarget ?? ""}
          placeholder="e.g. 50000"
          className={inpCls(fe.monthlyTarget) + " font-mono max-w-xs"}
        />
      </Field>

      {showPassword && (
        <Field label="Password" required error={fe.password}
               hint="Minimum 6 characters. The user can change it later.">
          <input
            name="password" type="password" required minLength={6} maxLength={120}
            placeholder="••••••"
            className={inpCls(fe.password) + " font-mono max-w-xs"}
            autoComplete="new-password"
          />
        </Field>
      )}

      <Field label="Roles" required error={fe.roles}
             hint="Multi-role users get a 'pick view' chooser at login and can switch hats anytime.">
        <div className="grid sm:grid-cols-2 gap-2">
          {ALL_ROLES.map((r) => (
            <label
              key={r}
              className="flex items-start gap-2 px-3 py-2 rounded-lg border border-stone-300
                         cursor-pointer hover:border-brand-400 has-[:checked]:bg-brand-50
                         has-[:checked]:border-brand-500 transition"
            >
              <input
                type="checkbox"
                name="roles"
                value={r}
                defaultChecked={defaultRoles.has(r)}
                className="mt-0.5 accent-brand-700"
              />
              <span className="flex-1">
                <span className="block text-sm font-medium text-stone-900">{ROLE_LABEL[r]}</span>
                <span className="block text-[11px] text-stone-500 leading-snug">{ROLE_DESCRIPTION[r]}</span>
              </span>
            </label>
          ))}
        </div>
      </Field>

      {state.error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      )}

      <div className="flex items-center gap-3 pt-2">
        <SubmitBtn label={submitLabel} />
        <a href="/settings/users" className="text-sm text-stone-500 hover:text-stone-800">Cancel</a>
      </div>
    </form>
  );
}

// ── helpers ─────────────────────────────────

function inpCls(hasError?: string) {
  return `w-full rounded-lg border bg-white px-3 py-2 text-sm
          focus:outline-none focus:ring-2 transition
          ${hasError
            ? "border-red-300 focus:border-red-500 focus:ring-red-400"
            : "border-stone-300 focus:border-brand-500 focus:ring-brand-400"}`;
}

function Field({
  label, required, error, hint, children,
}: {
  label: string; required?: boolean; error?: string; hint?: string; children: React.ReactNode;
}) {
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

function SubmitBtn({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white shadow-sm
                 hover:bg-brand-700 disabled:opacity-60 disabled:cursor-not-allowed transition"
    >
      {pending ? "Saving…" : label}
    </button>
  );
}

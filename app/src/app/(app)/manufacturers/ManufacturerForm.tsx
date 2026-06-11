"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import type { ManufacturerFormState } from "./actions";

type Defaults = {
  name?:             string;
  code?:             string | null;
  phone?:            string | null;
  email?:            string | null;
  address?:          string | null;
  ntn?:              string | null;
  stn?:              string | null;
  licenseNo?:        string | null;
  licenseExpiry?:    string | null;   // YYYY-MM-DD
  paymentTermsDays?: number;
  notes?:            string | null;
};

export function ManufacturerForm({
  action,
  defaults,
  submitLabel,
  hiddenId,
}: {
  action: (state: ManufacturerFormState, fd: FormData) => Promise<ManufacturerFormState>;
  defaults?: Defaults;
  submitLabel: string;
  hiddenId?: string;
}) {
  const [state, formAction] = useActionState<ManufacturerFormState, FormData>(action, {});
  const fe = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="space-y-5">
      {hiddenId && <input type="hidden" name="id" value={hiddenId} />}

      <div className="grid sm:grid-cols-[1fr_140px] gap-5">
        <Field label="Name" required error={fe.name}>
          <input name="name" required maxLength={160}
                 defaultValue={defaults?.name ?? ""}
                 placeholder="e.g. RASCO PHARMA"
                 className={cls(fe.name)} />
        </Field>
        <Field label="Code" error={fe.code} hint="Short code printed on invoices.">
          <input name="code" maxLength={40}
                 defaultValue={defaults?.code ?? ""}
                 placeholder="e.g. 30"
                 className={cls(fe.code) + " font-mono"} />
        </Field>
      </div>

      <div className="grid sm:grid-cols-2 gap-5">
        <Field label="Phone" error={fe.phone}>
          <input name="phone" maxLength={40}
                 defaultValue={defaults?.phone ?? ""}
                 placeholder="051-1234567"
                 className={cls(fe.phone) + " font-mono"} />
        </Field>
        <Field label="Email" error={fe.email}>
          <input name="email" type="email" maxLength={160}
                 defaultValue={defaults?.email ?? ""}
                 placeholder="orders@example.com"
                 className={cls(fe.email)} />
        </Field>
      </div>

      <Field label="Address" error={fe.address}>
        <textarea name="address" rows={2} maxLength={300}
                  defaultValue={defaults?.address ?? ""}
                  placeholder="Head office address"
                  className={cls(fe.address)} />
      </Field>

      {/* Regulatory */}
      <fieldset className="border border-stone-200 rounded-xl p-4">
        <legend className="px-2 text-xs uppercase tracking-wide text-stone-500 font-semibold">
          Regulatory (Pakistan)
        </legend>
        <div className="grid sm:grid-cols-2 gap-5 mt-2">
          <Field label="NTN" error={fe.ntn}>
            <input name="ntn" maxLength={40}
                   defaultValue={defaults?.ntn ?? ""}
                   placeholder="1234567-8"
                   className={cls(fe.ntn) + " font-mono"} />
          </Field>
          <Field label="STN" error={fe.stn}>
            <input name="stn" maxLength={40}
                   defaultValue={defaults?.stn ?? ""}
                   placeholder="1234567"
                   className={cls(fe.stn) + " font-mono"} />
          </Field>
          <Field label="License #" error={fe.licenseNo}>
            <input name="licenseNo" maxLength={40}
                   defaultValue={defaults?.licenseNo ?? ""}
                   className={cls(fe.licenseNo) + " font-mono"} />
          </Field>
          <Field label="License expiry" error={fe.licenseExpiry}>
            <input name="licenseExpiry" type="date"
                   defaultValue={defaults?.licenseExpiry ?? ""}
                   className={cls(fe.licenseExpiry)} />
          </Field>
        </div>
      </fieldset>

      <Field label="Payment terms (days)" error={fe.paymentTermsDays}
             hint="Number of days credit they extend to us. 30 is standard.">
        <input name="paymentTermsDays" type="number" min={0} max={365}
               defaultValue={defaults?.paymentTermsDays ?? 30}
               className={cls(fe.paymentTermsDays) + " font-mono max-w-xs"} />
      </Field>

      <Field label="Notes" error={fe.notes}>
        <textarea name="notes" rows={2} maxLength={500}
                  defaultValue={defaults?.notes ?? ""}
                  placeholder="Anything else useful — our salesperson, special arrangements, etc."
                  className={cls(fe.notes)} />
      </Field>

      {state.error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      )}

      <div className="flex items-center gap-3 pt-2">
        <Submit label={submitLabel} />
        <a href="/manufacturers" className="text-sm text-stone-500 hover:text-stone-800">Cancel</a>
      </div>
    </form>
  );
}

function cls(err?: string) {
  return `w-full rounded-lg border bg-white px-3 py-2 text-sm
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

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending}
            className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white shadow-sm
                       hover:bg-brand-700 disabled:opacity-60 disabled:cursor-not-allowed transition">
      {pending ? "Saving…" : label}
    </button>
  );
}

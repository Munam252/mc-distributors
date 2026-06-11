"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import type { PartyType } from "@prisma/client";
import type { PartyFormState } from "./actions";

type Defaults = {
  name?:           string;
  phone?:          string | null;
  address?:        string | null;
  type?:           PartyType;
  route?:          string | null;
  region?:         string | null;
  licenseNo?:      string | null;
  licenseExpiry?:  string | null;  // YYYY-MM-DD
  ntn?:            string | null;
  nic?:            string | null;
  gst?:            string | null;
  filer?:          boolean;
  creditLimit?:    number;
  openingBalance?: number;
};

export function PartyForm({
  action,
  defaults,
  knownRoutes,
  submitLabel,
  hiddenId,
}: {
  action: (state: PartyFormState, fd: FormData) => Promise<PartyFormState>;
  defaults?: Defaults;
  knownRoutes: string[];
  submitLabel: string;
  hiddenId?: string; // present on edit; absent on create
}) {
  const [state, formAction] = useActionState<PartyFormState, FormData>(
    action,
    {},
  );
  const fe = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="space-y-5">
      {hiddenId && <input type="hidden" name="id" value={hiddenId} />}

      <Field label="Name" required error={fe.name}>
        <input
          name="name"
          defaultValue={defaults?.name ?? ""}
          required
          maxLength={120}
          placeholder="e.g. Al-Shifa Medical"
          className={inputCls(fe.name)}
        />
      </Field>

      <div className="grid sm:grid-cols-2 gap-5">
        <Field label="Phone" error={fe.phone}>
          <input
            name="phone"
            defaultValue={defaults?.phone ?? ""}
            placeholder="03001234567"
            className={inputCls(fe.phone)}
          />
        </Field>

        <Field label="Route" error={fe.route}>
          <input
            name="route"
            defaultValue={defaults?.route ?? ""}
            list="known-routes"
            placeholder="Hazro City, Attock Road, …"
            className={inputCls(fe.route)}
          />
          <datalist id="known-routes">
            {knownRoutes.map((r) => <option key={r} value={r} />)}
          </datalist>
        </Field>
      </div>

      <Field label="Address" error={fe.address}>
        <textarea
          name="address"
          defaultValue={defaults?.address ?? ""}
          rows={2}
          placeholder="Main Bazaar, Hazro"
          className={inputCls(fe.address)}
        />
      </Field>

      <Field label="Type" required error={fe.type}>
        <div className="flex gap-2">
          <TypeRadio name="type" value="WHOLESALE" label="Wholesale" defaultChecked={defaults?.type !== "RETAIL"} />
          <TypeRadio name="type" value="RETAIL"    label="Retail"    defaultChecked={defaults?.type === "RETAIL"} />
        </div>
      </Field>

      {/* Regulatory block — shown on printed invoices */}
      <fieldset className="border border-stone-200 rounded-xl p-4">
        <legend className="px-2 text-xs uppercase tracking-wide text-stone-500 font-semibold">
          Regulatory (printed on invoices)
        </legend>

        <div className="grid sm:grid-cols-2 gap-5 mt-2">
          <Field label="Region" error={fe.region}
                 hint="Larger geo grouping, e.g. HAZRO. Distinct from delivery route.">
            <input name="region" defaultValue={defaults?.region ?? ""} maxLength={80}
                   placeholder="HAZRO" className={inputCls(fe.region)} />
          </Field>

          <Field label="License #" error={fe.licenseNo}>
            <input name="licenseNo" defaultValue={defaults?.licenseNo ?? ""} maxLength={40}
                   placeholder="01" className={inputCls(fe.licenseNo) + " font-mono"} />
          </Field>

          <Field label="License expiry" error={fe.licenseExpiry}>
            <input name="licenseExpiry" type="date"
                   defaultValue={defaults?.licenseExpiry ?? ""}
                   className={inputCls(fe.licenseExpiry)} />
          </Field>

          <Field label="NTN" error={fe.ntn}>
            <input name="ntn" defaultValue={defaults?.ntn ?? ""} maxLength={40}
                   placeholder="1234567-8" className={inputCls(fe.ntn) + " font-mono"} />
          </Field>

          <Field label="NIC" error={fe.nic}>
            <input name="nic" defaultValue={defaults?.nic ?? ""} maxLength={40}
                   placeholder="37405-1234567-1" className={inputCls(fe.nic) + " font-mono"} />
          </Field>

          <Field label="GST" error={fe.gst}>
            <input name="gst" defaultValue={defaults?.gst ?? ""} maxLength={40}
                   placeholder="(optional)" className={inputCls(fe.gst) + " font-mono"} />
          </Field>
        </div>

        <label className="flex items-center gap-2 mt-4 cursor-pointer">
          <input type="checkbox" name="filer" defaultChecked={defaults?.filer ?? false}
                 className="rounded border-stone-300 text-brand-700 focus:ring-brand-500" />
          <span className="text-sm font-medium text-stone-700">FILER</span>
          <span className="text-xs text-stone-400">— Tax filer status; lower withholding rate applies.</span>
        </label>
      </fieldset>

      <div className="grid sm:grid-cols-2 gap-5">
        <Field label="Credit limit (Rs)" error={fe.creditLimit}
               hint="Maximum credit this wholesale party is allowed. 0 for cash/retail.">
          <input
            name="creditLimit"
            type="number"
            min={0}
            step="1"
            defaultValue={defaults?.creditLimit ?? 0}
            className={`${inputCls(fe.creditLimit)} font-mono`}
          />
        </Field>

        <Field label="Opening balance (Rs)" error={fe.openingBalance}
               hint="Outstanding amount when this party was added. 0 for new accounts.">
          <input
            name="openingBalance"
            type="number"
            step="0.01"
            defaultValue={defaults?.openingBalance ?? 0}
            className={`${inputCls(fe.openingBalance)} font-mono`}
          />
        </Field>
      </div>

      {state.error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      )}

      <div className="flex items-center gap-3 pt-2">
        <SubmitBtn label={submitLabel} />
        <a href="/parties" className="text-sm text-stone-500 hover:text-stone-800">Cancel</a>
      </div>
    </form>
  );
}

// ─── helpers ─────────────────────────────────

function inputCls(hasError?: string) {
  return `w-full rounded-lg border bg-white px-3 py-2 text-sm
          focus:outline-none focus:ring-2 transition
          ${hasError
            ? "border-red-300 focus:border-red-500 focus:ring-red-400"
            : "border-stone-300 focus:border-brand-500 focus:ring-brand-400"}`;
}

function Field({
  label, required, error, hint, children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: React.ReactNode;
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

function TypeRadio({
  name, value, label, defaultChecked,
}: { name: string; value: string; label: string; defaultChecked?: boolean }) {
  return (
    <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-stone-300
                      cursor-pointer hover:border-brand-400 has-[:checked]:bg-brand-50
                      has-[:checked]:border-brand-500 has-[:checked]:text-brand-900 transition">
      <input
        type="radio"
        name={name}
        value={value}
        defaultChecked={defaultChecked}
        className="accent-brand-700"
      />
      <span className="text-sm font-medium">{label}</span>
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

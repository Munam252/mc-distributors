"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import type { ProductFormState } from "./actions";

type Defaults = {
  name?:           string;
  unit?:           string;
  code?:           string | null;
  pack?:           string | null;
  tradePrice?:     number | null;
  manufacturerId?: string | null;
  groupName?:      string | null;
  groupCode?:      string | null;
  retailPrice?:    number;
  wholesalePrice?: number;
  reorderLevel?:   number;
};

type ManufacturerOption = {
  id: string; name: string; code: string | null;
};

export function ProductForm({
  action,
  defaults,
  submitLabel,
  hiddenId,
  manufacturers,
}: {
  action: (state: ProductFormState, fd: FormData) => Promise<ProductFormState>;
  defaults?: Defaults;
  submitLabel: string;
  hiddenId?: string;
  manufacturers: ManufacturerOption[];
}) {
  const [state, formAction] = useActionState<ProductFormState, FormData>(action, {});
  const fe = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="space-y-5">
      {hiddenId && <input type="hidden" name="id" value={hiddenId} />}

      <Field label="Name" required error={fe.name}>
        <input
          name="name"
          defaultValue={defaults?.name ?? ""}
          required
          maxLength={160}
          placeholder="e.g. Paracetamol 500mg"
          className={inputCls(fe.name)}
        />
      </Field>

      <div className="grid sm:grid-cols-3 gap-5">
        <Field label="Item code" error={fe.code}
               hint="Short code on invoices, e.g. 053.">
          <input
            name="code"
            defaultValue={defaults?.code ?? ""}
            maxLength={40}
            placeholder="053"
            className={inputCls(fe.code) + " font-mono"}
          />
        </Field>

        <Field label="Pack" error={fe.pack}
               hint="Pack size on SSR, e.g. 25'S, 60ML, 2x3'S.">
          <input
            name="pack"
            defaultValue={defaults?.pack ?? ""}
            maxLength={40}
            placeholder="25'S"
            className={inputCls(fe.pack) + " font-mono"}
          />
        </Field>

        <Field label="Trade price (Rs)" error={fe.tradePrice}
               hint="MRP / list price.">
          <input
            name="tradePrice"
            type="number" step="0.01" min={0}
            defaultValue={defaults?.tradePrice ?? ""}
            placeholder="0.00"
            className={inputCls(fe.tradePrice) + " font-mono"}
          />
        </Field>
      </div>

      <Field label="Manufacturer" error={fe.manufacturerId}
             hint="Used to group items by brand on printed invoices. Add new manufacturers under Manufacturers in the sidebar.">
        <select
          name="manufacturerId"
          defaultValue={defaults?.manufacturerId ?? ""}
          className={inputCls(fe.manufacturerId)}
        >
          <option value="">— none —</option>
          {manufacturers.map((m) => (
            <option key={m.id} value={m.id}>
              {m.code ? `${m.code} · ${m.name}` : m.name}
            </option>
          ))}
        </select>
      </Field>

      <fieldset className="border border-stone-200 rounded-xl p-4">
        <legend className="px-2 text-xs uppercase tracking-wide text-stone-500 font-semibold">
          Product group (sub-category within manufacturer)
        </legend>
        <div className="grid sm:grid-cols-[1fr_160px] gap-5 mt-2">
          <Field label="Group name" error={fe.groupName}
                 hint='e.g. "SHARQ", "EAGLE", "PROGRESSIVE" within the manufacturer.'>
            <input
              name="groupName"
              defaultValue={defaults?.groupName ?? ""}
              maxLength={80}
              placeholder="SHARQ"
              className={inputCls(fe.groupName)}
            />
          </Field>
          <Field label="Group code" error={fe.groupCode}
                 hint="e.g. 003001.">
            <input
              name="groupCode"
              defaultValue={defaults?.groupCode ?? ""}
              maxLength={40}
              placeholder="003001"
              className={inputCls(fe.groupCode) + " font-mono"}
            />
          </Field>
        </div>
      </fieldset>

      <div className="grid sm:grid-cols-3 gap-5">
        <Field label="Unit" required error={fe.unit}
               hint="tablet, bottle, sachet…">
          <input
            name="unit"
            defaultValue={defaults?.unit ?? ""}
            required
            placeholder="tablet"
            className={inputCls(fe.unit)}
          />
        </Field>

        <Field label="Retail price (Rs)" required error={fe.retailPrice}>
          <input
            name="retailPrice"
            type="number"
            step="0.01"
            min={0}
            defaultValue={defaults?.retailPrice ?? 0}
            className={`${inputCls(fe.retailPrice)} font-mono`}
          />
        </Field>

        <Field label="Wholesale price (Rs)" required error={fe.wholesalePrice}>
          <input
            name="wholesalePrice"
            type="number"
            step="0.01"
            min={0}
            defaultValue={defaults?.wholesalePrice ?? 0}
            className={`${inputCls(fe.wholesalePrice)} font-mono`}
          />
        </Field>
      </div>

      <Field label="Reorder level" error={fe.reorderLevel}
             hint="Below this stock count the product flags as 'low stock'. 0 to disable.">
        <input
          name="reorderLevel"
          type="number"
          step="1"
          min={0}
          defaultValue={defaults?.reorderLevel ?? 0}
          className={`${inputCls(fe.reorderLevel)} font-mono max-w-xs`}
        />
      </Field>

      {state.error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      )}

      <div className="flex items-center gap-3 pt-2">
        <SubmitBtn label={submitLabel} />
        <a href="/products" className="text-sm text-stone-500 hover:text-stone-800">Cancel</a>
      </div>
    </form>
  );
}

// ── helpers ─────────────────────────────────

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

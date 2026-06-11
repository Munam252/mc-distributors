"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import {
  createBatchAction,
  updateBatchAction,
  type BatchFormState,
} from "./actions";

type Mode =
  | { kind: "create"; productId: string }
  | { kind: "edit";   batchId: string; productId: string; defaults: {
      batchNo: string; expiryDate: string; qtyInStock: number; costPrice: number;
    } };

export function BatchForm({ mode }: { mode: Mode }) {
  const isEdit = mode.kind === "edit";
  const action = isEdit ? updateBatchAction : createBatchAction;
  const [state, formAction] = useActionState<BatchFormState, FormData>(action, {});
  const fe = state.fieldErrors ?? {};

  // Defaults
  let defaultBatchNo    = "";
  let defaultExpiryStr  = "";
  let defaultQty        = "0";
  let defaultCost       = "0";
  if (isEdit) {
    defaultBatchNo   = mode.defaults.batchNo;
    defaultExpiryStr = mode.defaults.expiryDate;
    defaultQty       = String(mode.defaults.qtyInStock);
    defaultCost      = String(mode.defaults.costPrice);
  } else {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 2);
    defaultExpiryStr = d.toISOString().slice(0, 10);
  }

  return (
    <form action={formAction} className="space-y-5">
      {isEdit
        ? <input type="hidden" name="batchId"   value={mode.batchId} />
        : <input type="hidden" name="productId" value={mode.productId} />
      }

      <div className="grid sm:grid-cols-2 gap-5">
        <Field label="Batch number" required error={fe.batchNo}>
          <input name="batchNo" required maxLength={60}
                 defaultValue={defaultBatchNo}
                 placeholder="e.g. PCM-2026-A"
                 className={cls(fe.batchNo)} />
        </Field>

        <Field label="Expiry date" required error={fe.expiryDate}>
          <input name="expiryDate" type="date" required
                 defaultValue={defaultExpiryStr}
                 className={cls(fe.expiryDate)} />
        </Field>
      </div>

      <div className="grid sm:grid-cols-2 gap-5">
        <Field label="Quantity in stock" required error={fe.qtyInStock}
               hint={isEdit
                 ? "Editable now while Sales isn't built yet. Will become read-only after that."
                 : undefined}>
          <input name="qtyInStock" type="number" step="1" min={0}
                 defaultValue={defaultQty} required
                 className={`${cls(fe.qtyInStock)} font-mono`} />
        </Field>

        <Field label="Cost price per unit (Rs)" required error={fe.costPrice}>
          <input name="costPrice" type="number" step="0.01" min={0}
                 defaultValue={defaultCost} required
                 className={`${cls(fe.costPrice)} font-mono`} />
        </Field>
      </div>

      {state.error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      )}

      <div className="flex items-center gap-3 pt-2">
        <Submit label={isEdit ? "Save changes" : "Add batch"} />
        <a href={`/products/${mode.productId}`} className="text-sm text-stone-500 hover:text-stone-800">Cancel</a>
      </div>
    </form>
  );
}

function cls(err?: string) {
  return `w-full rounded-lg border bg-white px-3 py-2 text-sm
          focus:outline-none focus:ring-2 transition
          ${err ? "border-red-300 focus:border-red-500 focus:ring-red-400"
                : "border-stone-300 focus:border-brand-500 focus:ring-brand-400"}`;
}

function Field({ label, required, error, hint, children }:
  { label: string; required?: boolean; error?: string; hint?: string; children: React.ReactNode }) {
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

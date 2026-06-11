"use client";

import { useState, useTransition, type FormEvent } from "react";
import { createReturnAction } from "./actions";

type Line = {
  id:          string;
  productName: string;
  unit:        string;
  batchNo:     string;
  rate:        number;
  originalQty: number;
  returnedQty: number;
};

export function ReturnForm({
  invoiceId,
  lines,
}: {
  invoiceId: string;
  lines: Line[];
}) {
  // qty[i] = how many units to return from line i
  const [qtys, setQtys] = useState<number[]>(lines.map(() => 0));
  const [notes, setNotes] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startSubmit] = useTransition();

  function setQty(i: number, val: number) {
    setQtys((prev) => prev.map((q, idx) => (idx === i ? val : q)));
  }

  // Compute totals + validity
  const totals = lines.map((l, i) => qtys[i] * l.rate);
  const totalRefund = totals.reduce((s, v) => s + v, 0);
  const anyReturn = qtys.some((q) => q > 0);
  const overshoot = lines.some((l, i) => qtys[i] > l.originalQty - l.returnedQty);
  const valid = anyReturn && !overshoot;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (!window.confirm(`Process return for ${formatRsLite(totalRefund)}? This restores stock and adjusts the party balance.`)) {
      return;
    }

    const items = lines
      .map((l, i) => ({ invoiceItemId: l.id, qty: qtys[i] }))
      .filter((it) => it.qty > 0);

    const fd = new FormData();
    fd.set("invoiceId", invoiceId);
    fd.set("notes", notes);
    fd.set("items", JSON.stringify(items));

    startSubmit(async () => {
      const result = await createReturnAction({}, fd);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <section className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
        <header className="px-5 py-3 border-b border-stone-100">
          <h2 className="text-sm font-semibold text-stone-900">Items on this invoice</h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Enter the quantity to return for each line. Stock will be restored to the same batch.
          </p>
        </header>
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
            <tr>
              <th className="text-left  font-semibold px-4 py-3">Product</th>
              <th className="text-left  font-semibold px-4 py-3">Batch</th>
              <th className="text-right font-semibold px-4 py-3">Original</th>
              <th className="text-right font-semibold px-4 py-3">Already returned</th>
              <th className="text-right font-semibold px-4 py-3">Returnable</th>
              <th className="text-right font-semibold px-4 py-3">Return now</th>
              <th className="text-right font-semibold px-4 py-3">Refund</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {lines.map((l, i) => {
              const returnable = l.originalQty - l.returnedQty;
              const over = qtys[i] > returnable;
              return (
                <tr key={l.id} className={over ? "bg-red-50/60" : ""}>
                  <td className="px-4 py-3">
                    {l.productName}
                    <div className="text-xs text-stone-400">{l.unit}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{l.batchNo}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-stone-700">{l.originalQty}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-stone-500">{l.returnedQty}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-semibold">{returnable}</td>
                  <td className="px-4 py-3 text-right">
                    <input
                      type="number"
                      min={0}
                      max={returnable}
                      value={qtys[i] || ""}
                      onChange={(e) => setQty(i, Number(e.target.value) || 0)}
                      disabled={returnable === 0}
                      placeholder="0"
                      className={`w-24 rounded-lg border bg-white px-2 py-1.5 text-sm text-right font-mono
                                  focus:outline-none focus:ring-2 transition
                                  ${over ? "border-red-400 focus:border-red-500 focus:ring-red-400"
                                         : "border-stone-300 focus:border-brand-500 focus:ring-brand-400"}
                                  disabled:bg-stone-100 disabled:text-stone-400`}
                    />
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs">
                    {totals[i] > 0 ? `Rs ${totals[i].toLocaleString("en-PK", { maximumFractionDigits: 2 })}` : "—"}
                  </td>
                </tr>
              );
            })}
            <tr className="bg-stone-50 border-t-2 border-stone-300">
              <td colSpan={6} className="px-4 py-3 text-right text-sm font-semibold text-stone-900">Total refund</td>
              <td className="px-4 py-3 text-right font-mono text-base font-bold text-brand-800">
                Rs {totalRefund.toLocaleString("en-PK", { maximumFractionDigits: 2 })}
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="bg-white rounded-2xl border border-stone-200 p-5">
        <label className="block">
          <span className="block text-sm font-medium text-stone-700 mb-1">Notes (optional)</span>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Reason for return, condition of goods, etc."
            className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm
                       focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
          />
        </label>
      </section>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{error}</div>
      )}

      {overshoot && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
          One or more lines exceeds the returnable quantity. Reduce to continue.
        </div>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={!valid || pending}
          className="rounded-lg bg-brand-800 px-5 py-2 text-sm font-semibold text-white shadow-sm
                     hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
        >
          {pending ? "Processing…" : "Process return"}
        </button>
        <a href={`/sales/${invoiceId}`} className="text-sm text-stone-500 hover:text-stone-800">Cancel</a>
      </div>
    </form>
  );
}

function formatRsLite(n: number): string {
  return `Rs ${n.toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}

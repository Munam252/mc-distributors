"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import type { ExpiryEventType } from "@prisma/client";
import { recordExpiryEventAction } from "../actions";

type BatchLite = {
  id:          string;
  productName: string;
  unit:        string;
  batchNo:     string;
  expiryDate:  string;
  qtyInStock:  number;
  costPrice:   number;
};

const TYPES: { key: ExpiryEventType; label: string; desc: string }[] = [
  { key: "DAMAGED",             label: "Damaged",
    desc: "Stock damaged in storage or handling — write off." },
  { key: "RETURNED_TO_COMPANY", label: "Returned to company",
    desc: "Sent back to the supplier for credit or replacement." },
  { key: "LOSS",                label: "Loss / write-off",
    desc: "Expired or otherwise lost without recovery." },
];

export function ExpiryEventForm({ batches }: { batches: BatchLite[] }) {
  const [batchId, setBatchId] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [qty, setQty] = useState<number>(0);
  const [type, setType] = useState<ExpiryEventType>("DAMAGED");
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState<string>("");

  const batch = batchId ? batches.find((b) => b.id === batchId) ?? null : null;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return batches;
    return batches.filter((b) =>
      b.productName.toLowerCase().includes(q) ||
      b.batchNo.toLowerCase().includes(q),
    );
  }, [batches, search]);

  const errors: Record<string, string> = {};
  if (!batchId) errors.batchId = "Pick a batch";
  if (batch && qty > batch.qtyInStock) errors.qty = `Only ${batch.qtyInStock} in stock`;
  if (!qty || qty <= 0) errors.qty = errors.qty ?? "Quantity must be at least 1";
  if (!date) errors.date = "Pick a date";
  const valid = Object.keys(errors).length === 0;

  const [error, setError] = useState<string | null>(null);
  const [pending, startSubmit] = useTransition();

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const fd = new FormData();
    fd.set("batchId", batchId);
    fd.set("qty",     String(qty));
    fd.set("type",    type);
    fd.set("date",    date);
    fd.set("notes",   notes);

    startSubmit(async () => {
      const result = await recordExpiryEventAction({}, fd);
      if (result?.error) setError(result.error);
    });
  }

  const valueImpact = batch && qty > 0 ? qty * batch.costPrice : 0;

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Batch picker */}
      <section className="bg-white rounded-2xl border border-stone-200 p-5">
        <h2 className="text-sm font-semibold text-stone-900 mb-3">Batch</h2>
        {!batch ? (
          <>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by product or batch no…"
              className={inpCls + " mb-3"}
            />
            <div className="max-h-72 overflow-y-auto rounded-lg border border-stone-200 divide-y divide-stone-100">
              {filtered.length === 0 && (
                <div className="px-3 py-6 text-center text-sm text-stone-400">No in-stock batches match.</div>
              )}
              {filtered.map((b) => (
                <button
                  type="button"
                  key={b.id}
                  onClick={() => setBatchId(b.id)}
                  className="w-full text-left px-3 py-2 hover:bg-stone-50 grid grid-cols-3 gap-2 items-center"
                >
                  <div>
                    <div className="text-sm font-medium text-stone-900">{b.productName}</div>
                    <div className="text-xs text-stone-500">{b.unit}</div>
                  </div>
                  <div className="text-xs font-mono">
                    <div className="text-stone-900">{b.batchNo}</div>
                    <div className="text-stone-400">exp {b.expiryDate.slice(0, 10)}</div>
                  </div>
                  <div className="text-right text-xs font-mono">
                    <div className="text-stone-900 font-semibold">{b.qtyInStock} units</div>
                    <div className="text-stone-400">cost Rs {b.costPrice.toLocaleString("en-PK")}</div>
                  </div>
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-stone-900">{batch.productName}</div>
              <div className="text-xs text-stone-500 mt-0.5">
                Batch <span className="font-mono">{batch.batchNo}</span> · exp {batch.expiryDate.slice(0, 10)}
              </div>
              <div className="text-xs text-stone-500 mt-1">
                In stock: <span className="text-stone-700 font-mono font-semibold">{batch.qtyInStock}</span> ·
                cost: <span className="text-stone-700 font-mono">Rs {batch.costPrice.toLocaleString("en-PK")}</span>
              </div>
            </div>
            <button type="button" onClick={() => { setBatchId(""); setSearch(""); }}
                    className="text-xs text-stone-500 hover:text-stone-800">
              Change
            </button>
          </div>
        )}
        {errors.batchId && <p className="text-xs text-red-600 mt-2">{errors.batchId}</p>}
      </section>

      {/* Type */}
      <section className="bg-white rounded-2xl border border-stone-200 p-5">
        <h2 className="text-sm font-semibold text-stone-900 mb-3">Event type</h2>
        <div className="grid sm:grid-cols-3 gap-2">
          {TYPES.map((t) => {
            const active = type === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setType(t.key)}
                className={`text-left px-3 py-3 rounded-lg border transition
                  ${active ? "bg-brand-50 border-brand-500 ring-2 ring-brand-400"
                           : "bg-white border-stone-300 hover:border-stone-400"}`}
              >
                <div className="text-sm font-semibold text-stone-900">{t.label}</div>
                <div className="text-[11px] text-stone-500 leading-snug mt-0.5">{t.desc}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Qty + date */}
      <section className="bg-white rounded-2xl border border-stone-200 p-5">
        <h2 className="text-sm font-semibold text-stone-900 mb-3">Quantity &amp; date</h2>
        <div className="grid sm:grid-cols-2 gap-5">
          <div>
            <Label>Quantity {errors.qty && <span className="text-red-600">*</span>}</Label>
            <input
              type="number" min={1} max={batch?.qtyInStock ?? undefined} step={1}
              value={qty || ""}
              onChange={(e) => setQty(Number(e.target.value) || 0)}
              placeholder="0"
              className={`${inpCls} w-full font-mono
                          ${errors.qty ? "border-red-400 focus:border-red-500 focus:ring-red-400" : ""}`}
            />
            {errors.qty && <p className="text-xs text-red-600 mt-1">{errors.qty}</p>}
          </div>
          <div>
            <Label>Date</Label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={inpCls + " w-full"}
            />
          </div>
        </div>
        {valueImpact > 0 && (
          <p className="text-xs text-stone-500 mt-3">
            Value impact: <span className="font-mono font-semibold text-stone-700">
              Rs {valueImpact.toLocaleString("en-PK", { maximumFractionDigits: 2 })}
            </span>
          </p>
        )}
      </section>

      {/* Notes */}
      <section className="bg-white rounded-2xl border border-stone-200 p-5">
        <Label>Notes (optional)</Label>
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Cause, condition, supplier reference, etc."
          className={inpCls + " w-full"}
        />
      </section>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{error}</div>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={!valid || pending}
          className="rounded-lg bg-brand-800 px-5 py-2 text-sm font-semibold text-white shadow-sm
                     hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
        >
          {pending ? "Recording…" : "Record event"}
        </button>
        <a href="/inventory/expiry-log" className="text-sm text-stone-500 hover:text-stone-800">Cancel</a>
      </div>
    </form>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <div className="text-[11px] uppercase tracking-wide text-stone-500 font-semibold mb-0.5">{children}</div>;
}

const inpCls = "rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500";

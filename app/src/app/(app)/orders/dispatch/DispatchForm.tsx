"use client";

import { useState, useTransition, type FormEvent } from "react";
import type { PartyType, PaymentMode } from "@prisma/client";
import { dispatchOrderAction } from "../[id]/dispatch/actions";
import { PAYMENT_BADGE, PAYMENT_LABEL } from "@/lib/sales";

type BatchLite = {
  id: string; batchNo: string; expiryDate: string; qtyInStock: number;
};

type LineLite = {
  orderId:      string;
  orderNo:      string;
  salesmanName: string;
  orderItemId:  string;
  productId:    string;
  productName:  string;
  unit:         string;
  qty:          number;
  rate:         number;
  batches:      BatchLite[];
};

type OrderLite = {
  id: string; orderNo: string; salesmanName: string;
};

type LineState = {
  batchId: string;
  qty:     number;
  rate:    number;
};

const TAX_RATE_PCT = 0.5;
const PAYMENT_MODES: PaymentMode[] = ["CASH", "CREDIT", "ONLINE", "COUNTER"];

export function DispatchForm({
  orders, partyName, partyType, partyBalance, partyCreditLimit, lines,
}: {
  orders: OrderLite[];
  partyName: string;
  partyType: PartyType;
  partyBalance: number;
  partyCreditLimit: number;
  lines: LineLite[];
}) {
  const [lineStates, setLineStates] = useState<LineState[]>(
    lines.map((l) => ({
      batchId: l.batches[0]?.id ?? "",
      qty:     l.qty,
      rate:    l.rate,
    })),
  );
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(
    partyType === "WHOLESALE" ? "CREDIT" : "CASH",
  );
  const [discount, setDiscount] = useState<number>(0);
  const [dueDate, setDueDate]   = useState<string>("");
  const [notes, setNotes]       = useState<string>("");

  function update(i: number, patch: Partial<LineState>) {
    setLineStates((p) => p.map((l, idx) => idx === i ? { ...l, ...patch } : l));
  }

  const lineIssues = lineStates.map((ls, i) => {
    const meta = lines[i];
    if (ls.qty <= 0)                return "Qty must be at least 1.";
    if (ls.qty > meta.qty)          return `Cannot dispatch more than ordered (${meta.qty}).`;
    if (!ls.batchId)                return "No batch available with stock for this product.";
    const batch = meta.batches.find((b) => b.id === ls.batchId);
    if (!batch)                     return "Pick a valid batch.";
    if (ls.qty > batch.qtyInStock)  return `Only ${batch.qtyInStock} in stock in this batch.`;
    return null;
  });

  const subtotal  = lineStates.reduce((s, l) => s + l.qty * l.rate, 0);
  const afterDisc = Math.max(0, subtotal - discount);
  const taxAmount = Math.round(afterDisc * (TAX_RATE_PCT / 100) * 100) / 100;
  const total     = afterDisc + taxAmount;

  const creditWarn = partyType === "WHOLESALE"
    && paymentMode === "CREDIT"
    && partyCreditLimit > 0
    && partyBalance + total > partyCreditLimit;

  const allValid = lineIssues.every((i) => i === null);

  const [error, setError]     = useState<string | null>(null);
  const [pending, startSubmit] = useTransition();

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const payload = lineStates.map((ls, i) => ({
      orderId:     lines[i].orderId,
      orderItemId: lines[i].orderItemId,
      batchId:     ls.batchId,
      qty:         ls.qty,
      rate:        ls.rate,
    }));

    const fd = new FormData();
    fd.set("orderIds",    JSON.stringify(orders.map((o) => o.id)));
    fd.set("paymentMode", paymentMode);
    fd.set("discount",    String(discount));
    fd.set("dueDate",     dueDate);
    fd.set("notes",       notes);
    fd.set("lines",       JSON.stringify(payload));

    startSubmit(async () => {
      const r = await dispatchOrderAction({}, fd);
      if (r?.error) setError(r.error);
    });
  }

  // Group lines for display by salesman so the warehouse sees who booked what
  const groupedBySalesman = lines.reduce((acc, l, idx) => {
    const k = l.salesmanName;
    if (!acc.has(k)) acc.set(k, []);
    acc.get(k)!.push({ line: l, idx });
    return acc;
  }, new Map<string, { line: LineLite; idx: number }[]>());

  return (
    <form onSubmit={handleSubmit} className="grid lg:grid-cols-[1fr_320px] gap-6">
      <div className="space-y-6">
        {/* Party + orders summary */}
        <section className="bg-white rounded-2xl border border-stone-200 p-5">
          <div className="text-xs uppercase tracking-wide text-stone-400 font-semibold">For party</div>
          <div className="mt-1 text-sm font-semibold text-stone-900">{partyName}</div>
          <div className="text-xs text-stone-500 mt-0.5">
            {partyType}{partyType === "WHOLESALE" && (
              <> · Balance: <span className="font-mono">Rs {partyBalance.toLocaleString("en-PK")}</span>
                 · Limit: <span className="font-mono">{partyCreditLimit > 0 ? `Rs ${partyCreditLimit.toLocaleString("en-PK")}` : "—"}</span></>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {orders.map((o) => (
              <span key={o.id} className="text-[11px] font-mono px-2 py-0.5 rounded bg-brand-50 text-brand-800 border border-brand-200">
                {o.orderNo} · {o.salesmanName}
              </span>
            ))}
          </div>
        </section>

        {/* Payment mode */}
        <Section title="Payment mode">
          <div className="flex flex-wrap gap-2">
            {PAYMENT_MODES.map((m) => {
              const active = paymentMode === m;
              return (
                <button key={m} type="button" onClick={() => setPaymentMode(m)}
                        className={`px-3 py-1.5 text-xs font-semibold uppercase tracking-wide rounded-lg border transition
                          ${active ? `${PAYMENT_BADGE[m]} border-transparent ring-2 ring-brand-500`
                                   : "bg-white text-stone-600 border-stone-300 hover:border-stone-400"}`}>
                  {PAYMENT_LABEL[m]}
                </button>
              );
            })}
          </div>
        </Section>

        {/* Lines, grouped by salesman */}
        <Section
          title="Pick batches"
          subtitle="Lines are grouped by the salesman who booked them. Defaults to FIFO oldest batch."
        >
          <div className="space-y-4">
            {[...groupedBySalesman.entries()].map(([salesmanName, group]) => (
              <div key={salesmanName}>
                <div className="text-[11px] uppercase tracking-wide text-stone-500 font-semibold mb-1">
                  Booked by {salesmanName}
                </div>
                <div className="space-y-2">
                  {group.map(({ line: meta, idx: i }) => {
                    const ls    = lineStates[i];
                    const issue = lineIssues[i];
                    const lineTotal = ls.qty * ls.rate;
                    return (
                      <div key={meta.orderItemId}
                           className={`rounded-lg border p-3 bg-white transition
                                       ${issue ? "border-red-300 bg-red-50/40" : "border-stone-200"}`}>
                        <div className="grid grid-cols-12 gap-2 items-end">
                          <div className="col-span-12 sm:col-span-4">
                            <Label>Product</Label>
                            <div className="text-sm text-stone-900">{meta.productName}</div>
                            <div className="text-xs text-stone-500">
                              {meta.unit} · ordered {meta.qty} · <span className="font-mono">{meta.orderNo}</span>
                            </div>
                          </div>
                          <div className="col-span-12 sm:col-span-3">
                            <Label>Batch</Label>
                            <select value={ls.batchId}
                                    onChange={(e) => update(i, { batchId: e.target.value })}
                                    disabled={meta.batches.length === 0}
                                    className={inpCls + " w-full"}>
                              {meta.batches.length === 0
                                ? <option value="">— none in stock —</option>
                                : meta.batches.map((b) => (
                                    <option key={b.id} value={b.id}>
                                      {b.batchNo} · {b.qtyInStock} left · exp {b.expiryDate.slice(0, 10)}
                                    </option>
                                  ))}
                            </select>
                          </div>
                          <div className="col-span-4 sm:col-span-2">
                            <Label>Qty</Label>
                            <input type="number" min={1} max={meta.qty} step={1} value={ls.qty}
                                   onChange={(e) => update(i, { qty: Number(e.target.value) || 0 })}
                                   className={inpCls + " w-full font-mono"} />
                          </div>
                          <div className="col-span-4 sm:col-span-2">
                            <Label>Rate</Label>
                            <input type="number" min={0} step="0.01" value={ls.rate}
                                   onChange={(e) => update(i, { rate: Number(e.target.value) || 0 })}
                                   className={inpCls + " w-full font-mono"} />
                          </div>
                          <div className="col-span-4 sm:col-span-1 text-right">
                            <Label>Amount</Label>
                            <div className="font-mono text-sm text-stone-900 pt-1.5">
                              {lineTotal ? lineTotal.toLocaleString("en-PK", { maximumFractionDigits: 2 }) : "—"}
                            </div>
                          </div>
                        </div>
                        {issue && <div className="mt-2 text-xs text-red-600">{issue}</div>}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Due date &amp; notes">
          <div className="grid sm:grid-cols-[200px_1fr] gap-4">
            <div>
              <Label>Due date</Label>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)}
                     className={inpCls + " w-full"} />
              <p className="text-[11px] text-stone-400 mt-1">Empty = auto (today / +30 days for credit).</p>
            </div>
            <div>
              <Label>Notes</Label>
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)}
                        placeholder="Packing, delivery instructions, etc."
                        className={inpCls + " w-full"} />
            </div>
          </div>
        </Section>
      </div>

      {/* Summary */}
      <aside className="lg:sticky lg:top-6 space-y-3 h-fit">
        <div className="bg-white rounded-2xl border border-stone-200 p-5">
          <h2 className="text-sm font-semibold text-stone-900 mb-3">Invoice preview</h2>
          <Row label="Subtotal" value={fmtRs(subtotal)} />
          <div className="flex items-center justify-between mt-2 mb-2">
            <Label>Discount</Label>
            <input type="number" min={0} step="0.01" value={discount}
                   onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                   className={inpCls + " w-32 font-mono text-right"} />
          </div>
          <Row label={`Tax (236H @ ${TAX_RATE_PCT}%)`} value={fmtRs(taxAmount)} />
          <div className="border-t border-stone-200 pt-3 mt-3">
            <Row label="Total" value={fmtRs(total)} big />
          </div>

          {creditWarn && (
            <div className="mt-4 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
              ⚠ This credit dispatch pushes <strong>{partyName}</strong> over their credit limit. Owner&apos;s call.
            </div>
          )}
          {error && (
            <div className="mt-4 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <button type="submit" disabled={!allValid || pending}
                  className="mt-4 w-full rounded-lg bg-brand-800 px-4 py-2.5 text-sm font-semibold text-white shadow-sm
                             hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed transition">
            {pending ? "Dispatching…" : (orders.length > 1 ? "Dispatch all & create invoice" : "Dispatch & create invoice")}
          </button>
          <a href="/orders" className="block text-center text-xs text-stone-500 hover:text-stone-800 mt-3">
            Cancel
          </a>
        </div>

        {orders.length > 1 && (
          <div className="bg-stone-50 rounded-2xl border border-stone-200 p-4 text-xs text-stone-600">
            <div className="font-semibold text-stone-700 mb-1">Combining {orders.length} orders</div>
            <p className="leading-snug">
              One invoice will be created. Each line keeps its booking-salesman attribution
              for commission tracking.
            </p>
          </div>
        )}
      </aside>
    </form>
  );
}

// ── helpers ─────────────────────────────────

function fmtRs(n: number): string {
  return `Rs ${n.toLocaleString("en-PK", {
    minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2,
  })}`;
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-2xl border border-stone-200 p-5">
      <header className="mb-3">
        <h2 className="text-sm font-semibold text-stone-900">{title}</h2>
        {subtitle && <p className="text-xs text-stone-500 mt-0.5">{subtitle}</p>}
      </header>
      {children}
    </section>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <div className="text-[11px] uppercase tracking-wide text-stone-500 font-semibold mb-0.5">{children}</div>;
}

function Row({ label, value, big = false }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="flex items-baseline justify-between">
      <span className="text-xs uppercase tracking-wide text-stone-500 font-semibold">{label}</span>
      <span className={`font-mono ${big ? "text-lg text-brand-800 font-bold" : "text-sm text-stone-900"}`}>
        {value}
      </span>
    </div>
  );
}

const inpCls = "rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500";

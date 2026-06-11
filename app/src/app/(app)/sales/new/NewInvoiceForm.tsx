"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import type { PartyType, PaymentMode } from "@prisma/client";
import { createInvoiceAction } from "../actions";
import { PAYMENT_BADGE, PAYMENT_LABEL } from "@/lib/sales";

// ─── Types from the server ──────────────────

type PartyLite = {
  id: string; name: string; type: PartyType; phone: string | null; route: string | null;
  creditLimit: number; balance: number;
};

type BatchLite = {
  id: string; batchNo: string; expiryDate: string; qtyInStock: number;
};

type ProductLite = {
  id: string; name: string; unit: string;
  retailPrice: number; wholesalePrice: number;
  batches: BatchLite[];
};

// ─── Cart line ──────────────────────────────

type Line = {
  productId: string;
  batchId:   string;
  qty:       number;
  rate:      number;
};

function emptyLine(): Line {
  return { productId: "", batchId: "", qty: 1, rate: 0 };
}

const PAYMENT_MODES: PaymentMode[] = ["CASH", "CREDIT", "ONLINE", "COUNTER"];

// ─────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────

export function NewInvoiceForm({
  parties,
  products,
}: {
  parties: PartyLite[];
  products: ProductLite[];
}) {
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const [partyId, setPartyId] = useState<string>("");
  const [partySearch, setPartySearch] = useState<string>("");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("CASH");
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const [discount, setDiscount] = useState<number>(0);
  const [dueDate, setDueDate] = useState<string>("");  // empty = auto (today, or +30d for credit)
  const [notes, setNotes] = useState<string>("");

  const party = partyId ? parties.find((p) => p.id === partyId) ?? null : null;

  const filteredParties = useMemo(() => {
    const q = partySearch.trim().toLowerCase();
    if (!q) return parties;
    return parties.filter((p) =>
      p.name.toLowerCase().includes(q) ||
      (p.phone ?? "").toLowerCase().includes(q),
    );
  }, [parties, partySearch]);

  // When party changes, refresh rates on every line based on new party type
  function pickParty(id: string) {
    setPartyId(id);
    const newType = parties.find((p) => p.id === id)?.type;
    if (newType) {
      setLines((prev) => prev.map((ln) => {
        if (!ln.productId) return ln;
        const prod = productMap.get(ln.productId);
        if (!prod) return ln;
        return { ...ln, rate: newType === "WHOLESALE" ? prod.wholesalePrice : prod.retailPrice };
      }));
    }
  }

  function updateLine(idx: number, patch: Partial<Line>) {
    setLines((prev) => prev.map((ln, i) => i === idx ? { ...ln, ...patch } : ln));
  }

  // When a product is picked in a line, pick the FIFO batch and the right rate.
  function pickProduct(idx: number, productId: string) {
    const prod = productMap.get(productId);
    if (!prod) {
      updateLine(idx, { productId: "", batchId: "", rate: 0 });
      return;
    }
    const firstBatch = prod.batches[0]; // already sorted oldest-first
    updateLine(idx, {
      productId,
      batchId: firstBatch?.id ?? "",
      rate:    party?.type === "WHOLESALE" ? prod.wholesalePrice : prod.retailPrice,
    });
  }

  function addLine()                 { setLines((p) => [...p, emptyLine()]); }
  function removeLine(idx: number)   { setLines((p) => p.length === 1 ? [emptyLine()] : p.filter((_, i) => i !== idx)); }

  // Totals — mirror server's calculation so the user sees the same total before posting.
  const TAX_RATE_PCT = 0.5; // 236H, same default as COMPANY.withholdingTaxRatePct
  const subtotal  = lines.reduce((s, ln) => s + (Number(ln.qty) || 0) * (Number(ln.rate) || 0), 0);
  const afterDisc = Math.max(0, subtotal - (Number(discount) || 0));
  const taxAmount = Math.round(afterDisc * (TAX_RATE_PCT / 100) * 100) / 100;
  const total     = afterDisc + taxAmount;

  // Per-line validity.
  // A line is EMPTY if nothing is filled in (productId, batchId, qty default of 1, rate 0).
  // Empty lines are ignored on submit and don't show as errors.
  // Any line with partial data is treated as INVALID with a clear message.
  function isEmptyLine(ln: Line): boolean {
    return !ln.productId && !ln.batchId && (!ln.rate || ln.rate === 0);
  }

  const lineIssues = lines.map((ln) => {
    if (isEmptyLine(ln))           return null;
    if (!ln.productId)             return "Pick a product to include this line, or remove it.";
    const prod = productMap.get(ln.productId);
    if (!prod)                     return "Unknown product";
    if (!ln.batchId)               return "No stock available in any batch";
    const batch = prod.batches.find((b) => b.id === ln.batchId);
    if (!batch)                    return "Pick a batch with stock";
    if (ln.qty < 1)                return "Qty must be at least 1";
    if (ln.qty > batch.qtyInStock) return `Only ${batch.qtyInStock} in stock`;
    if (ln.rate < 0)               return "Rate cannot be negative";
    return null;
  });

  const hasAnyLine    = lines.some((ln) => ln.productId && ln.qty > 0);
  const allLinesValid = lineIssues.every((iss) => iss === null);

  // Credit-limit warning (wholesale credit only)
  const creditWarn =
    party && party.type === "WHOLESALE" && paymentMode === "CREDIT" && party.creditLimit > 0
      ? party.balance + total > party.creditLimit
      : false;

  // ─── Submission via plain server-action call ──────────
  //
  // Bypassing useActionState here because its re-render timing was racing
  // with controlled hidden inputs, sending empty values to the server.
  // Plain onSubmit + useTransition is bulletproof: we build the FormData
  // ourselves from current React state and call the server action directly.

  const [error, setError]     = useState<string | null>(null);
  const [pending, startSubmit] = useTransition();

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const items = lines
      .filter((ln) => ln.productId && ln.batchId && ln.qty > 0)
      .map((ln) => ({
        productId: ln.productId,
        batchId:   ln.batchId,
        qty:       Number(ln.qty),
        rate:      Number(ln.rate),
      }));

    const fd = new FormData();
    fd.set("partyId",     partyId);
    fd.set("paymentMode", paymentMode);
    fd.set("discount",    String(discount));
    fd.set("dueDate",     dueDate);
    fd.set("notes",       notes);
    fd.set("items",       JSON.stringify(items));

    startSubmit(async () => {
      const result = await createInvoiceAction({}, fd);
      // On success, the action calls redirect() which navigates away — we
      // never reach this line. If we DO get a result, it means an error
      // was returned (validation or DB).
      if (result?.error) setError(result.error);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="grid lg:grid-cols-[1fr_320px] gap-6">
      {/* ─────── LEFT COLUMN ─────── */}
      <div className="space-y-6">
        {/* Party */}
        <Section title="Party">
          {!party ? (
            <>
              <input
                value={partySearch}
                onChange={(e) => setPartySearch(e.target.value)}
                placeholder="Search party by name or phone…"
                className={inpCls + " mb-3"}
              />
              <div className="max-h-64 overflow-y-auto rounded-lg border border-stone-200 divide-y divide-stone-100">
                {filteredParties.length === 0 && (
                  <div className="px-3 py-6 text-center text-sm text-stone-400">No parties match.</div>
                )}
                {filteredParties.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => pickParty(p.id)}
                    className="w-full text-left px-3 py-2 hover:bg-stone-50 flex items-center justify-between"
                  >
                    <div>
                      <div className="text-sm font-medium text-stone-900">{p.name}</div>
                      <div className="text-xs text-stone-500">
                        {p.route ?? "—"} {p.phone && `· ${p.phone}`}
                      </div>
                    </div>
                    <span className={`text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded
                      ${p.type === "WHOLESALE" ? "bg-brand-100 text-brand-800" : "bg-amber-100 text-amber-800"}`}>
                      {p.type === "WHOLESALE" ? "Wholesale" : "Retail"}
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-stone-900">{party.name}</div>
                <div className="text-xs text-stone-500 mt-0.5">
                  {party.route ?? "—"} {party.phone && `· ${party.phone}`}
                </div>
                <div className="text-xs text-stone-500 mt-1 space-x-3">
                  <span>Type: <strong className="text-stone-700">{party.type}</strong></span>
                  {party.type === "WHOLESALE" && (
                    <>
                      <span>Balance: <strong className="text-stone-700 font-mono">Rs {party.balance.toLocaleString("en-PK")}</strong></span>
                      <span>Credit limit: <strong className="text-stone-700 font-mono">{party.creditLimit > 0 ? `Rs ${party.creditLimit.toLocaleString("en-PK")}` : "—"}</strong></span>
                    </>
                  )}
                </div>
              </div>
              <button type="button" onClick={() => { setPartyId(""); setPartySearch(""); }}
                      className="text-xs text-stone-500 hover:text-stone-800">
                Change
              </button>
            </div>
          )}
        </Section>

        {/* Payment mode */}
        <Section title="Payment mode">
          <div className="flex flex-wrap gap-2">
            {PAYMENT_MODES.map((m) => {
              const active = paymentMode === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPaymentMode(m)}
                  className={`px-3 py-1.5 text-xs font-semibold uppercase tracking-wide rounded-lg border transition
                    ${active ? `${PAYMENT_BADGE[m]} border-transparent ring-2 ring-brand-500`
                             : "bg-white text-stone-600 border-stone-300 hover:border-stone-400"}`}
                >
                  {PAYMENT_LABEL[m]}
                </button>
              );
            })}
          </div>
        </Section>

        {/* Items */}
        <Section title="Items" subtitle="Add products line-by-line. Batch defaults to oldest non-expired with stock.">
          <div className="space-y-2">
            {lines.map((ln, i) => {
              const prod = ln.productId ? productMap.get(ln.productId) : null;
              const issue = lineIssues[i];
              const productMissing = !!issue && !ln.productId;
              return (
                <div key={i} className={`rounded-lg border p-3 bg-white transition
                                         ${issue ? "border-red-300 bg-red-50/40" : "border-stone-200"}`}>
                  <div className="grid grid-cols-12 gap-2 items-end">
                    {/* Product */}
                    <div className="col-span-12 sm:col-span-5">
                      <Label>Product{productMissing && <span className="text-red-600"> *</span>}</Label>
                      <select
                        value={ln.productId}
                        onChange={(e) => pickProduct(i, e.target.value)}
                        className={`${inpCls} w-full
                          ${productMissing ? "border-red-400 focus:border-red-500 focus:ring-red-400" : ""}`}
                      >
                        <option value="">— pick product —</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}
                                  disabled={p.batches.length === 0}>
                            {p.name} ({p.unit})
                            {p.batches.length === 0 ? " — out of stock" : ""}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Batch */}
                    <div className="col-span-12 sm:col-span-3">
                      <Label>Batch</Label>
                      <select
                        value={ln.batchId}
                        onChange={(e) => updateLine(i, { batchId: e.target.value })}
                        disabled={!prod}
                        className={inpCls + " w-full"}
                      >
                        {!prod
                          ? <option value="">—</option>
                          : prod.batches.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.batchNo} · {b.qtyInStock} left · exp {b.expiryDate.slice(0, 10)}
                              </option>
                            ))
                        }
                      </select>
                    </div>

                    {/* Qty */}
                    <div className="col-span-4 sm:col-span-1">
                      <Label>Qty</Label>
                      <input
                        type="number" min={1} step={1}
                        value={ln.qty}
                        onChange={(e) => updateLine(i, { qty: Number(e.target.value) || 0 })}
                        className={inpCls + " w-full font-mono"}
                      />
                    </div>

                    {/* Rate */}
                    <div className="col-span-4 sm:col-span-2">
                      <Label>Rate</Label>
                      <input
                        type="number" min={0} step="0.01"
                        value={ln.rate}
                        onChange={(e) => updateLine(i, { rate: Number(e.target.value) || 0 })}
                        className={inpCls + " w-full font-mono"}
                      />
                    </div>

                    {/* Amount */}
                    <div className="col-span-3 sm:col-span-1 text-right">
                      <Label>Amount</Label>
                      <div className="font-mono text-sm text-stone-900 pt-1.5">
                        {(((Number(ln.qty) || 0) * (Number(ln.rate) || 0)) || 0).toLocaleString("en-PK", { maximumFractionDigits: 2 })}
                      </div>
                    </div>

                    {/* Remove */}
                    <div className="col-span-1 text-right">
                      <button type="button" onClick={() => removeLine(i)}
                              className="text-xs text-red-600 hover:text-red-800 mt-5">
                        ✕
                      </button>
                    </div>
                  </div>
                  {issue && <div className="mt-2 text-xs text-red-600">{issue}</div>}
                </div>
              );
            })}
          </div>

          <button type="button" onClick={addLine}
                  className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:text-brand-900">
            + Add line
          </button>
        </Section>

        {/* Due date + Notes */}
        <Section title="Due date &amp; notes">
          <div className="grid sm:grid-cols-[200px_1fr] gap-4">
            <div>
              <Label>Due date</Label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={inpCls + " w-full"}
              />
              <p className="text-[11px] text-stone-400 mt-1">
                Leave empty for auto: today for cash, +30 days for credit.
              </p>
            </div>
            <div>
              <Label>Notes (optional)</Label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Anything to remember about this invoice…"
                className={inpCls + " w-full"}
              />
            </div>
          </div>
        </Section>
      </div>

      {/* ─────── RIGHT COLUMN — Summary ─────── */}
      <aside className="lg:sticky lg:top-6 space-y-3 h-fit">
        <div className="bg-white rounded-2xl border border-stone-200 p-5">
          <h2 className="text-sm font-semibold text-stone-900 mb-3">Summary</h2>

          <Row label="Subtotal" value={fmtRs(subtotal)} />
          <div className="flex items-center justify-between mt-2 mb-2">
            <Label>Discount</Label>
            <input
              type="number" min={0} step="0.01"
              value={discount}
              onChange={(e) => setDiscount(Number(e.target.value) || 0)}
              className={inpCls + " w-32 font-mono text-right"}
            />
          </div>
          <Row label={`Tax (236H @ ${TAX_RATE_PCT}%)`} value={fmtRs(taxAmount)} />
          <div className="border-t border-stone-200 pt-3 mt-3">
            <Row label="Total" value={fmtRs(total)} big />
          </div>

          {creditWarn && (
            <div className="mt-4 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
              ⚠ This credit sale pushes <strong>{party?.name}</strong> over their credit limit.
              You can still post — the owner accepts responsibility.
            </div>
          )}

          {/* Friendly client-side checklist of what's missing */}
          {(!partyId || !hasAnyLine || !allLinesValid) && (
            <ul className="mt-4 rounded-lg bg-stone-50 border border-stone-200 px-3 py-2 text-xs text-stone-600 space-y-0.5">
              {!partyId    && <li>• Pick a party.</li>}
              {partyId && !hasAnyLine && <li>• Add at least one product line.</li>}
              {!allLinesValid && (
                <li>• Some lines need attention — see the red rows below.</li>
              )}
            </ul>
          )}

          {error && (
            <div className="mt-4 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          {/* Form data is injected by the submitAction wrapper from a state ref —
              this is robust against React's re-render cycle around useActionState. */}

          <div className="mt-4">
            <SubmitBtn
              disabled={!partyId || !hasAnyLine || !allLinesValid}
              pending={pending}
            />
          </div>
          <a href="/sales" className="block text-center text-xs text-stone-500 hover:text-stone-800 mt-3">
            Cancel
          </a>
        </div>

        {party && (
          <div className="bg-white rounded-2xl border border-stone-200 p-5 text-xs text-stone-500 space-y-1">
            <div className="font-semibold text-stone-700 text-sm">{party.name}</div>
            <div>Type: <span className="text-stone-700">{party.type}</span></div>
            {party.type === "WHOLESALE" && (
              <>
                <div>Current balance: <span className="text-stone-700 font-mono">{fmtRs(party.balance)}</span></div>
                <div>Credit limit: <span className="text-stone-700 font-mono">{party.creditLimit > 0 ? fmtRs(party.creditLimit) : "—"}</span></div>
                {paymentMode === "CREDIT" && (
                  <div>After this sale: <span className="text-stone-700 font-mono">{fmtRs(party.balance + total)}</span></div>
                )}
              </>
            )}
          </div>
        )}
      </aside>
    </form>
  );
}

// ── helpers ─────────────────────────────────

function fmtRs(n: number): string {
  return `Rs ${n.toLocaleString("en-PK", {
    minimumFractionDigits: n % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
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

function Label({ children }: { children: React.ReactNode }) {
  return <div className="text-[11px] uppercase tracking-wide text-stone-500 font-semibold mb-0.5">{children}</div>;
}

const inpCls = "rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500";

function SubmitBtn({ disabled, pending }: { disabled: boolean; pending: boolean }) {
  return (
    <button
      type="submit"
      disabled={disabled || pending}
      className="w-full rounded-lg bg-brand-800 px-4 py-2.5 text-sm font-semibold text-white shadow-sm
                 hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
    >
      {pending ? "Posting…" : "Post invoice"}
    </button>
  );
}

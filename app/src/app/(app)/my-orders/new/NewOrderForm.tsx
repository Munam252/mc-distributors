"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import type { PartyType } from "@prisma/client";
import { createOrderAction } from "../../orders/actions";

type PartyLite = {
  id: string; name: string; phone: string | null;
  type: PartyType; route: string | null; region: string | null;
  balance: number; creditLimit: number;
};

type ProductLite = {
  id: string; name: string; unit: string;
  retailPrice: number; wholesalePrice: number;
};

type Line = {
  productId: string;
  qty:       number;
  rate:      number;
};

function emptyLine(): Line {
  return { productId: "", qty: 1, rate: 0 };
}

export function NewOrderForm({
  parties, products, myRoute,
}: {
  parties: PartyLite[];
  products: ProductLite[];
  myRoute: string | null;
}) {
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const [partyId, setPartyId] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const [notes, setNotes] = useState<string>("");

  const party = partyId ? parties.find((p) => p.id === partyId) ?? null : null;

  // Sort parties: my-route first when picker is opened, then everyone else.
  const filteredParties = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = q
      ? parties.filter((p) => p.name.toLowerCase().includes(q) || (p.phone ?? "").includes(q))
      : parties;
    if (!myRoute) return base;
    return [...base].sort((a, b) => {
      const am = a.route === myRoute ? 0 : 1;
      const bm = b.route === myRoute ? 0 : 1;
      if (am !== bm) return am - bm;
      return a.name.localeCompare(b.name);
    });
  }, [parties, search, myRoute]);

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

  function updateLine(i: number, patch: Partial<Line>) {
    setLines((p) => p.map((l, idx) => idx === i ? { ...l, ...patch } : l));
  }
  function pickProduct(i: number, productId: string) {
    const prod = productMap.get(productId);
    if (!prod) { updateLine(i, { productId: "", rate: 0 }); return; }
    updateLine(i, {
      productId,
      rate: party?.type === "WHOLESALE" ? prod.wholesalePrice : prod.retailPrice,
    });
  }
  const addLine    = () => setLines((p) => [...p, emptyLine()]);
  const removeLine = (i: number) => setLines((p) => p.length === 1 ? [emptyLine()] : p.filter((_, idx) => idx !== i));

  const subtotal  = lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.rate) || 0), 0);

  const lineIssues = lines.map((ln) => {
    const empty = !ln.productId && (!ln.rate || ln.rate === 0);
    if (empty)                  return null;
    if (!ln.productId)          return "Pick a product or remove this line.";
    if (ln.qty < 1)             return "Qty must be at least 1.";
    if (ln.rate < 0)            return "Rate cannot be negative.";
    return null;
  });
  const anyLine    = lines.some((l) => l.productId && l.qty > 0);
  const allValid   = lineIssues.every((i) => i === null);
  const canSubmit  = !!partyId && anyLine && allValid;

  const [error, setError]     = useState<string | null>(null);
  const [pending, startSubmit] = useTransition();

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const items = lines
      .filter((l) => l.productId && l.qty > 0)
      .map((l) => ({
        productId: l.productId,
        qty:       Number(l.qty),
        rate:      Number(l.rate),
      }));

    const fd = new FormData();
    fd.set("partyId", partyId);
    fd.set("notes",   notes);
    fd.set("items",   JSON.stringify(items));

    startSubmit(async () => {
      const r = await createOrderAction({}, fd);
      if (r?.error) setError(r.error);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="grid lg:grid-cols-[1fr_300px] gap-6">
      {/* LEFT */}
      <div className="space-y-6">
        {/* Party */}
        <Section title="Party">
          {!party ? (
            <>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={myRoute ? `Search… (route "${myRoute}" first)` : "Search by name or phone…"}
                className={inpCls + " mb-3"}
              />
              <div className="max-h-64 overflow-y-auto rounded-lg border border-stone-200 divide-y divide-stone-100">
                {filteredParties.length === 0 && (
                  <div className="px-3 py-6 text-center text-sm text-stone-400">No parties match.</div>
                )}
                {filteredParties.map((p) => {
                  const onMyRoute = !!myRoute && p.route === myRoute;
                  return (
                    <button
                      type="button" key={p.id} onClick={() => pickParty(p.id)}
                      className="w-full text-left px-3 py-2 hover:bg-stone-50 flex items-center justify-between"
                    >
                      <div>
                        <div className="text-sm font-medium text-stone-900">
                          {p.name}
                          {onMyRoute && <span className="ml-2 text-[10px] uppercase tracking-wide text-brand-700 bg-brand-50 px-1.5 py-0.5 rounded">my route</span>}
                        </div>
                        <div className="text-xs text-stone-500">{p.route ?? "—"}{p.phone && ` · ${p.phone}`}</div>
                      </div>
                      <span className={`text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded
                        ${p.type === "WHOLESALE" ? "bg-brand-100 text-brand-800" : "bg-amber-100 text-amber-800"}`}>
                        {p.type === "WHOLESALE" ? "Wholesale" : "Retail"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-stone-900">{party.name}</div>
                <div className="text-xs text-stone-500 mt-0.5">{party.route ?? "—"}{party.phone && ` · ${party.phone}`}</div>
                <div className="text-xs text-stone-500 mt-1 space-x-3">
                  <span>Type: <strong className="text-stone-700">{party.type}</strong></span>
                  {party.type === "WHOLESALE" && (
                    <span>Balance: <strong className="text-stone-700 font-mono">Rs {party.balance.toLocaleString("en-PK")}</strong></span>
                  )}
                </div>
              </div>
              <button type="button" onClick={() => { setPartyId(""); setSearch(""); }}
                      className="text-xs text-stone-500 hover:text-stone-800">Change</button>
            </div>
          )}
        </Section>

        {/* Items */}
        <Section title="Items" subtitle="No batch selection here — the warehouse picks batches at dispatch.">
          <div className="space-y-2">
            {lines.map((ln, i) => {
              const issue = lineIssues[i];
              const lineTotal = (Number(ln.qty) || 0) * (Number(ln.rate) || 0);
              return (
                <div key={i} className={`rounded-lg border p-3 bg-white transition
                                         ${issue ? "border-red-300 bg-red-50/40" : "border-stone-200"}`}>
                  <div className="grid grid-cols-12 gap-2 items-end">
                    <div className="col-span-12 sm:col-span-6">
                      <Label>Product</Label>
                      <select
                        value={ln.productId}
                        onChange={(e) => pickProduct(i, e.target.value)}
                        className={inpCls + " w-full"}
                      >
                        <option value="">— pick product —</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>{p.name} ({p.unit})</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-4 sm:col-span-2">
                      <Label>Qty</Label>
                      <input type="number" min={1} step={1} value={ln.qty}
                             onChange={(e) => updateLine(i, { qty: Number(e.target.value) || 0 })}
                             className={inpCls + " w-full font-mono"} />
                    </div>
                    <div className="col-span-4 sm:col-span-2">
                      <Label>Rate</Label>
                      <input type="number" min={0} step="0.01" value={ln.rate}
                             onChange={(e) => updateLine(i, { rate: Number(e.target.value) || 0 })}
                             className={inpCls + " w-full font-mono"} />
                    </div>
                    <div className="col-span-3 sm:col-span-1 text-right">
                      <Label>Amount</Label>
                      <div className="font-mono text-sm text-stone-900 pt-1.5">
                        {lineTotal ? lineTotal.toLocaleString("en-PK", { maximumFractionDigits: 2 }) : "—"}
                      </div>
                    </div>
                    <div className="col-span-1 text-right">
                      <button type="button" onClick={() => removeLine(i)}
                              className="text-xs text-red-600 hover:text-red-800 mt-5">✕</button>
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

        {/* Notes */}
        <Section title="Notes (optional)">
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)}
                    placeholder="Anything the warehouse should know — delivery instructions, party preferences…"
                    className={inpCls + " w-full"} />
        </Section>
      </div>

      {/* RIGHT — Summary */}
      <aside className="lg:sticky lg:top-6 space-y-3 h-fit">
        <div className="bg-white rounded-2xl border border-stone-200 p-5">
          <h2 className="text-sm font-semibold text-stone-900 mb-3">Order summary</h2>
          <div className="flex items-baseline justify-between">
            <span className="text-xs uppercase tracking-wide text-stone-500 font-semibold">Indicative total</span>
            <span className="font-mono text-lg text-brand-800 font-bold">
              Rs {subtotal.toLocaleString("en-PK", { maximumFractionDigits: 2 })}
            </span>
          </div>
          <p className="text-[11px] text-stone-400 mt-1">
            Final total (with tax, possible discount) is computed at dispatch.
          </p>

          {!canSubmit && (
            <ul className="mt-4 rounded-lg bg-stone-50 border border-stone-200 px-3 py-2 text-xs text-stone-600 space-y-0.5">
              {!partyId && <li>• Pick a party.</li>}
              {partyId && !anyLine && <li>• Add at least one product line.</li>}
              {!allValid && <li>• See the red rows below.</li>}
            </ul>
          )}
          {error && (
            <div className="mt-4 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <button type="submit" disabled={!canSubmit || pending}
                  className="mt-4 w-full rounded-lg bg-brand-800 px-4 py-2.5 text-sm font-semibold text-white shadow-sm
                             hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed transition">
            {pending ? "Booking…" : "Book order"}
          </button>
          <a href="/my-orders" className="block text-center text-xs text-stone-500 hover:text-stone-800 mt-3">Cancel</a>
        </div>
      </aside>
    </form>
  );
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

const inpCls = "rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500";

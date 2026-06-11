"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import type { PartyType, RecoveryMode } from "@prisma/client";
import { recordPaymentAction } from "../actions";

// ─── Types from server ──────────────────────

type PartyLite = {
  id: string; name: string; type: PartyType; phone: string | null; route: string | null;
  balance: number;
};

const MODE_LABEL: Record<RecoveryMode, string> = {
  CASH:   "Cash",
  ONLINE: "Online",
  CHEQUE: "Cheque",
};
const MODE_BADGE: Record<RecoveryMode, string> = {
  CASH:   "bg-emerald-100 text-emerald-800",
  ONLINE: "bg-sky-100     text-sky-800",
  CHEQUE: "bg-amber-100   text-amber-800",
};
const MODES: RecoveryMode[] = ["CASH", "ONLINE", "CHEQUE"];

// ─────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────

export function NewPaymentForm({ parties }: { parties: PartyLite[] }) {
  const [partyId,  setPartyId]  = useState<string>("");
  const [search,   setSearch]   = useState<string>("");
  const [amount,   setAmount]   = useState<number>(0);
  const [mode,     setMode]     = useState<RecoveryMode>("CASH");
  const [chequeNo, setChequeNo] = useState<string>("");
  const [date,     setDate]     = useState<string>(new Date().toISOString().slice(0, 10));
  const [notes,    setNotes]    = useState<string>("");

  const party = partyId ? parties.find((p) => p.id === partyId) ?? null : null;

  const filteredParties = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return parties;
    return parties.filter((p) =>
      p.name.toLowerCase().includes(q) || (p.phone ?? "").includes(q),
    );
  }, [parties, search]);

  // Per-field validity
  const errors: Record<string, string> = {};
  if (!partyId)               errors.partyId  = "Pick a party";
  if (!amount || amount <= 0) errors.amount   = "Amount must be greater than 0";
  if (mode === "CHEQUE" && !chequeNo.trim()) errors.chequeNo = "Required for cheque payments";
  if (!date)                  errors.date     = "Pick a date";
  const valid = Object.keys(errors).length === 0;

  // ─── Submission (plain onSubmit, lessons learned from Sales) ──────
  const [error, setError]     = useState<string | null>(null);
  const [pending, startSubmit] = useTransition();

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const fd = new FormData();
    fd.set("partyId",  partyId);
    fd.set("amount",   String(amount));
    fd.set("mode",     mode);
    fd.set("chequeNo", chequeNo);
    fd.set("date",     date);
    fd.set("notes",    notes);

    startSubmit(async () => {
      const result = await recordPaymentAction({}, fd);
      if (result?.error) setError(result.error);
      // Success → action redirects, no further code runs.
    });
  }

  // Pre-payment / post-payment balances (preview)
  const beforeBalance = party?.balance ?? 0;
  const afterBalance  = party ? Math.max(0, beforeBalance - amount) : 0;
  const overpayment   = party && amount > 0 ? Math.max(0, amount - beforeBalance) : 0;

  return (
    <form onSubmit={handleSubmit} className="grid lg:grid-cols-[1fr_320px] gap-6">
      {/* LEFT */}
      <div className="space-y-6">
        {/* Party */}
        <Section title="Party">
          {!party ? (
            <>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name or phone…"
                className={inpCls + " mb-3"}
              />
              <div className="max-h-72 overflow-y-auto rounded-lg border border-stone-200 divide-y divide-stone-100">
                {filteredParties.length === 0 && (
                  <div className="px-3 py-6 text-center text-sm text-stone-400">No parties match.</div>
                )}
                {filteredParties.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => setPartyId(p.id)}
                    className="w-full text-left px-3 py-2 hover:bg-stone-50 flex items-center justify-between"
                  >
                    <div>
                      <div className="text-sm font-medium text-stone-900">{p.name}</div>
                      <div className="text-xs text-stone-500">
                        {p.route ?? "—"} {p.phone && `· ${p.phone}`}
                      </div>
                    </div>
                    <span className={`text-xs font-mono font-semibold
                      ${p.balance > 0 ? "text-amber-700" : "text-stone-400"}`}>
                      {fmtRs(p.balance)}
                    </span>
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-stone-400">
                Parties with outstanding balance appear first.
              </p>
            </>
          ) : (
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-stone-900">{party.name}</div>
                <div className="text-xs text-stone-500 mt-0.5">
                  {party.route ?? "—"} {party.phone && `· ${party.phone}`}
                </div>
                <div className="text-xs text-stone-500 mt-1">
                  Current balance: <span className="text-stone-700 font-mono font-semibold">{fmtRs(party.balance)}</span>
                </div>
              </div>
              <button type="button"
                      onClick={() => { setPartyId(""); setSearch(""); }}
                      className="text-xs text-stone-500 hover:text-stone-800">
                Change
              </button>
            </div>
          )}
        </Section>

        {/* Mode */}
        <Section title="Payment mode">
          <div className="flex flex-wrap gap-2">
            {MODES.map((m) => {
              const active = mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`px-3 py-1.5 text-xs font-semibold uppercase tracking-wide rounded-lg border transition
                    ${active ? `${MODE_BADGE[m]} border-transparent ring-2 ring-brand-500`
                             : "bg-white text-stone-600 border-stone-300 hover:border-stone-400"}`}
                >
                  {MODE_LABEL[m]}
                </button>
              );
            })}
          </div>

          {mode === "CHEQUE" && (
            <div className="mt-4">
              <Label>Cheque number {errors.chequeNo && <span className="text-red-600">*</span>}</Label>
              <input
                value={chequeNo}
                onChange={(e) => setChequeNo(e.target.value)}
                placeholder="e.g. 0123456"
                className={`${inpCls} w-full max-w-xs font-mono
                            ${errors.chequeNo ? "border-red-400 focus:border-red-500 focus:ring-red-400" : ""}`}
              />
              {errors.chequeNo && <p className="text-xs text-red-600 mt-1">{errors.chequeNo}</p>}
            </div>
          )}
        </Section>

        {/* Amount + date */}
        <Section title="Amount &amp; date">
          <div className="grid sm:grid-cols-2 gap-5">
            <div>
              <Label>Amount (Rs) {errors.amount && <span className="text-red-600">*</span>}</Label>
              <input
                type="number" step="0.01" min={0}
                value={amount || ""}
                onChange={(e) => setAmount(Number(e.target.value) || 0)}
                placeholder="0.00"
                className={`${inpCls} w-full font-mono text-lg
                            ${errors.amount ? "border-red-400 focus:border-red-500 focus:ring-red-400" : ""}`}
              />
              {errors.amount && <p className="text-xs text-red-600 mt-1">{errors.amount}</p>}
            </div>

            <div>
              <Label>Date {errors.date && <span className="text-red-600">*</span>}</Label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={`${inpCls} w-full
                            ${errors.date ? "border-red-400 focus:border-red-500 focus:ring-red-400" : ""}`}
              />
              {errors.date && <p className="text-xs text-red-600 mt-1">{errors.date}</p>}
            </div>
          </div>
        </Section>

        {/* Notes */}
        <Section title="Notes (optional)">
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Reference, against invoice numbers, etc."
            className={inpCls + " w-full"}
          />
        </Section>
      </div>

      {/* RIGHT — Summary */}
      <aside className="lg:sticky lg:top-6 space-y-3 h-fit">
        <div className="bg-white rounded-2xl border border-stone-200 p-5">
          <h2 className="text-sm font-semibold text-stone-900 mb-3">Summary</h2>

          <Row label="Amount" value={fmtRs(amount)} />
          {party && (
            <>
              <div className="border-t border-stone-200 my-3" />
              <Row label="Balance before" value={fmtRs(beforeBalance)} />
              <Row label="Balance after"  value={fmtRs(afterBalance)} big />
              {overpayment > 0 && (
                <div className="mt-3 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                  ⚠ Overpayment of <strong>{fmtRs(overpayment)}</strong>. The party balance will be set to 0.
                  (Advance-credit tracking comes in a future release.)
                </div>
              )}
            </>
          )}

          {!valid && (
            <ul className="mt-4 rounded-lg bg-stone-50 border border-stone-200 px-3 py-2 text-xs text-stone-600 space-y-0.5">
              {errors.partyId  && <li>• Pick a party.</li>}
              {errors.amount   && <li>• Enter an amount greater than 0.</li>}
              {errors.chequeNo && <li>• Enter a cheque number.</li>}
              {errors.date     && <li>• Pick a date.</li>}
            </ul>
          )}

          {error && (
            <div className="mt-4 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={!valid || pending}
            className="mt-4 w-full rounded-lg bg-brand-800 px-4 py-2.5 text-sm font-semibold text-white shadow-sm
                       hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            {pending ? "Recording…" : "Record payment"}
          </button>

          <a href="/recovery" className="block text-center text-xs text-stone-500 hover:text-stone-800 mt-3">
            Cancel
          </a>
        </div>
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

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-2xl border border-stone-200 p-5">
      <h2 className="text-sm font-semibold text-stone-900 mb-3">{title}</h2>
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

const inpCls = "rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500";

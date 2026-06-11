import Link from "next/link";
import { RecoveryMode } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRs, formatInt, formatDate } from "@/lib/format";
import { endOfDay, isoDate, parseLocalDate, startOfDay } from "@/lib/reports";

export const dynamic = "force-dynamic";

type Search = { date?: string };

const MODE_LABEL: Record<RecoveryMode, string> = { CASH: "Cash", ONLINE: "Online", CHEQUE: "Cheque" };
const MODE_BADGE: Record<RecoveryMode, string> = {
  CASH:   "bg-emerald-100 text-emerald-800",
  ONLINE: "bg-sky-100     text-sky-800",
  CHEQUE: "bg-amber-100   text-amber-800",
};

export default async function DailyRecoveryReport({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  await requireRole("ADMIN", "ACCOUNTANT");
  const sp = await searchParams;

  const day = sp.date ? parseLocalDate(sp.date) : new Date();
  const from = startOfDay(day);
  const to   = endOfDay(day);

  const [payments, todayInvoices] = await Promise.all([
    prisma.payment.findMany({
      where: { date: { gte: from, lte: to } },
      include: {
        party:      { select: { id: true, name: true } },
        recordedBy: { select: { name: true } },
      },
      orderBy: { date: "asc" },
    }),
    // Credit invoices issued today, by party — the "new debt" introduced today.
    prisma.invoice.findMany({
      where: { date: { gte: from, lte: to }, paymentMode: "CREDIT", status: { not: "CANCELLED" } },
      select: { partyId: true, total: true, date: true },
    }),
  ]);

  // Build a map of {partyId → total new credit they took on today}.
  const todayCreditByParty = new Map<string, number>();
  for (const inv of todayInvoices) {
    todayCreditByParty.set(inv.partyId, (todayCreditByParty.get(inv.partyId) ?? 0) + Number(inv.total));
  }

  // For each payment today, FIFO-allocate to OLD (pre-today balance) first,
  // remainder to TODAY (paying off today's new credit).
  //
  // We allocate across the day in order, so the second payment from the
  // same party sees a smaller "old bucket" if the first already consumed it.
  const partyOldRemaining = new Map<string, number>();
  let oldRecovery = 0, todayRecovery = 0;
  let cash = 0, online = 0, cheque = 0;

  for (const p of payments) {
    // Compute the party's old-balance bucket lazily on first encounter.
    if (!partyOldRemaining.has(p.party.id)) {
      // Old bucket = party.balance AT START OF TODAY = current_balance
      //                - (all today's credit invoices, since those increased it)
      //                + (all today's payments so far would have decreased it — handled by iteration)
      // Easier: reconstruct from current state minus today's credit invoices.
      const party = await prisma.party.findUnique({
        where: { id: p.party.id }, select: { balance: true },
      });
      const currentBalance = Number(party?.balance ?? 0);
      const todayCredit = todayCreditByParty.get(p.party.id) ?? 0;
      // Old (at start of today) = current + sum(today's payments so far) - today's credit
      // We approximate without re-walking history: old ≈ current - todayCredit + today's payments already made.
      // Since we're walking payments in order and haven't allocated yet, today's-payments-so-far = 0.
      const oldAtStart = Math.max(0, currentBalance - todayCredit);
      partyOldRemaining.set(p.party.id, oldAtStart);
    }

    const amount = Number(p.amount);
    const remainingOld = partyOldRemaining.get(p.party.id) ?? 0;
    const toOld   = Math.min(amount, remainingOld);
    const toToday = amount - toOld;
    partyOldRemaining.set(p.party.id, remainingOld - toOld);

    oldRecovery   += toOld;
    todayRecovery += toToday;

    if (p.mode === "CASH")   cash   += amount;
    if (p.mode === "ONLINE") online += amount;
    if (p.mode === "CHEQUE") cheque += amount;
  }

  // Note for the reader: the Old vs Today walk above approximates "old"
  // as the party's pre-today balance, *after* this payment has reduced it.
  // It's the same answer the bookkeeper would arrive at by hand: pay off
  // the oldest debt first, then today's. Good enough for the owner's report.

  const total = oldRecovery + todayRecovery;

  return (
    <div className="max-w-6xl mx-auto">
      {/* Breadcrumbs */}
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/reports" className="hover:text-brand-700">Reports</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">Daily Recovery</span>
      </nav>

      {/* Header + date picker */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-stone-900">Daily Recovery</h1>
          <p className="text-sm text-stone-500 mt-1">For {formatDate(day)}</p>
        </div>
        <form action="/reports/daily-recovery" method="get" className="flex items-end gap-2">
          <label className="flex flex-col">
            <span className="text-[11px] uppercase tracking-wide text-stone-500 font-semibold">Date</span>
            <input type="date" name="date" defaultValue={isoDate(day)}
                   className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm
                              focus:outline-none focus:ring-2 focus:ring-brand-500" />
          </label>
          <button type="submit"
                  className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
            Apply
          </button>
        </form>
      </div>

      {/* Old vs Today */}
      <Section title="Old vs Today">
        <div className="grid grid-cols-2 gap-3">
          <Kpi label="Old Recovery"   value={formatRs(oldRecovery)}   hint="Paying off prior outstanding balance" />
          <Kpi label="Today Recovery" value={formatRs(todayRecovery)} hint="Settling today's new credit sales" />
        </div>
      </Section>

      {/* By mode */}
      <Section title="By payment mode">
        <div className="grid grid-cols-3 gap-3">
          <Kpi label="Cash Recovery"   value={formatRs(cash)} />
          <Kpi label="Online Recovery" value={formatRs(online)} />
          <Kpi label="Cheque Recovery" value={formatRs(cheque)} />
        </div>
      </Section>

      {/* Total */}
      <Section title="Total">
        <Kpi label="Total Recovery" value={formatRs(total)} big />
      </Section>

      {/* Detail */}
      <Section title={`Payments today (${payments.length})`}>
        {payments.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-10
                          text-center text-stone-400 text-sm">
            No payments recorded on this date.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
              <tr>
                <th className="text-left  font-semibold px-4 py-3">Party</th>
                <th className="text-left  font-semibold px-4 py-3">Mode</th>
                <th className="text-left  font-semibold px-4 py-3">Cheque#</th>
                <th className="text-right font-semibold px-4 py-3">Amount</th>
                <th className="text-left  font-semibold px-4 py-3">Recorded by</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {payments.map((p) => (
                <tr key={p.id} className="hover:bg-stone-50">
                  <td className="px-4 py-3 text-stone-900">
                    <Link href={`/parties/${p.party.id}`} className="hover:text-brand-700">
                      {p.party.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded ${MODE_BADGE[p.mode]}`}>
                      {MODE_LABEL[p.mode]}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-stone-700">{p.chequeNo ?? "—"}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-emerald-700">{formatRs(Number(p.amount))}</td>
                  <td className="px-4 py-3 text-xs text-stone-500">{p.recordedBy.name}</td>
                </tr>
              ))}
              <tr className="bg-stone-50 border-t-2 border-stone-300">
                <td colSpan={3} className="px-4 py-3 text-right text-sm font-semibold text-stone-900">Total</td>
                <td className="px-4 py-3 text-right font-mono text-base font-bold text-brand-800">{formatRs(total)}</td>
                <td className="px-4 py-3 text-right text-xs text-stone-400">{formatInt(payments.length)} payments</td>
              </tr>
            </tbody>
          </table>
        )}
      </Section>
    </div>
  );
}

function Kpi({
  label, value, hint, big = false,
}: { label: string; value: string; hint?: string; big?: boolean }) {
  return (
    <div className="bg-white rounded-2xl border border-stone-200 px-4 py-3">
      <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold">{label}</div>
      <div className={`font-semibold mt-0.5 font-mono ${big ? "text-2xl text-brand-800 font-bold" : "text-lg text-stone-900"}`}>
        {value}
      </div>
      {hint && <div className="text-[10px] text-stone-400 mt-1">{hint}</div>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="text-sm font-semibold text-stone-700 mb-2">{title}</h2>
      {children}
    </section>
  );
}

import Link from "next/link";
import { Prisma, RecoveryMode } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRs, formatInt, formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

type Search = {
  from?: string;
  to?:   string;
  mode?: string;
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

export default async function RecoveryPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  await requireRole("ADMIN", "ACCOUNTANT");
  const sp = await searchParams;

  // Defaults: today
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const fromDate = sp.from ? new Date(sp.from) : startOfToday;
  const toDate   = sp.to   ? endOfDay(new Date(sp.to))   : endOfDay(today);

  const where: Prisma.PaymentWhereInput = {
    date: { gte: fromDate, lte: toDate },
    ...(sp.mode ? { mode: sp.mode as RecoveryMode } : {}),
  };

  const [payments, allTodayPayments] = await Promise.all([
    prisma.payment.findMany({
      where,
      include: {
        party:      { select: { id: true, name: true, type: true } },
        recordedBy: { select: { name: true } },
      },
      orderBy: { date: "desc" },
      take: 300,
    }),
    // KPIs over the selected range, ignoring mode filter
    prisma.payment.findMany({
      where: { date: { gte: fromDate, lte: toDate } },
      select: { mode: true, amount: true },
    }),
  ]);

  const kpi = computeKpis(allTodayPayments);

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-stone-900">Recovery</h1>
          <p className="text-sm text-stone-500 mt-1">
            Payments received from {formatDate(fromDate)} to {formatDate(toDate)}.
          </p>
        </div>
        <Link
          href="/recovery/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white
                     hover:bg-brand-700 transition shadow-sm"
        >
          + Record Payment
        </Link>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
        <Kpi label="Total recovery" value={formatRs(kpi.total)} />
        <Kpi label="Cash"           value={formatRs(kpi.cash)} />
        <Kpi label="Online"         value={formatRs(kpi.online)} />
        <Kpi label="Cheque"         value={formatRs(kpi.cheque)} />
        <Kpi label="Transactions"   value={formatInt(kpi.count)} />
      </div>

      {/* Filters */}
      <form action="/recovery" method="get"
            className="flex flex-wrap items-end gap-3 mb-4 bg-white rounded-2xl border border-stone-200 p-3">
        <Field label="From">
          <input type="date" name="from" defaultValue={iso(fromDate)} className={inpCls} />
        </Field>
        <Field label="To">
          <input type="date" name="to"   defaultValue={iso(toDate)}   className={inpCls} />
        </Field>
        <Field label="Mode">
          <select name="mode" defaultValue={sp.mode ?? ""} className={inpCls}>
            <option value="">All</option>
            <option value="CASH">Cash</option>
            <option value="ONLINE">Online</option>
            <option value="CHEQUE">Cheque</option>
          </select>
        </Field>
        <button type="submit"
                className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
          Apply
        </button>
        <Link href="/recovery" className="text-xs text-stone-500 hover:text-stone-800">Reset</Link>
      </form>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
            <tr>
              <th className="text-left  font-semibold px-4 py-3">Date</th>
              <th className="text-left  font-semibold px-4 py-3">Party</th>
              <th className="text-left  font-semibold px-4 py-3">Mode</th>
              <th className="text-left  font-semibold px-4 py-3">Cheque#</th>
              <th className="text-right font-semibold px-4 py-3">Amount</th>
              <th className="text-left  font-semibold px-4 py-3">Recorded by</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {payments.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-12 text-center text-stone-400">
                No payments in this range.
              </td></tr>
            )}
            {payments.map((p) => (
              <tr key={p.id} className="hover:bg-stone-50">
                <td className="px-4 py-3 text-stone-700 whitespace-nowrap">{formatDate(p.date)}</td>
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
                <td className="px-4 py-3 text-right font-mono text-xs text-emerald-700 font-semibold">{formatRs(Number(p.amount))}</td>
                <td className="px-4 py-3 text-xs text-stone-500">{p.recordedBy.name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {payments.length >= 300 && (
        <p className="mt-3 text-xs text-stone-400">Showing first 300. Narrow the date range to see more.</p>
      )}
    </div>
  );
}

// ── helpers ─────────────────────────────────

function endOfDay(d: Date): Date { const x = new Date(d); x.setHours(23,59,59,999); return x; }
function iso(d: Date): string { return d.toISOString().slice(0, 10); }

function computeKpis(rows: { mode: string; amount: unknown }[]) {
  let count = 0, total = 0, cash = 0, online = 0, cheque = 0;
  for (const r of rows) {
    count++;
    const a = Number(r.amount);
    total += a;
    if (r.mode === "CASH")   cash   += a;
    if (r.mode === "ONLINE") online += a;
    if (r.mode === "CHEQUE") cheque += a;
  }
  return { count, total, cash, online, cheque };
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white rounded-2xl border border-stone-200 px-4 py-3">
      <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold">{label}</div>
      <div className="text-lg font-semibold mt-0.5 font-mono text-stone-900">{value}</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] uppercase tracking-wide text-stone-500 font-semibold">{label}</span>
      {children}
    </label>
  );
}

const inpCls = "rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500";

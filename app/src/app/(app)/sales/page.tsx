import Link from "next/link";
import { PartyType, Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRs, formatInt, formatDate } from "@/lib/format";
import { PAYMENT_BADGE, PAYMENT_LABEL, STATUS_BADGE, STATUS_LABEL } from "@/lib/sales";

export const dynamic = "force-dynamic";

type Search = {
  q?:        string;
  from?:     string;     // YYYY-MM-DD
  to?:       string;
  type?:     string;     // RETAIL / WHOLESALE
  payment?:  string;     // CASH / CREDIT / ONLINE / COUNTER
  status?:   string;
};

export default async function SalesPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  await requireRole("ADMIN", "ACCOUNTANT");
  const sp = await searchParams;

  // Defaults: this month
  const today = new Date();
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const fromDate = sp.from ? new Date(sp.from) : monthStart;
  const toDate   = sp.to   ? endOfDay(new Date(sp.to))   : endOfDay(today);

  const where: Prisma.InvoiceWhereInput = {
    date: { gte: fromDate, lte: toDate },
    ...(sp.q       ? { invoiceNo: { contains: sp.q, mode: "insensitive" } } : {}),
    ...(sp.type    && (sp.type === "RETAIL" || sp.type === "WHOLESALE")
                   ? { type: sp.type as PartyType }                          : {}),
    ...(sp.payment ? { paymentMode: sp.payment as Prisma.InvoiceWhereInput["paymentMode"] } : {}),
    ...(sp.status  ? { status:      sp.status  as Prisma.InvoiceWhereInput["status"] }      : {}),
  };

  const [invoices, kpis] = await Promise.all([
    prisma.invoice.findMany({
      where,
      include: { party: { select: { name: true, type: true } } },
      orderBy: { date: "desc" },
      take: 300,
    }),
    // KPIs over the same date range, irrespective of other filters
    prisma.invoice.findMany({
      where: { date: { gte: fromDate, lte: toDate } },
      select: { type: true, paymentMode: true, total: true, status: true },
    }),
  ]);

  const kpi = computeKpis(kpis);

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-stone-900">Sales</h1>
          <p className="text-sm text-stone-500 mt-1">
            Invoices from {formatDate(fromDate)} to {formatDate(toDate)}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/sales/reports"
            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium
                       text-stone-700 hover:bg-stone-50 transition"
          >
            📊 Reports
          </Link>
          <Link
            href="/sales/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white
                       hover:bg-brand-700 transition shadow-sm"
          >
            + New Invoice
          </Link>
        </div>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
        <Kpi label="Invoices"        value={formatInt(kpi.count)} />
        <Kpi label="Total sales"     value={formatRs(kpi.total)} />
        <Kpi label="Retail sales"    value={formatRs(kpi.retail)} />
        <Kpi label="Wholesale sales" value={formatRs(kpi.wholesale)} />
        <Kpi label="Credit sales"    value={formatRs(kpi.credit)}    accent={kpi.credit > 0 ? "warn" : "default"} />
      </div>

      {/* Filters */}
      <form action="/sales" method="get"
            className="flex flex-wrap items-end gap-3 mb-4 bg-white rounded-2xl border border-stone-200 p-3">
        <Field label="From">
          <input type="date" name="from" defaultValue={iso(fromDate)} className={inpCls} />
        </Field>
        <Field label="To">
          <input type="date" name="to"   defaultValue={iso(toDate)}   className={inpCls} />
        </Field>
        <Field label="Type">
          <select name="type" defaultValue={sp.type ?? ""} className={inpCls}>
            <option value="">All</option>
            <option value="RETAIL">Retail</option>
            <option value="WHOLESALE">Wholesale</option>
          </select>
        </Field>
        <Field label="Payment">
          <select name="payment" defaultValue={sp.payment ?? ""} className={inpCls}>
            <option value="">All</option>
            <option value="CASH">Cash</option>
            <option value="CREDIT">Credit</option>
            <option value="ONLINE">Online</option>
            <option value="COUNTER">Counter</option>
          </select>
        </Field>
        <Field label="Status">
          <select name="status" defaultValue={sp.status ?? ""} className={inpCls}>
            <option value="">All</option>
            <option value="POSTED">Posted</option>
            <option value="RETURNED">Returned</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </Field>
        <Field label="Invoice no">
          <input name="q" defaultValue={sp.q ?? ""} placeholder="INV-2026-…" className={inpCls + " w-40"} />
        </Field>
        <button type="submit"
                className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
          Apply
        </button>
        <Link href="/sales" className="text-xs text-stone-500 hover:text-stone-800">Reset</Link>
      </form>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
            <tr>
              <th className="text-left  font-semibold px-4 py-3">Invoice</th>
              <th className="text-left  font-semibold px-4 py-3">Date</th>
              <th className="text-left  font-semibold px-4 py-3">Party</th>
              <th className="text-left  font-semibold px-4 py-3">Type</th>
              <th className="text-left  font-semibold px-4 py-3">Payment</th>
              <th className="text-right font-semibold px-4 py-3">Total</th>
              <th className="text-left  font-semibold px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {invoices.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-12 text-center text-stone-400">
                No invoices in this range.
              </td></tr>
            )}
            {invoices.map((inv) => (
              <tr key={inv.id} className="hover:bg-stone-50">
                <td className="px-4 py-3">
                  <Link href={`/sales/${inv.id}`} className="font-mono text-xs font-medium text-stone-900 hover:text-brand-700">
                    {inv.invoiceNo}
                  </Link>
                </td>
                <td className="px-4 py-3 text-stone-700">{formatDate(inv.date)}</td>
                <td className="px-4 py-3 text-stone-900">{inv.party.name}</td>
                <td className="px-4 py-3">
                  <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded
                    ${inv.type === "WHOLESALE" ? "bg-brand-100 text-brand-800" : "bg-amber-100 text-amber-800"}`}>
                    {inv.type === "WHOLESALE" ? "Wholesale" : "Retail"}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded ${PAYMENT_BADGE[inv.paymentMode]}`}>
                    {PAYMENT_LABEL[inv.paymentMode]}
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs text-stone-900 font-semibold">
                  {formatRs(Number(inv.total))}
                </td>
                <td className="px-4 py-3">
                  <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded ${STATUS_BADGE[inv.status]}`}>
                    {STATUS_LABEL[inv.status]}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {invoices.length >= 300 && (
        <p className="mt-3 text-xs text-stone-400">Showing first 300. Narrow the date range to see more.</p>
      )}
    </div>
  );
}

// ── helpers ─────────────────────────────────

function endOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function computeKpis(rows: { type: string; paymentMode: string; total: unknown; status: string }[]) {
  let count = 0, total = 0, retail = 0, wholesale = 0, credit = 0;
  for (const r of rows) {
    if (r.status === "CANCELLED") continue;
    count++;
    const t = Number(r.total);
    total += t;
    if (r.type === "RETAIL")    retail    += t;
    if (r.type === "WHOLESALE") wholesale += t;
    if (r.paymentMode === "CREDIT") credit += t;
  }
  return { count, total, retail, wholesale, credit };
}

function Kpi({
  label, value, accent = "default",
}: { label: string; value: string; accent?: "default" | "warn" }) {
  const tone = accent === "warn" ? "text-amber-700" : "text-stone-900";
  return (
    <div className="bg-white rounded-2xl border border-stone-200 px-4 py-3">
      <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold">{label}</div>
      <div className={`text-lg font-semibold mt-0.5 font-mono ${tone}`}>{value}</div>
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

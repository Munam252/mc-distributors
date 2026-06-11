import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRs, formatInt, formatDate } from "@/lib/format";
import { endOfDay, isoDate, parseLocalDate, startOfDay } from "@/lib/reports";
import { PAYMENT_BADGE, PAYMENT_LABEL } from "@/lib/sales";

export const dynamic = "force-dynamic";

type Search = { date?: string };

export default async function DailySalesReport({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  await requireRole("ADMIN", "ACCOUNTANT");
  const sp = await searchParams;

  const day = sp.date ? parseLocalDate(sp.date) : new Date();
  const from = startOfDay(day);
  const to   = endOfDay(day);

  const [invoices, returns] = await Promise.all([
    prisma.invoice.findMany({
      where: { date: { gte: from, lte: to }, status: { not: "CANCELLED" } },
      include: { party: { select: { name: true } } },
      orderBy: { date: "asc" },
    }),
    prisma.salesReturn.findMany({
      where: { date: { gte: from, lte: to } },
      select: { total: true },
    }),
  ]);

  // Roll up KPIs exactly per CLAUDE.md report 4 lines.
  let retail = 0, wholesale = 0;
  let cash = 0, credit = 0, online = 0, counter = 0;
  for (const inv of invoices) {
    const total = Number(inv.total);
    if (inv.type === "RETAIL")     retail    += total;
    if (inv.type === "WHOLESALE")  wholesale += total;
    if (inv.paymentMode === "CASH")    cash    += total;
    if (inv.paymentMode === "CREDIT")  credit  += total;
    if (inv.paymentMode === "ONLINE")  online  += total;
    if (inv.paymentMode === "COUNTER") counter += total;
  }

  // Sales returns dated today.
  const salesReturn = returns.reduce((s, r) => s + Number(r.total), 0);

  const grossSale = retail + wholesale;
  const netSale   = grossSale - salesReturn;

  return (
    <div className="max-w-6xl mx-auto">
      {/* Breadcrumbs */}
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/reports" className="hover:text-brand-700">Reports</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">Daily Sales</span>
      </nav>

      {/* Header + date picker */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-stone-900">Daily Sales</h1>
          <p className="text-sm text-stone-500 mt-1">For {formatDate(day)}</p>
        </div>
        <form action="/reports/daily-sales" method="get" className="flex items-end gap-2">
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

      {/* By channel */}
      <Section title="By channel">
        <div className="grid grid-cols-2 gap-3">
          <Kpi label="Retail Sale"    value={formatRs(retail)} />
          <Kpi label="Wholesale Sale" value={formatRs(wholesale)} />
        </div>
      </Section>

      {/* By payment mode */}
      <Section title="By payment mode">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Kpi label="Cash Sale"    value={formatRs(cash)} />
          <Kpi label="Credit Sale"  value={formatRs(credit)}  accent={credit > 0 ? "warn" : "default"} />
          <Kpi label="Online Sale"  value={formatRs(online)} />
          <Kpi label="Counter Sale" value={formatRs(counter)} />
        </div>
      </Section>

      {/* Net */}
      <Section title="Returns &amp; Net">
        <div className="grid grid-cols-2 gap-3">
          <Kpi label="Sales Return" value={formatRs(salesReturn)} accent={salesReturn > 0 ? "warn" : "default"} />
          <Kpi label="Net Sale"     value={formatRs(netSale)} big />
        </div>
      </Section>

      {/* Detail table */}
      <Section title={`Invoices today (${invoices.length})`}>
        {invoices.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-10
                          text-center text-stone-400 text-sm">
            No invoices on this date.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
              <tr>
                <th className="text-left  font-semibold px-4 py-3">Invoice</th>
                <th className="text-left  font-semibold px-4 py-3">Party</th>
                <th className="text-left  font-semibold px-4 py-3">Type</th>
                <th className="text-left  font-semibold px-4 py-3">Payment</th>
                <th className="text-right font-semibold px-4 py-3">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-stone-50">
                  <td className="px-4 py-3">
                    <Link href={`/sales/${inv.id}`} className="font-mono text-xs text-stone-900 hover:text-brand-700">
                      {inv.invoiceNo}
                    </Link>
                  </td>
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
                  <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-stone-900">
                    {formatRs(Number(inv.total))}
                  </td>
                </tr>
              ))}
              <tr className="bg-stone-50 border-t-2 border-stone-300">
                <td colSpan={4} className="px-4 py-3 text-right text-sm font-semibold text-stone-900">Total</td>
                <td className="px-4 py-3 text-right font-mono text-base font-bold text-brand-800">{formatRs(grossSale)}</td>
              </tr>
              <tr className="bg-stone-50">
                <td colSpan={4} className="px-4 py-3 text-right text-xs text-stone-500">{formatInt(invoices.length)} invoices</td>
                <td className="px-4 py-3 text-right text-xs text-stone-400">{formatRs(invoices.reduce((s, i) => s + Number(i.subtotal), 0))} before discount</td>
              </tr>
            </tbody>
          </table>
        )}
      </Section>
    </div>
  );
}

// ── helpers ─────────────────────────────────

function Kpi({
  label, value, hint, big = false, accent = "default",
}: { label: string; value: string; hint?: string; big?: boolean; accent?: "default" | "warn" }) {
  const tone = accent === "warn" ? "text-amber-700" : (big ? "text-brand-800" : "text-stone-900");
  return (
    <div className="bg-white rounded-2xl border border-stone-200 px-4 py-3">
      <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold">{label}</div>
      <div className={`font-semibold mt-0.5 font-mono ${big ? "text-2xl font-bold" : "text-lg"} ${tone}`}>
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

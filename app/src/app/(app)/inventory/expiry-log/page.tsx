import Link from "next/link";
import { ExpiryEventType } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRs, formatInt, formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

const TYPE_LABEL: Record<ExpiryEventType, string> = {
  DAMAGED:             "Damaged",
  RETURNED_TO_COMPANY: "Returned to company",
  LOSS:                "Loss",
};
const TYPE_BADGE: Record<ExpiryEventType, string> = {
  DAMAGED:             "bg-red-100   text-red-800",
  RETURNED_TO_COMPANY: "bg-sky-100   text-sky-800",
  LOSS:                "bg-stone-200 text-stone-700",
};

export default async function ExpiryLogPage() {
  await requireRole("ADMIN", "WAREHOUSE", "ACCOUNTANT");

  const [events, totals] = await Promise.all([
    prisma.expiryLog.findMany({
      include: {
        batch:      { include: { product: { select: { id: true, name: true, unit: true } } } },
        recordedBy: { select: { name: true } },
      },
      orderBy: { date: "desc" },
      take: 300,
    }),
    prisma.expiryLog.groupBy({
      by: ["type"],
      _sum:   { value: true, qty: true },
      _count: { _all: true },
    }),
  ]);

  const totalsByType: Record<ExpiryEventType, { value: number; qty: number; count: number }> = {
    DAMAGED:             { value: 0, qty: 0, count: 0 },
    RETURNED_TO_COMPANY: { value: 0, qty: 0, count: 0 },
    LOSS:                { value: 0, qty: 0, count: 0 },
  };
  for (const t of totals) {
    totalsByType[t.type as ExpiryEventType] = {
      value: Number(t._sum.value ?? 0),
      qty:   t._sum.qty ?? 0,
      count: t._count._all,
    };
  }

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <nav className="text-sm text-stone-500 mb-2">
            <Link href="/inventory" className="hover:text-brand-700">Inventory</Link>
            <span className="mx-2">/</span>
            <span className="text-stone-700">Expiry / Damage Log</span>
          </nav>
          <h1 className="text-2xl font-semibold text-stone-900">Expiry / Damage Log</h1>
          <p className="text-sm text-stone-500 mt-1">
            Audit trail of damaged stock, supplier returns and writeoffs.
          </p>
        </div>
        <Link
          href="/inventory/expiry-log/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white
                     hover:bg-brand-700 transition shadow-sm"
        >
          + Record event
        </Link>
      </div>

      {/* KPI strip — feeds Report 2 */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        <Kpi label="Damaged stock"        value={formatRs(totalsByType.DAMAGED.value)}             sub={`${formatInt(totalsByType.DAMAGED.qty)} units · ${totalsByType.DAMAGED.count} events`}                      accent="danger" />
        <Kpi label="Returned to company"  value={formatRs(totalsByType.RETURNED_TO_COMPANY.value)} sub={`${formatInt(totalsByType.RETURNED_TO_COMPANY.qty)} units · ${totalsByType.RETURNED_TO_COMPANY.count} events`} accent="info" />
        <Kpi label="Loss / write-off"     value={formatRs(totalsByType.LOSS.value)}                sub={`${formatInt(totalsByType.LOSS.qty)} units · ${totalsByType.LOSS.count} events`}                           accent="warn" />
      </div>

      {/* Events table */}
      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
            <tr>
              <th className="text-left  font-semibold px-4 py-3">Date</th>
              <th className="text-left  font-semibold px-4 py-3">Product</th>
              <th className="text-left  font-semibold px-4 py-3">Batch</th>
              <th className="text-left  font-semibold px-4 py-3">Type</th>
              <th className="text-right font-semibold px-4 py-3">Qty</th>
              <th className="text-right font-semibold px-4 py-3">Value</th>
              <th className="text-left  font-semibold px-4 py-3">Recorded by</th>
              <th className="text-left  font-semibold px-4 py-3">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {events.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-12 text-center text-stone-400">
                No events recorded yet. Use <strong>+ Record event</strong> when damaged or returned stock needs to be logged.
              </td></tr>
            )}
            {events.map((e) => (
              <tr key={e.id} className="hover:bg-stone-50">
                <td className="px-4 py-3 text-stone-700 whitespace-nowrap">{formatDate(e.date)}</td>
                <td className="px-4 py-3">
                  <Link href={`/products/${e.batch.product.id}`} className="text-stone-900 hover:text-brand-700">
                    {e.batch.product.name}
                  </Link>
                  <div className="text-xs text-stone-400">{e.batch.product.unit}</div>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-stone-900">{e.batch.batchNo}</td>
                <td className="px-4 py-3">
                  <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded ${TYPE_BADGE[e.type]}`}>
                    {TYPE_LABEL[e.type]}
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs">{formatInt(e.qty)}</td>
                <td className="px-4 py-3 text-right font-mono text-xs font-semibold">{formatRs(Number(e.value))}</td>
                <td className="px-4 py-3 text-xs text-stone-500">{e.recordedBy.name}</td>
                <td className="px-4 py-3 text-xs text-stone-500 truncate max-w-xs">{e.notes ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Kpi({
  label, value, sub, accent = "default",
}: { label: string; value: string; sub?: string; accent?: "default" | "warn" | "danger" | "info" }) {
  const tone =
    accent === "danger" ? "text-red-700"   :
    accent === "warn"   ? "text-amber-700" :
    accent === "info"   ? "text-sky-700"   :
                          "text-stone-900";
  return (
    <div className="bg-white rounded-2xl border border-stone-200 px-4 py-3">
      <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold">{label}</div>
      <div className={`text-lg font-semibold mt-0.5 font-mono ${tone}`}>{value}</div>
      {sub && <div className="text-[11px] text-stone-400 mt-0.5">{sub}</div>}
    </div>
  );
}

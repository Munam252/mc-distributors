import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRs, formatInt, formatDate } from "@/lib/format";
import { ORDER_STATUS_BADGE, ORDER_STATUS_LABEL } from "@/lib/orders";
import {
  DATE_PRESETS,
  endOfDay,
  isoDate,
  matchPreset,
  parseLocalDate,
  rangeForPreset,
  startOfDay,
  startOfMonth,
} from "@/lib/reports";
import { computeStatsForSalesman, getCommissionConfig } from "../queries";
import { SalesTrendChart } from "@/app/(app)/dashboard/SalesTrendChart";

export const dynamic = "force-dynamic";

type Search = { from?: string; to?: string };

export default async function SalesmanDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Search>;
}) {
  await requireRole("ADMIN");
  const { id } = await params;
  const sp = await searchParams;

  const today = new Date();
  const fromDate = sp.from ? parseLocalDate(sp.from) : startOfMonth(today);
  const toDate   = sp.to   ? parseLocalDate(sp.to)   : today;
  const from = startOfDay(fromDate);
  const to   = endOfDay(toDate);

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) notFound();
  if (!user.roles.includes("SALESMAN")) notFound();

  const config = await getCommissionConfig();
  const stats  = await computeStatsForSalesman({ user, from, to, config });

  // 14-day sales trend for this salesman (independent of the date filter above)
  const fourteenDaysAgo = startOfDay(new Date(today.getTime() - 13 * 24 * 60 * 60 * 1000));
  const trendItems = await prisma.invoiceItem.findMany({
    where: {
      salesmanId: id,
      invoice: { date: { gte: fourteenDaysAgo, lte: endOfDay(today) }, status: { not: "CANCELLED" } },
    },
    include: {
      invoice: { select: { date: true, type: true } },
    },
  });
  const trend = buildTrend(fourteenDaysAgo, 14, trendItems);

  // Recent orders by this salesman
  const recentOrders = await prisma.order.findMany({
    where: { salesmanId: id, bookedAt: { gte: from, lte: to } },
    include: {
      party: { select: { name: true } },
      items: { select: { qty: true, rate: true } },
    },
    orderBy: { bookedAt: "desc" },
    take: 20,
  });

  return (
    <div className="max-w-7xl mx-auto">
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/salesmen" className="hover:text-brand-700">Salesmen</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">{user.name}</span>
      </nav>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-3">
        <div>
          <h1 className="text-2xl font-semibold text-stone-900">{user.name}</h1>
          <p className="text-sm text-stone-500 mt-1">
            Route: <strong>{user.route ?? "—"}</strong> · From {formatDate(fromDate)} to {formatDate(toDate)}
          </p>
        </div>
        <Link
          href={`/salesmen/${id}/print?from=${isoDate(fromDate)}&to=${isoDate(toDate)}`}
          className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium
                     text-stone-700 hover:bg-stone-50 transition"
        >
          🖨 Print / Save as PDF
        </Link>
      </div>

      {/* Date range — preset chips + custom picker */}
      <div className="mb-6 bg-white rounded-2xl border border-stone-200 p-3 flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap gap-1.5">
          {DATE_PRESETS.map((p) => {
            const r = rangeForPreset(p.key, today);
            const active = matchPreset(fromDate, toDate, today) === p.key;
            const href = `/salesmen/${id}?from=${isoDate(r.from)}&to=${isoDate(r.to)}`;
            return (
              <Link key={p.key} href={href}
                    className={`px-3 py-1.5 text-xs font-semibold uppercase tracking-wide rounded-lg transition
                      ${active ? "bg-brand-800 text-white"
                               : "bg-white text-stone-600 border border-stone-300 hover:border-stone-400"}`}>
                {p.label}
              </Link>
            );
          })}
        </div>

        <form action={`/salesmen/${id}`} method="get" className="flex items-end gap-2 ml-auto">
          <Field label="From"><input type="date" name="from" defaultValue={isoDate(fromDate)} className={inpCls} /></Field>
          <Field label="To"><input type="date" name="to" defaultValue={isoDate(toDate)} className={inpCls} /></Field>
          <button type="submit"
                  className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
            Apply
          </button>
        </form>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <Kpi label="Orders booked"    value={formatInt(stats.ordersBooked)} sub={`${stats.ordersDispatched} dispatched`} />
        <Kpi label="Net sales"        value={formatRs(stats.netSales)} />
        <Kpi label="Recovery"         value={formatRs(stats.recovery)} />
        <Kpi label="Target / Achiev." value={stats.target > 0 ? `${stats.achievementPct.toFixed(0)}%` : "—"}
             sub={stats.target > 0 ? `vs ${formatRs(stats.target)}` : "no target set"}
             accent={stats.achievementPct >= 100 ? "ok" : stats.achievementPct >= 80 ? "warn" : "default"} />
      </div>

      {/* Sales trend chart */}
      <div className="mb-6">
        <div className="bg-white rounded-2xl border border-stone-200 p-5">
          <h2 className="text-sm font-semibold text-stone-700 mb-2">Sales — last 14 days</h2>
          <SalesTrendChart days={trend} />
        </div>
      </div>

      {/* Recent orders */}
      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
        <header className="px-5 py-3 border-b border-stone-100">
          <h2 className="text-sm font-semibold text-stone-900">Orders in period ({recentOrders.length})</h2>
        </header>
        {recentOrders.length === 0 ? (
          <div className="p-10 text-center text-stone-400 text-sm">No orders in this period.</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
              <tr>
                <th className="text-left  font-semibold px-4 py-3">Order</th>
                <th className="text-left  font-semibold px-4 py-3">Date</th>
                <th className="text-left  font-semibold px-4 py-3">Party</th>
                <th className="text-right font-semibold px-4 py-3">Value</th>
                <th className="text-left  font-semibold px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {recentOrders.map((o) => {
                const value = o.items.reduce((s, it) => s + it.qty * Number(it.rate), 0);
                return (
                  <tr key={o.id} className="hover:bg-stone-50">
                    <td className="px-4 py-3">
                      <Link href={`/orders/${o.id}`} className="font-mono text-xs font-medium text-stone-900 hover:text-brand-700">
                        {o.orderNo}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-stone-700 whitespace-nowrap">{formatDate(o.bookedAt)}</td>
                    <td className="px-4 py-3 text-stone-900">{o.party.name}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-stone-900">{formatRs(value)}</td>
                    <td className="px-4 py-3">
                      <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded ${ORDER_STATUS_BADGE[o.status]}`}>
                        {ORDER_STATUS_LABEL[o.status]}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// ── helpers ─────────────────────────────────

function buildTrend(
  start: Date,
  numDays: number,
  items: { qty: number; rate: unknown; invoice: { date: Date; type: string } }[],
): { date: Date; retail: number; wholesale: number }[] {
  const out: { date: Date; retail: number; wholesale: number }[] = [];
  const bucket = new Map<string, { retail: number; wholesale: number }>();
  const keyOf = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  for (let i = 0; i < numDays; i++) {
    const d = new Date(start.getTime() + i * 24 * 60 * 60 * 1000);
    bucket.set(keyOf(d), { retail: 0, wholesale: 0 });
    out.push({ date: d, retail: 0, wholesale: 0 });
  }
  for (const it of items) {
    const k = keyOf(new Date(it.invoice.date));
    const b = bucket.get(k);
    if (!b) continue;
    const t = it.qty * Number(it.rate);
    if (it.invoice.type === "RETAIL")    b.retail    += t;
    if (it.invoice.type === "WHOLESALE") b.wholesale += t;
  }
  for (const row of out) {
    const b = bucket.get(keyOf(row.date))!;
    row.retail = b.retail; row.wholesale = b.wholesale;
  }
  return out;
}

function Kpi({
  label, value, sub, accent = "default",
}: { label: string; value: string; sub?: string; accent?: "default" | "ok" | "warn" | "brand" }) {
  const tone =
    accent === "ok"    ? "text-emerald-700" :
    accent === "warn"  ? "text-amber-700"   :
    accent === "brand" ? "text-brand-700"   :
                         "text-stone-900";
  return (
    <div className="bg-white rounded-2xl border border-stone-200 px-4 py-3">
      <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold">{label}</div>
      <div className={`text-lg font-semibold mt-0.5 font-mono ${tone}`}>{value}</div>
      {sub && <div className="text-[11px] text-stone-400 mt-0.5">{sub}</div>}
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

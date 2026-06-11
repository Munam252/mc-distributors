import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRs, formatInt, formatDate } from "@/lib/format";
import { endOfDay, isoDate, parseLocalDate, startOfDay, startOfMonth } from "@/lib/reports";
import { computeStatsForSalesman, getCommissionConfig, type SalesmanStats } from "./queries";

export const dynamic = "force-dynamic";

type Search = { from?: string; to?: string };

export default async function SalesmenLeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  await requireRole("ADMIN");
  const sp = await searchParams;

  const today = new Date();
  const fromDate = sp.from ? parseLocalDate(sp.from) : startOfMonth(today);
  const toDate   = sp.to   ? parseLocalDate(sp.to)   : today;
  const from = startOfDay(fromDate);
  const to   = endOfDay(toDate);

  const [salesmen, config] = await Promise.all([
    prisma.user.findMany({
      where: { active: true, roles: { has: "SALESMAN" } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, route: true, monthlyTarget: true },
    }),
    // Config is still loaded (the queries module needs it for the type), but
    // commission output is hidden in the UI for now.
    getCommissionConfig(),
  ]);

  const stats: SalesmanStats[] = await Promise.all(
    salesmen.map((u) => computeStatsForSalesman({ user: u, from, to, config })),
  );
  stats.sort((a, b) => b.netSales - a.netSales);

  const teamSales       = stats.reduce((s, x) => s + x.netSales, 0);
  const teamRecovery    = stats.reduce((s, x) => s + x.recovery, 0);
  const teamOrders      = stats.reduce((s, x) => s + x.ordersBooked, 0);

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-stone-900">Salesmen performance</h1>
          <p className="text-sm text-stone-500 mt-1">
            From {formatDate(fromDate)} to {formatDate(toDate)}
          </p>
        </div>
        <form action="/salesmen" method="get" className="flex items-end gap-2 flex-wrap">
          <Field label="From"><input type="date" name="from" defaultValue={isoDate(fromDate)} className={inpCls} /></Field>
          <Field label="To"><input type="date" name="to"   defaultValue={isoDate(toDate)}   className={inpCls} /></Field>
          <button type="submit"
                  className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
            Apply
          </button>
        </form>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <Kpi label="Active salesmen" value={formatInt(salesmen.length)} />
        <Kpi label="Orders booked"   value={formatInt(teamOrders)} />
        <Kpi label="Team sales"      value={formatRs(teamSales)} />
        <Kpi label="Team recovery"   value={formatRs(teamRecovery)} />
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
            <tr>
              <th className="text-left  font-semibold px-4 py-3 w-10">#</th>
              <th className="text-left  font-semibold px-4 py-3">Salesman</th>
              <th className="text-left  font-semibold px-4 py-3">Route</th>
              <th className="text-right font-semibold px-4 py-3">Orders</th>
              <th className="text-right font-semibold px-4 py-3">Sales</th>
              <th className="text-right font-semibold px-4 py-3">Recovery</th>
              <th className="text-right font-semibold px-4 py-3">Target</th>
              <th className="text-right font-semibold px-4 py-3">Achievement</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {stats.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-12 text-center text-stone-400">
                No active salesmen. Add staff under Settings → Users with the Salesman role.
              </td></tr>
            )}
            {stats.map((s, i) => {
              const ach = s.achievementPct;
              const tone =
                ach >= 100 ? "text-emerald-700" :
                ach >= 80  ? "text-amber-700"   :
                ach > 0    ? "text-red-700"     :
                             "text-stone-400";
              return (
                <tr key={s.user.id} className="hover:bg-stone-50">
                  <td className="px-4 py-3 text-stone-400 font-mono text-xs">
                    {i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : i + 1}
                  </td>
                  <td className="px-4 py-3">
                    <Link href={`/salesmen/${s.user.id}`}
                          className="font-medium text-stone-900 hover:text-brand-700">
                      {s.user.name}
                    </Link>
                    <div className="text-xs text-stone-400">
                      {s.ordersDispatched} dispatched
                    </div>
                  </td>
                  <td className="px-4 py-3 text-stone-700">{s.user.route ?? "—"}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-stone-700">{formatInt(s.ordersBooked)}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-stone-900 font-semibold">{formatRs(s.netSales)}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-stone-700">{formatRs(s.recovery)}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-stone-500">
                    {s.target > 0 ? formatRs(s.target) : "—"}
                  </td>
                  <td className={`px-4 py-3 text-right font-mono text-xs font-semibold ${tone}`}>
                    {s.target > 0 ? `${ach.toFixed(0)}%` : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Kpi({
  label, value,
}: { label: string; value: string }) {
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

import Link from "next/link";
import { OrderStatus, Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRs, formatInt, formatDate } from "@/lib/format";
import { ORDER_STATUS_BADGE, ORDER_STATUS_LABEL } from "@/lib/orders";

export const dynamic = "force-dynamic";

type Search = {
  status?:   string;
  salesman?: string;
  party?:    string;
  q?:        string;
};

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  await requireRole("ADMIN", "ACCOUNTANT", "WAREHOUSE");
  const sp = await searchParams;

  const status = (["BOOKED","APPROVED","DISPATCHED","DELIVERED","CANCELLED"] as const)
    .includes(sp.status as OrderStatus) ? (sp.status as OrderStatus) : undefined;

  const where: Prisma.OrderWhereInput = {
    ...(status              ? { status } : {}),
    ...(sp.salesman         ? { salesmanId: sp.salesman } : {}),
    ...(sp.party            ? { partyId:    sp.party } : {}),
    ...(sp.q ? { orderNo: { contains: sp.q, mode: "insensitive" } } : {}),
  };

  const [orders, kpis, salesmen, parties, allApproved] = await Promise.all([
    prisma.order.findMany({
      where,
      include: {
        party:    { select: { id: true, name: true } },
        salesman: { select: { id: true, name: true } },
        items:    { select: { qty: true, rate: true } },
      },
      orderBy: [{ bookedAt: "desc" }],
      take: 200,
    }),
    prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.user.findMany({
      where: { active: true, roles: { has: "SALESMAN" } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.party.findMany({
      where: { active: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    // For the consolidation banner — every APPROVED order regardless of filters,
    // so the banner is consistent and useful.
    prisma.order.findMany({
      where: { status: "APPROVED" },
      include: {
        party:    { select: { id: true, name: true } },
        salesman: { select: { id: true, name: true } },
        items:    { select: { qty: true, rate: true } },
      },
      orderBy: { bookedAt: "desc" },
    }),
  ]);

  const kpiByStatus: Record<OrderStatus, number> = {
    BOOKED: 0, APPROVED: 0, DISPATCHED: 0, DELIVERED: 0, CANCELLED: 0,
  };
  for (const k of kpis) kpiByStatus[k.status as OrderStatus] = k._count._all;

  // Build consolidatable groups: 2+ APPROVED orders for same party on same day.
  const groupMap = new Map<string, typeof allApproved>();
  for (const o of allApproved) {
    const key = `${o.party.id}|${ymd(o.bookedAt)}`;
    if (!groupMap.has(key)) groupMap.set(key, [] as unknown as typeof allApproved);
    (groupMap.get(key) as typeof allApproved).push(o);
  }
  const consolidatableGroups = [...groupMap.entries()].filter(([, list]) => list.length > 1);

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-stone-900">Orders</h1>
        <p className="text-sm text-stone-500 mt-1">
          All orders booked by salesmen. Approve, dispatch and track through to delivery.
        </p>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
        <Kpi label="Booked"     value={formatInt(kpiByStatus.BOOKED)}     accent={kpiByStatus.BOOKED     > 0 ? "warn"   : "default"} />
        <Kpi label="Approved"   value={formatInt(kpiByStatus.APPROVED)}   accent={kpiByStatus.APPROVED   > 0 ? "info"   : "default"} />
        <Kpi label="Dispatched" value={formatInt(kpiByStatus.DISPATCHED)} accent="brand" />
        <Kpi label="Delivered"  value={formatInt(kpiByStatus.DELIVERED)}  accent="ok" />
        <Kpi label="Cancelled"  value={formatInt(kpiByStatus.CANCELLED)} />
      </div>

      {/* Consolidatable groups banner */}
      {consolidatableGroups.length > 0 && (
        <div className="mb-4 bg-brand-50 border border-brand-200 rounded-2xl p-4">
          <div className="text-sm font-semibold text-brand-900 mb-2">
            📦 Consolidate &amp; dispatch
          </div>
          <p className="text-xs text-brand-800 mb-3">
            Multiple approved orders are pending for the same party on the same day.
            Dispatch them together → one delivery, one invoice (per-line salesman attribution preserved).
          </p>
          <ul className="space-y-2">
            {consolidatableGroups.map(([key, list]) => {
              const party = list[0].party;
              const salesmenSet = new Set(list.map((o) => o.salesman.name));
              const totalValue  = list.reduce((s, o) =>
                s + o.items.reduce((k, it) => k + it.qty * Number(it.rate), 0), 0);
              const idsParam = list.map((o) => o.id).join(",");
              return (
                <li key={key} className="flex items-center justify-between bg-white rounded-lg border border-brand-200 px-3 py-2">
                  <div className="text-sm">
                    <span className="font-semibold text-stone-900">{party.name}</span>
                    <span className="ml-2 text-xs text-stone-500">
                      {list.length} orders · {salesmenSet.size} salesm{salesmenSet.size === 1 ? "an" : "en"}
                      {" "}· {formatDate(list[0].bookedAt)}
                    </span>
                    <div className="text-[11px] text-stone-500 mt-0.5">
                      {[...salesmenSet].join(", ")} · indicative {formatRs(totalValue)}
                    </div>
                  </div>
                  <Link
                    href={`/orders/dispatch?orders=${idsParam}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-brand-800 px-3 py-1.5 text-xs font-semibold text-white
                               hover:bg-brand-700 transition shadow-sm whitespace-nowrap"
                  >
                    📦 Dispatch all ({list.length})
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Filters */}
      <form action="/orders" method="get"
            className="flex flex-wrap items-end gap-3 mb-4 bg-white rounded-2xl border border-stone-200 p-3">
        <Field label="Status">
          <select name="status" defaultValue={sp.status ?? ""} className={inpCls}>
            <option value="">All</option>
            <option value="BOOKED">Booked</option>
            <option value="APPROVED">Approved</option>
            <option value="DISPATCHED">Dispatched</option>
            <option value="DELIVERED">Delivered</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </Field>
        <Field label="Salesman">
          <select name="salesman" defaultValue={sp.salesman ?? ""} className={inpCls}>
            <option value="">All</option>
            {salesmen.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        <Field label="Party">
          <select name="party" defaultValue={sp.party ?? ""} className={inpCls}>
            <option value="">All</option>
            {parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="Order no">
          <input name="q" defaultValue={sp.q ?? ""} placeholder="ORD-2026-…" className={inpCls + " w-40"} />
        </Field>
        <button type="submit"
                className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
          Apply
        </button>
        <Link href="/orders" className="text-xs text-stone-500 hover:text-stone-800">Reset</Link>
      </form>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
            <tr>
              <th className="text-left  font-semibold px-4 py-3">Order</th>
              <th className="text-left  font-semibold px-4 py-3">Booked</th>
              <th className="text-left  font-semibold px-4 py-3">Party</th>
              <th className="text-left  font-semibold px-4 py-3">Salesman</th>
              <th className="text-right font-semibold px-4 py-3">Items</th>
              <th className="text-right font-semibold px-4 py-3">Value</th>
              <th className="text-left  font-semibold px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {orders.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-12 text-center text-stone-400">No orders match these filters.</td></tr>
            )}
            {orders.map((o) => {
              const value = o.items.reduce((s, it) => s + it.qty * Number(it.rate), 0);
              const units = o.items.reduce((s, it) => s + it.qty, 0);
              return (
                <tr key={o.id} className="hover:bg-stone-50">
                  <td className="px-4 py-3">
                    <Link href={`/orders/${o.id}`} className="font-mono text-xs font-medium text-stone-900 hover:text-brand-700">
                      {o.orderNo}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-stone-700 whitespace-nowrap">{formatDate(o.bookedAt)}</td>
                  <td className="px-4 py-3 text-stone-900">{o.party.name}</td>
                  <td className="px-4 py-3 text-stone-700">{o.salesman.name}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-stone-700">
                    {o.items.length} lines · {formatInt(units)} units
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-stone-900">
                    {formatRs(value)}
                  </td>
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
      </div>
    </div>
  );
}

// ── helpers ─────────────────────────────────

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function Kpi({
  label, value, accent = "default",
}: { label: string; value: string; accent?: "default" | "warn" | "info" | "brand" | "ok" }) {
  const tone =
    accent === "warn"  ? "text-amber-700"   :
    accent === "info"  ? "text-sky-700"     :
    accent === "brand" ? "text-brand-700"   :
    accent === "ok"    ? "text-emerald-700" :
                         "text-stone-900";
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

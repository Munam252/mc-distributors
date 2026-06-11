import Link from "next/link";
import { OrderStatus, Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRs, formatInt, formatDate } from "@/lib/format";
import { ORDER_STATUS_BADGE, ORDER_STATUS_LABEL } from "@/lib/orders";

export const dynamic = "force-dynamic";

type Search = { status?: string };

export default async function MyOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const me = await requireRole("SALESMAN", "ADMIN");
  const sp = await searchParams;
  const statusFilter = (["BOOKED","APPROVED","DISPATCHED","DELIVERED","CANCELLED"] as const)
    .includes(sp.status as OrderStatus) ? (sp.status as OrderStatus) : undefined;

  const where: Prisma.OrderWhereInput = {
    salesmanId: me.sub,
    ...(statusFilter ? { status: statusFilter } : {}),
  };

  const [orders, kpis] = await Promise.all([
    prisma.order.findMany({
      where,
      include: {
        party: { select: { name: true } },
        items: { select: { qty: true, rate: true } },
      },
      orderBy: { bookedAt: "desc" },
      take: 100,
    }),
    prisma.order.groupBy({
      by: ["status"],
      where: { salesmanId: me.sub },
      _count: { _all: true },
    }),
  ]);

  const kpiByStatus: Record<OrderStatus, number> = {
    BOOKED: 0, APPROVED: 0, DISPATCHED: 0, DELIVERED: 0, CANCELLED: 0,
  };
  for (const k of kpis) kpiByStatus[k.status as OrderStatus] = k._count._all;

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-stone-900">My Orders</h1>
          <p className="text-sm text-stone-500 mt-1">
            Orders you&apos;ve booked from the field. Track progress through approval, dispatch and delivery.
          </p>
        </div>
        <Link
          href="/my-orders/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white
                     hover:bg-brand-700 transition shadow-sm"
        >
          + Book Order
        </Link>
      </div>

      {/* Status chips */}
      <div className="flex flex-wrap gap-2 mb-4">
        <StatusChip active={!statusFilter}              count={Object.values(kpiByStatus).reduce((s, n) => s + n, 0)} href="/my-orders" label="All" />
        <StatusChip active={statusFilter === "BOOKED"}     count={kpiByStatus.BOOKED}     href="/my-orders?status=BOOKED"     label="Booked" />
        <StatusChip active={statusFilter === "APPROVED"}   count={kpiByStatus.APPROVED}   href="/my-orders?status=APPROVED"   label="Approved" />
        <StatusChip active={statusFilter === "DISPATCHED"} count={kpiByStatus.DISPATCHED} href="/my-orders?status=DISPATCHED" label="Dispatched" />
        <StatusChip active={statusFilter === "DELIVERED"}  count={kpiByStatus.DELIVERED}  href="/my-orders?status=DELIVERED"  label="Delivered" />
        <StatusChip active={statusFilter === "CANCELLED"}  count={kpiByStatus.CANCELLED}  href="/my-orders?status=CANCELLED"  label="Cancelled" />
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
            <tr>
              <th className="text-left  font-semibold px-4 py-3">Order</th>
              <th className="text-left  font-semibold px-4 py-3">Booked</th>
              <th className="text-left  font-semibold px-4 py-3">Party</th>
              <th className="text-right font-semibold px-4 py-3">Items</th>
              <th className="text-right font-semibold px-4 py-3">Value</th>
              <th className="text-left  font-semibold px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {orders.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-12 text-center text-stone-400">
                No orders match this view. Click <strong>+ Book Order</strong> to create one.
              </td></tr>
            )}
            {orders.map((o) => {
              const value = o.items.reduce((s, it) => s + it.qty * Number(it.rate), 0);
              const units = o.items.reduce((s, it) => s + it.qty, 0);
              return (
                <tr key={o.id} className="hover:bg-stone-50">
                  <td className="px-4 py-3">
                    <Link href={`/my-orders/${o.id}`} className="font-mono text-xs font-medium text-stone-900 hover:text-brand-700">
                      {o.orderNo}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-stone-700 whitespace-nowrap">{formatDate(o.bookedAt)}</td>
                  <td className="px-4 py-3 text-stone-900">{o.party.name}</td>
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

function StatusChip({ active, count, href, label }: { active: boolean; count: number; href: string; label: string }) {
  return (
    <Link href={href}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide rounded-lg transition
        ${active ? "bg-brand-800 text-white"
                 : "bg-white text-stone-600 border border-stone-200 hover:border-stone-300"}`}>
      {label}
      <span className={`inline-block min-w-[1.25rem] text-center px-1 rounded text-[10px]
        ${active ? "bg-white/20" : "bg-stone-100"}`}>{count}</span>
    </Link>
  );
}

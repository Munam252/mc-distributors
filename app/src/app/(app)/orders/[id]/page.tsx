import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRs, formatInt, formatDate } from "@/lib/format";
import { ORDER_STATUS_BADGE, ORDER_STATUS_LABEL } from "@/lib/orders";
import { approveOrderAction, cancelOrderAction, markDeliveredAction } from "../actions";
import { ConfirmButton } from "@/components/ConfirmButton";

export const dynamic = "force-dynamic";

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const me = await requireUser();
  const { id } = await params;

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      party:        true,
      salesman:     { select: { name: true } },
      approvedBy:   { select: { name: true } },
      dispatchedBy: { select: { name: true } },
      cancelledBy:  { select: { name: true } },
      invoice:      {
        select: {
          id: true, invoiceNo: true,
          orders: {                                      // sibling orders on the same invoice
            where: { id: { not: id } },
            select: { id: true, orderNo: true, salesman: { select: { name: true } } },
          },
        },
      },
      items:        { include: { product: { select: { name: true, unit: true } } } },
    },
  });
  if (!order) notFound();

  // Visibility: ADMIN/ACCOUNTANT/WAREHOUSE always; SALESMAN only their own.
  const r = me.roles;
  const isOwner   = order.salesmanId === me.sub;
  const canSee    = r.includes("ADMIN") || r.includes("ACCOUNTANT") || r.includes("WAREHOUSE") || (r.includes("SALESMAN") && isOwner);
  if (!canSee) redirect("/forbidden");

  // Permission flags for action buttons
  const canApprove  = (r.includes("ADMIN") || r.includes("ACCOUNTANT")) && order.status === "BOOKED";
  const canCancel   = (r.includes("ADMIN") || r.includes("ACCOUNTANT") || (r.includes("SALESMAN") && isOwner))
                      && (order.status === "BOOKED" || order.status === "APPROVED");
  const canDispatch = (r.includes("ADMIN") || r.includes("WAREHOUSE")) && order.status === "APPROVED";
  const canDeliver  = (r.includes("ADMIN") || (r.includes("SALESMAN") && isOwner)) && order.status === "DISPATCHED";

  const totalUnits = order.items.reduce((s, it) => s + it.qty, 0);
  const totalValue = order.items.reduce((s, it) => s + it.qty * Number(it.rate), 0);

  return (
    <div className="max-w-5xl mx-auto">
      {/* Breadcrumbs + actions */}
      <div className="flex items-center justify-between gap-3 mb-2">
        <nav className="text-sm text-stone-500">
          <Link href={isOwner ? "/my-orders" : "/orders"} className="hover:text-brand-700">
            {isOwner ? "My Orders" : "Orders"}
          </Link>
          <span className="mx-2">/</span>
          <span className="text-stone-700 font-mono text-xs">{order.orderNo}</span>
        </nav>
        <div className="flex items-center gap-2 flex-wrap">
          {canApprove && (
            <form action={approveOrderAction}>
              <input type="hidden" name="id" value={order.id} />
              <ActionBtn variant="primary">✓ Approve</ActionBtn>
            </form>
          )}
          {canDispatch && (
            <Link href={`/orders/${order.id}/dispatch`}
                  className="inline-flex items-center gap-1 rounded-lg bg-brand-800 px-3 py-1.5 text-sm font-semibold text-white
                             hover:bg-brand-700 transition">
              📦 Dispatch
            </Link>
          )}
          {canDeliver && (
            <form action={markDeliveredAction}>
              <input type="hidden" name="id" value={order.id} />
              <ActionBtn variant="ok">✓ Mark Delivered</ActionBtn>
            </form>
          )}
          {canCancel && (
            <form action={cancelOrderAction}>
              <input type="hidden" name="id" value={order.id} />
              <input type="hidden" name="reason" value="Cancelled by user" />
              <ConfirmButton
                message={`Cancel order ${order.orderNo}? This cannot be undone.`}
                className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-semibold shadow-sm transition
                           bg-red-50 hover:bg-red-100 text-red-700 border border-red-200"
              >
                ✕ Cancel
              </ConfirmButton>
            </form>
          )}
        </div>
      </div>

      {/* Header card */}
      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6 mb-4">
        <div className="flex flex-col sm:flex-row items-start justify-between gap-4 mb-4">
          <div>
            <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold">Order</div>
            <div className="text-2xl font-bold text-stone-900 font-mono">{order.orderNo}</div>
            <div className="text-xs text-stone-500 mt-1">
              Booked {formatDate(order.bookedAt)} by {order.salesman.name}
            </div>
          </div>
          <span className={`text-xs font-semibold uppercase tracking-wide px-3 py-1 rounded-full ${ORDER_STATUS_BADGE[order.status]}`}>
            {ORDER_STATUS_LABEL[order.status]}
          </span>
        </div>

        {/* Party + lifecycle */}
        <div className="grid sm:grid-cols-2 gap-6">
          <div>
            <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold">Party</div>
            <div className="mt-1 text-sm">
              <Link href={`/parties/${order.partyId}`} className="font-semibold text-stone-900 hover:text-brand-700">
                {order.party.name}
              </Link>
            </div>
            <div className="text-xs text-stone-500">{order.party.route ?? "—"} {order.party.phone && `· ${order.party.phone}`}</div>
            <div className="text-xs text-stone-500 mt-1">
              Type: <span className="text-stone-700">{order.party.type}</span>
              {order.party.type === "WHOLESALE" && (
                <> · Balance: <span className="text-stone-700 font-mono">{formatRs(Number(order.party.balance))}</span></>
              )}
            </div>
          </div>

          <div>
            <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold">Lifecycle</div>
            <ul className="mt-1 text-xs space-y-0.5">
              <Lifecycle label="Booked"     when={order.bookedAt}     who={order.salesman.name} />
              <Lifecycle label="Approved"   when={order.approvedAt}   who={order.approvedBy?.name} />
              <Lifecycle label="Dispatched" when={order.dispatchedAt} who={order.dispatchedBy?.name} />
              <Lifecycle label="Delivered"  when={order.deliveredAt} />
              {order.cancelledAt && (
                <Lifecycle label="Cancelled" when={order.cancelledAt} who={order.cancelledBy?.name} extra={order.cancelReason ?? undefined} />
              )}
              {order.invoice && (
                <li className="text-stone-700 mt-2">
                  Invoice: <Link href={`/sales/${order.invoice.id}`} className="font-mono text-brand-700 hover:underline">{order.invoice.invoiceNo}</Link>
                  {order.invoice.orders.length > 0 && (
                    <div className="text-[11px] text-stone-500 mt-1">
                      📦 Bundled with{" "}
                      {order.invoice.orders.map((sib, i) => (
                        <span key={sib.id}>
                          {i > 0 && ", "}
                          <Link href={`/orders/${sib.id}`} className="font-mono hover:text-brand-700">
                            {sib.orderNo}
                          </Link>
                          <span className="text-stone-400"> ({sib.salesman.name})</span>
                        </span>
                      ))}
                    </div>
                  )}
                </li>
              )}
            </ul>
          </div>
        </div>

        {order.notes && (
          <div className="mt-4 text-xs text-stone-600">
            <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold">Notes</div>
            <div className="mt-0.5 whitespace-pre-wrap">{order.notes}</div>
          </div>
        )}
      </div>

      {/* Items */}
      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
        <header className="px-5 py-3 border-b border-stone-100">
          <h2 className="text-sm font-semibold text-stone-900">Ordered items ({order.items.length})</h2>
          {order.status !== "DISPATCHED" && order.status !== "DELIVERED" && (
            <p className="text-xs text-stone-500 mt-0.5">Batches will be selected at dispatch.</p>
          )}
        </header>
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
            <tr>
              <th className="text-left  font-semibold px-5 py-3">#</th>
              <th className="text-left  font-semibold px-5 py-3">Product</th>
              <th className="text-right font-semibold px-5 py-3">Qty</th>
              <th className="text-right font-semibold px-5 py-3">Rate</th>
              <th className="text-right font-semibold px-5 py-3">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {order.items.map((it, i) => (
              <tr key={it.id}>
                <td className="px-5 py-3 text-stone-400 font-mono text-xs">{i + 1}</td>
                <td className="px-5 py-3 text-stone-900">{it.product.name}
                  <div className="text-xs text-stone-400">{it.product.unit}</div>
                </td>
                <td className="px-5 py-3 text-right font-mono text-xs text-stone-700">{formatInt(it.qty)}</td>
                <td className="px-5 py-3 text-right font-mono text-xs text-stone-700">{formatRs(Number(it.rate))}</td>
                <td className="px-5 py-3 text-right font-mono text-xs text-stone-900 font-semibold">{formatRs(it.qty * Number(it.rate))}</td>
              </tr>
            ))}
            <tr className="bg-stone-50 border-t-2 border-stone-300">
              <td colSpan={2} className="px-5 py-3 text-right text-sm font-semibold text-stone-900">Total (indicative)</td>
              <td className="px-5 py-3 text-right font-mono text-xs font-bold">{formatInt(totalUnits)}</td>
              <td />
              <td className="px-5 py-3 text-right font-mono text-base text-brand-800 font-bold">{formatRs(totalValue)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── helpers ─────────────────────────────────

function Lifecycle({ label, when, who, extra }:
  { label: string; when: Date | null; who?: string | null; extra?: string }) {
  if (!when) {
    return <li className="text-stone-400">{label} — <span className="italic">pending</span></li>;
  }
  return (
    <li className="text-stone-700">
      <span className="font-medium">{label}</span>
      {" — "}
      <span className="text-stone-500">{formatDate(when)}</span>
      {who && <span className="text-stone-500"> · {who}</span>}
      {extra && <span className="text-stone-500"> · {extra}</span>}
    </li>
  );
}

function ActionBtn({ children, variant }: { children: React.ReactNode; variant: "primary" | "ok" | "danger" }) {
  const cls =
    variant === "primary" ? "bg-sky-700 hover:bg-sky-800 text-white" :
    variant === "ok"      ? "bg-emerald-700 hover:bg-emerald-800 text-white" :
                            "bg-red-50 hover:bg-red-100 text-red-700 border border-red-200";
  return (
    <button type="submit"
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-semibold shadow-sm transition ${cls}`}>
      {children}
    </button>
  );
}

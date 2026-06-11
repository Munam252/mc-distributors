import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRs, formatInt, formatDate } from "@/lib/format";
import { PAYMENT_BADGE, PAYMENT_LABEL, STATUS_BADGE, STATUS_LABEL } from "@/lib/sales";

export const dynamic = "force-dynamic";

export default async function InvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("ADMIN", "ACCOUNTANT");
  const { id } = await params;

  const inv = await prisma.invoice.findUnique({
    where: { id },
    include: {
      party:     true,
      createdBy: { select: { name: true } },
      items: {
        include: {
          product:  { select: { name: true, unit: true } },
          batch:    { select: { batchNo: true, expiryDate: true } },
          salesman: { select: { name: true } },
          order:    { select: { orderNo: true } },
        },
      },
      orders: { select: { id: true, orderNo: true, salesman: { select: { name: true } } } },
      returns: {
        include: { items: { select: { batchId: true, qty: true } } },
        orderBy: { date: "desc" },
      },
    },
  });
  if (!inv) notFound();

  // Per-salesman attribution summary (only meaningful when sourced from orders)
  const valuePerSalesman = new Map<string, number>();
  for (const it of inv.items) {
    const sname = it.salesman?.name;
    if (!sname) continue;
    valuePerSalesman.set(sname, (valuePerSalesman.get(sname) ?? 0) + Number(it.amount));
  }
  const multiSalesman = valuePerSalesman.size > 1;

  const totalUnits = inv.items.reduce((s, it) => s + it.qty, 0);

  // How much remains returnable across all lines?
  const alreadyReturned = new Map<string, number>();
  for (const r of inv.returns) {
    for (const it of r.items) {
      alreadyReturned.set(it.batchId, (alreadyReturned.get(it.batchId) ?? 0) + it.qty);
    }
  }
  const anyReturnable = inv.items.some((it) => it.qty - (alreadyReturned.get(it.batchId) ?? 0) > 0);
  const canReturn = inv.status === "POSTED" && anyReturnable;

  return (
    <div className="max-w-5xl mx-auto">
      {/* Breadcrumbs + actions */}
      <div className="flex items-center justify-between gap-3 mb-2">
        <nav className="text-sm text-stone-500">
          <Link href="/sales" className="hover:text-brand-700">Sales</Link>
          <span className="mx-2">/</span>
          <span className="text-stone-700 font-mono text-xs">{inv.invoiceNo}</span>
        </nav>
        <div className="flex items-center gap-2">
          <Link
            href={`/sales/${id}/print`}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium
                       text-stone-700 hover:bg-stone-50 transition"
          >
            🖨 Print invoice
          </Link>
          {canReturn && (
            <Link
              href={`/sales/${id}/return`}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium
                         text-stone-700 hover:bg-stone-50 transition"
            >
              ↩ Return items
            </Link>
          )}
        </div>
      </div>

      {/* Header card — print-friendly layout */}
      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden">
        {/* Top band */}
        <div className="px-6 py-5 border-b border-stone-100 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold">Invoice</div>
            <div className="text-2xl font-bold text-stone-900 font-mono mt-0.5">{inv.invoiceNo}</div>
            <div className="text-xs text-stone-500 mt-1">
              {formatDate(inv.date)} · Created by {inv.createdBy.name}
            </div>
          </div>
          <div className="flex items-start gap-2">
            <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded ${PAYMENT_BADGE[inv.paymentMode]}`}>
              {PAYMENT_LABEL[inv.paymentMode]}
            </span>
            <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded
              ${inv.type === "WHOLESALE" ? "bg-brand-100 text-brand-800" : "bg-amber-100 text-amber-800"}`}>
              {inv.type === "WHOLESALE" ? "Wholesale" : "Retail"}
            </span>
            <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded ${STATUS_BADGE[inv.status]}`}>
              {STATUS_LABEL[inv.status]}
            </span>
          </div>
        </div>

        {/* Party block */}
        <div className="px-6 py-4 border-b border-stone-100 grid sm:grid-cols-2 gap-4">
          <div>
            <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold">Billed to</div>
            <div className="text-sm font-semibold text-stone-900 mt-1">
              <Link href={`/parties/${inv.partyId}`} className="hover:text-brand-700">{inv.party.name}</Link>
            </div>
            {inv.party.address && <div className="text-xs text-stone-500 mt-0.5">{inv.party.address}</div>}
            {inv.party.phone   && <div className="text-xs text-stone-500 font-mono">{inv.party.phone}</div>}
            {inv.party.route   && <div className="text-xs text-stone-500">Route: {inv.party.route}</div>}
          </div>
          {inv.notes && (
            <div>
              <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold">Notes</div>
              <div className="text-xs text-stone-600 mt-1 whitespace-pre-wrap">{inv.notes}</div>
            </div>
          )}
        </div>

        {/* Consolidated dispatch — shown when this invoice came from 2+ orders or 2+ salesmen */}
        {(inv.orders.length > 1 || multiSalesman) && (
          <div className="px-6 py-3 bg-brand-50 border-y border-brand-100 text-xs">
            <div className="flex items-baseline justify-between flex-wrap gap-2">
              <div>
                <span className="font-semibold text-brand-900">📦 Consolidated dispatch</span>
                {inv.orders.length > 0 && (
                  <span className="ml-2 text-brand-800">
                    from {inv.orders.length} order{inv.orders.length === 1 ? "" : "s"}:
                    {" "}
                    {inv.orders.map((o, i) => (
                      <span key={o.id} className="font-mono">
                        {i > 0 && ", "}{o.orderNo}
                      </span>
                    ))}
                  </span>
                )}
              </div>
              {valuePerSalesman.size > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {[...valuePerSalesman.entries()].sort((a, b) => b[1] - a[1]).map(([name, val]) => (
                    <span key={name} className="font-mono text-[10px] px-2 py-0.5 rounded bg-white border border-brand-200 text-brand-900">
                      {name}: {formatRs(val)}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Items table */}
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
            <tr>
              <th className="text-left  font-semibold px-6 py-3">#</th>
              <th className="text-left  font-semibold px-6 py-3">Product</th>
              <th className="text-left  font-semibold px-6 py-3">Batch</th>
              <th className="text-right font-semibold px-6 py-3">Qty</th>
              <th className="text-right font-semibold px-6 py-3">Rate</th>
              <th className="text-right font-semibold px-6 py-3">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {inv.items.map((it, i) => (
              <tr key={it.id}>
                <td className="px-6 py-3 text-stone-400 font-mono text-xs">{i + 1}</td>
                <td className="px-6 py-3 text-stone-900">
                  {it.product.name}
                  <div className="text-xs text-stone-400 flex items-center gap-2 flex-wrap">
                    <span>{it.product.unit}</span>
                    {it.salesman?.name && (
                      <span className="text-[10px] uppercase tracking-wide text-brand-700 bg-brand-50 px-1.5 py-0.5 rounded">
                        by {it.salesman.name}
                      </span>
                    )}
                    {it.order?.orderNo && (
                      <span className="text-[10px] font-mono text-stone-500">{it.order.orderNo}</span>
                    )}
                  </div>
                </td>
                <td className="px-6 py-3 font-mono text-xs text-stone-700">
                  {it.batch.batchNo}
                  <div className="text-[10px] text-stone-400">exp {formatDate(it.batch.expiryDate)}</div>
                </td>
                <td className="px-6 py-3 text-right font-mono text-xs text-stone-700">{formatInt(it.qty)}</td>
                <td className="px-6 py-3 text-right font-mono text-xs text-stone-700">{formatRs(Number(it.rate))}</td>
                <td className="px-6 py-3 text-right font-mono text-xs text-stone-900 font-semibold">{formatRs(Number(it.amount))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-stone-50 text-sm">
            <tr>
              <td colSpan={3} className="px-6 py-2 text-xs text-stone-500">
                {formatInt(totalUnits)} units across {inv.items.length} line{inv.items.length === 1 ? "" : "s"}
              </td>
              <td colSpan={2} className="px-6 py-2 text-right text-stone-600 text-xs">Subtotal</td>
              <td className="px-6 py-2 text-right font-mono text-xs text-stone-900">{formatRs(Number(inv.subtotal))}</td>
            </tr>
            {Number(inv.discount) > 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-2 text-right text-stone-600 text-xs">Discount</td>
                <td className="px-6 py-2 text-right font-mono text-xs text-red-700">– {formatRs(Number(inv.discount))}</td>
              </tr>
            )}
            <tr className="border-t border-stone-200">
              <td colSpan={5} className="px-6 py-3 text-right text-sm font-semibold text-stone-900">Total</td>
              <td className="px-6 py-3 text-right font-mono text-base text-brand-800 font-bold">{formatRs(Number(inv.total))}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Returns history */}
      {inv.returns.length > 0 && (
        <div className="mt-6 bg-white rounded-2xl border border-stone-200 p-5">
          <h2 className="text-sm font-semibold text-stone-900 mb-3">
            Returns against this invoice ({inv.returns.length})
          </h2>
          <ul className="space-y-2">
            {inv.returns.map((r) => (
              <li key={r.id} className="flex items-center justify-between text-sm">
                <div>
                  <span className="font-mono text-xs text-stone-900">{r.returnNo}</span>
                  <span className="text-stone-500 ml-2">{formatDate(r.date)}</span>
                </div>
                <span className="font-mono text-xs font-semibold text-amber-700">
                  {formatRs(Number(r.total))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

    </div>
  );
}

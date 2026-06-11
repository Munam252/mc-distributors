import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRs, formatInt, formatDate } from "@/lib/format";
import { classifyExpiry, expiryBadgeClass, expiryLabel } from "@/lib/expiry";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const me = await requireRole("ADMIN", "WAREHOUSE", "ACCOUNTANT");
  const canWrite = me.activeRole === "ADMIN" || me.activeRole === "WAREHOUSE";
  const { id } = await params;

  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      batches: { orderBy: { expiryDate: "asc" } },
    },
  });
  if (!product) notFound();

  const totalQty   = product.batches.reduce((s, b) => s + b.qtyInStock, 0);
  const totalValue = product.batches.reduce((s, b) => s + b.qtyInStock * Number(b.costPrice), 0);
  const now = new Date();
  const nearExpiry = product.batches.filter((b) => {
    const { status } = classifyExpiry(b.expiryDate, now);
    return status === "NEAR" && b.qtyInStock > 0;
  }).length;
  const expired = product.batches.filter((b) => {
    const { status } = classifyExpiry(b.expiryDate, now);
    return status === "EXPIRED" && b.qtyInStock > 0;
  }).length;
  const lowStock = product.reorderLevel > 0 && totalQty < product.reorderLevel;

  return (
    <div className="max-w-6xl mx-auto">
      {/* Breadcrumbs */}
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/products" className="hover:text-brand-700">Products</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">{product.name}</span>
      </nav>

      {/* Header */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold text-stone-900">{product.name}</h1>
            {!product.active && (
              <span className="text-xs text-stone-500 bg-stone-100 px-2 py-0.5 rounded uppercase tracking-wide">
                Inactive
              </span>
            )}
          </div>
          <div className="mt-1 text-sm text-stone-500 space-x-3">
            <span>Unit: <span className="text-stone-700">{product.unit}</span></span>
            <span>Retail: <span className="text-stone-700 font-mono">{formatRs(Number(product.retailPrice))}</span></span>
            <span>Wholesale: <span className="text-stone-700 font-mono">{formatRs(Number(product.wholesalePrice))}</span></span>
            {product.reorderLevel > 0 && (
              <span>Reorder at: <span className="text-stone-700 font-mono">{formatInt(product.reorderLevel)}</span></span>
            )}
          </div>
        </div>
        {canWrite && (
          <div className="flex gap-2 shrink-0">
            <Link
              href={`/products/${id}/edit`}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium
                         text-stone-700 hover:bg-stone-50 transition"
            >
              Edit
            </Link>
            <Link
              href={`/products/${id}/batches/new`}
              className="inline-flex items-center gap-1 rounded-lg bg-brand-800 px-3 py-1.5 text-sm font-semibold text-white
                         hover:bg-brand-700 transition shadow-sm"
            >
              + Add batch
            </Link>
          </div>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <Kpi label="In stock"      value={formatInt(totalQty)}    accent={lowStock ? "warn" : "default"} />
        <Kpi label="Stock value"   value={formatRs(totalValue)} />
        <Kpi label="Near expiry"   value={formatInt(nearExpiry)} accent={nearExpiry > 0 ? "warn"   : "default"} />
        <Kpi label="Expired"       value={formatInt(expired)}    accent={expired    > 0 ? "danger" : "default"} />
      </div>

      {/* Batches */}
      <section className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
        <header className="px-5 py-3 border-b border-stone-100 flex items-baseline justify-between">
          <h2 className="text-sm font-semibold text-stone-900">Batches ({product.batches.length})</h2>
          <span className="text-xs text-stone-400">Oldest expiry first (FIFO order)</span>
        </header>

        {product.batches.length === 0 ? (
          <div className="p-10 text-center text-stone-400 text-sm">
            No batches yet.{canWrite && (
              <> <Link href={`/products/${id}/batches/new`} className="text-brand-700 hover:text-brand-900 font-medium">
                Add the first batch
              </Link>.</>
            )}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
              <tr>
                <th className="text-left  font-semibold px-5 py-3">Batch no</th>
                <th className="text-left  font-semibold px-5 py-3">Expiry</th>
                <th className="text-left  font-semibold px-5 py-3">Status</th>
                <th className="text-right font-semibold px-5 py-3">Qty in stock</th>
                <th className="text-right font-semibold px-5 py-3">Cost price</th>
                <th className="text-right font-semibold px-5 py-3">Line value</th>
                {canWrite && <th />}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {product.batches.map((b) => {
                const { status, daysToExpiry } = classifyExpiry(b.expiryDate, now);
                const lineValue = b.qtyInStock * Number(b.costPrice);
                return (
                  <tr key={b.id} className="hover:bg-stone-50">
                    <td className="px-5 py-3 font-mono text-xs text-stone-900">{b.batchNo}</td>
                    <td className="px-5 py-3 text-stone-700">{formatDate(b.expiryDate)}</td>
                    <td className="px-5 py-3">
                      <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded ${expiryBadgeClass(status)}`}>
                        {expiryLabel(status, daysToExpiry)}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-stone-700">{formatInt(b.qtyInStock)}</td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-stone-700">{formatRs(Number(b.costPrice))}</td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-stone-700">{formatRs(lineValue)}</td>
                    {canWrite && (
                      <td className="px-5 py-3 text-right">
                        <Link
                          href={`/products/${product.id}/batches/${b.id}/edit`}
                          className="text-xs font-medium text-brand-700 hover:text-brand-900"
                        >
                          Edit
                        </Link>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function Kpi({
  label, value, accent = "default",
}: { label: string; value: string; accent?: "default" | "warn" | "danger" }) {
  const tone =
    accent === "danger" ? "text-red-700"   :
    accent === "warn"   ? "text-amber-700" :
                          "text-stone-900";
  return (
    <div className="bg-white rounded-2xl border border-stone-200 px-4 py-3">
      <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold">{label}</div>
      <div className={`text-lg font-semibold mt-0.5 font-mono ${tone}`}>{value}</div>
    </div>
  );
}

import Link from "next/link";
import { Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRs, formatInt } from "@/lib/format";

export const dynamic = "force-dynamic";

type Search = { q?: string; inactive?: string };

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const me = await requireRole("ADMIN", "WAREHOUSE", "ACCOUNTANT");
  const canWrite = me.activeRole === "ADMIN" || me.activeRole === "WAREHOUSE";
  const sp = await searchParams;

  const q = (sp.q ?? "").trim();
  const showInactive = sp.inactive === "1";

  const where: Prisma.ProductWhereInput = {
    ...(showInactive ? {} : { active: true }),
    ...(q ? { name: { contains: q, mode: "insensitive" } } : {}),
  };

  const products = await prisma.product.findMany({
    where,
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: {
      batches: {
        select: { qtyInStock: true, costPrice: true },
      },
    },
    take: 200,
  });

  // Aggregate stock for KPI strip and per-row totals.
  const rows = products.map((p) => {
    const totalQty   = p.batches.reduce((s, b) => s + b.qtyInStock, 0);
    const totalValue = p.batches.reduce((s, b) => s + b.qtyInStock * Number(b.costPrice), 0);
    return {
      ...p,
      batchCount: p.batches.length,
      totalQty,
      totalValue,
      lowStock: p.reorderLevel > 0 && totalQty < p.reorderLevel,
    };
  });

  const kpis = {
    skus:      rows.filter((r) => r.active).length,
    totalQty:  rows.reduce((s, r) => s + r.totalQty,   0),
    totalVal:  rows.reduce((s, r) => s + r.totalValue, 0),
    lowStock:  rows.filter((r) => r.active && r.lowStock).length,
  };

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-stone-900">Products</h1>
          <p className="text-sm text-stone-500 mt-1">Catalogue of SKUs. Batch-wise stock is tracked separately.</p>
        </div>
        {canWrite && (
          <Link
            href="/products/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white
                       hover:bg-brand-700 transition shadow-sm"
          >
            + Add Product
          </Link>
        )}
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <Kpi label="Active SKUs"          value={formatInt(kpis.skus)} />
        <Kpi label="Total units in stock" value={formatInt(kpis.totalQty)} />
        <Kpi label="Stock value (cost)"   value={formatRs(kpis.totalVal)} />
        <Kpi label="Low-stock SKUs"       value={formatInt(kpis.lowStock)} accent={kpis.lowStock > 0 ? "warn" : "default"} />
      </div>

      {/* Filters */}
      <form action="/products" method="get" className="flex items-center gap-3 mb-4">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search by product name…"
          className="flex-1 max-w-sm rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm
                     focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
        <label className="flex items-center gap-2 text-xs text-stone-600 select-none">
          <input
            type="checkbox"
            name="inactive"
            value="1"
            defaultChecked={showInactive}
            className="rounded border-stone-300 text-brand-700 focus:ring-brand-500"
          />
          Show inactive
        </label>
        <button
          type="submit"
          className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
        >
          Apply
        </button>
      </form>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
            <tr>
              <th className="text-left  font-semibold px-4 py-3">Product</th>
              <th className="text-left  font-semibold px-4 py-3">Unit</th>
              <th className="text-right font-semibold px-4 py-3">Retail</th>
              <th className="text-right font-semibold px-4 py-3">Wholesale</th>
              <th className="text-right font-semibold px-4 py-3">Reorder</th>
              <th className="text-right font-semibold px-4 py-3">In stock</th>
              <th className="text-right font-semibold px-4 py-3">Stock value</th>
              <th className="text-left  font-semibold px-4 py-3">Status</th>
              {canWrite && <th />}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rows.length === 0 && (
              <tr><td colSpan={canWrite ? 9 : 8} className="px-4 py-12 text-center text-stone-400">
                No products match these filters.
              </td></tr>
            )}
            {rows.map((p) => (
              <tr key={p.id} className="hover:bg-stone-50">
                <td className="px-4 py-3">
                  <Link href={`/products/${p.id}`} className="font-medium text-stone-900 hover:text-brand-700">
                    {p.name}
                  </Link>
                  <div className="text-xs text-stone-400">{p.batchCount} {p.batchCount === 1 ? "batch" : "batches"}</div>
                </td>
                <td className="px-4 py-3 text-stone-700">{p.unit}</td>
                <td className="px-4 py-3 text-right font-mono text-xs text-stone-700">{formatRs(Number(p.retailPrice))}</td>
                <td className="px-4 py-3 text-right font-mono text-xs text-stone-700">{formatRs(Number(p.wholesalePrice))}</td>
                <td className="px-4 py-3 text-right font-mono text-xs text-stone-500">{p.reorderLevel > 0 ? formatInt(p.reorderLevel) : "—"}</td>
                <td className={`px-4 py-3 text-right font-mono text-xs ${p.lowStock ? "text-amber-700 font-semibold" : "text-stone-700"}`}>
                  {formatInt(p.totalQty)}
                  {p.lowStock && <div className="text-[10px] text-amber-600 uppercase tracking-wide">low stock</div>}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs text-stone-700">{formatRs(p.totalValue)}</td>
                <td className="px-4 py-3">
                  {p.active
                    ? <span className="text-xs text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">Active</span>
                    : <span className="text-xs text-stone-500 bg-stone-100 px-2 py-0.5 rounded">Inactive</span>}
                </td>
                {canWrite && (
                  <td className="px-4 py-3 text-right">
                    <Link href={`/products/${p.id}/edit`} className="text-xs font-medium text-brand-700 hover:text-brand-900">
                      Edit
                    </Link>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!canWrite && (
        <p className="mt-3 text-xs text-stone-400">
          You can view products in read-only mode. Editing requires Admin or Warehouse role.
        </p>
      )}
    </div>
  );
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

import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRs, formatInt, formatDate } from "@/lib/format";
import { classifyExpiry, expiryBadgeClass, expiryLabel, type ExpiryStatus } from "@/lib/expiry";

export const dynamic = "force-dynamic";

type Tab = "ALL" | "NEAR" | "EXPIRED" | "LOW";
type Search = { tab?: string; q?: string };

const TABS: { key: Tab; label: string }[] = [
  { key: "ALL",     label: "All batches" },
  { key: "NEAR",    label: "Near expiry" },
  { key: "EXPIRED", label: "Expired" },
  { key: "LOW",     label: "Low stock SKUs" },
];

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  await requireRole("ADMIN", "WAREHOUSE", "ACCOUNTANT");
  const sp = await searchParams;
  const tab: Tab = (["ALL", "NEAR", "EXPIRED", "LOW"] as const).includes(sp.tab as Tab)
    ? (sp.tab as Tab) : "ALL";
  const q = (sp.q ?? "").trim();

  // Pull all batches with product info. Inventory rarely exceeds a few thousand
  // batches for a single distributor, so a full load is fine. We classify
  // expiry/low-stock client-side here and slice by tab.
  const [batches, products] = await Promise.all([
    prisma.batch.findMany({
      where: q ? { product: { name: { contains: q, mode: "insensitive" } } } : undefined,
      include: { product: true },
      orderBy: { expiryDate: "asc" },
    }),
    // For "low stock" tab we need per-product totals.
    prisma.product.findMany({
      where: { active: true },
      include: { batches: { select: { qtyInStock: true } } },
    }),
  ]);

  const now = new Date();

  // KPIs across ALL batches (not just current tab) — gives a true overview.
  let totalSkus = 0;
  let totalQty = 0;
  let totalValue = 0;
  let nearCount = 0;
  let expiredCount = 0;
  let nearValue = 0;
  let expiredValue = 0;
  for (const b of batches) {
    const { status } = classifyExpiry(b.expiryDate, now);
    const value = b.qtyInStock * Number(b.costPrice);
    totalQty += b.qtyInStock;
    totalValue += value;
    if (status === "NEAR" && b.qtyInStock > 0)    { nearCount++;    nearValue += value; }
    if (status === "EXPIRED" && b.qtyInStock > 0) { expiredCount++; expiredValue += value; }
  }
  totalSkus = new Set(batches.map((b) => b.productId)).size;

  const lowStockProducts = products.filter(
    (p) => p.reorderLevel > 0 && p.batches.reduce((s, b) => s + b.qtyInStock, 0) < p.reorderLevel,
  );

  // Filter rows by tab
  const filtered = batches.filter((b) => {
    const { status } = classifyExpiry(b.expiryDate, now);
    if (tab === "NEAR")    return status === "NEAR"    && b.qtyInStock > 0;
    if (tab === "EXPIRED") return status === "EXPIRED" && b.qtyInStock > 0;
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-stone-900">Inventory</h1>
          <p className="text-sm text-stone-500 mt-1">Batch-wise stock across all products. Critical for pharma.</p>
        </div>
        <Link
          href="/inventory/expiry-log"
          className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium
                     text-stone-700 hover:bg-stone-50 transition"
        >
          Expiry / Damage log →
        </Link>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
        <Kpi label="Active SKUs"      value={formatInt(totalSkus)} />
        <Kpi label="Units in stock"   value={formatInt(totalQty)} />
        <Kpi label="Stock value"      value={formatRs(totalValue)} />
        <Kpi label="Near-expiry value" value={formatRs(nearValue)}    sub={`${formatInt(nearCount)} batches`}    accent={nearCount    > 0 ? "warn"   : "default"} />
        <Kpi label="Expired value"     value={formatRs(expiredValue)} sub={`${formatInt(expiredCount)} batches`} accent={expiredCount > 0 ? "danger" : "default"} />
      </div>

      {/* Tabs + search */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3 mb-4">
        <div className="flex gap-1">
          {TABS.map((t) => {
            const active = tab === t.key;
            const count =
              t.key === "NEAR"    ? nearCount :
              t.key === "EXPIRED" ? expiredCount :
              t.key === "LOW"     ? lowStockProducts.length : 0;
            const href = `/inventory?tab=${t.key}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
            return (
              <Link key={t.key} href={href}
                className={`px-3 py-1.5 text-xs font-semibold uppercase tracking-wide rounded-lg transition
                  ${active ? "bg-brand-800 text-white"
                           : "bg-white text-stone-600 border border-stone-200 hover:border-stone-300"}`}>
                {t.label}
                {t.key !== "ALL" && count > 0 && (
                  <span className={`ml-1.5 inline-block min-w-[1.25rem] text-center px-1 rounded text-[10px]
                    ${active ? "bg-white/20" : "bg-stone-100"}`}>{count}</span>
                )}
              </Link>
            );
          })}
        </div>

        <form action="/inventory" method="get" className="flex-1 lg:max-w-sm flex gap-2">
          <input type="hidden" name="tab" value={tab} />
          <input
            name="q"
            defaultValue={q}
            placeholder="Search product…"
            className="flex-1 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm
                       focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </form>
      </div>

      {/* Body */}
      {tab === "LOW" ? (
        <LowStockTable products={lowStockProducts} />
      ) : (
        <BatchesTable
          rows={filtered.map((b) => {
            const c = classifyExpiry(b.expiryDate, now);
            return { batch: b, status: c.status, days: c.daysToExpiry };
          })}
        />
      )}
    </div>
  );
}

function Kpi({
  label, value, sub, accent = "default",
}: { label: string; value: string; sub?: string; accent?: "default" | "warn" | "danger" }) {
  const tone =
    accent === "danger" ? "text-red-700"   :
    accent === "warn"   ? "text-amber-700" :
                          "text-stone-900";
  return (
    <div className="bg-white rounded-2xl border border-stone-200 px-4 py-3">
      <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold">{label}</div>
      <div className={`text-lg font-semibold mt-0.5 font-mono ${tone}`}>{value}</div>
      {sub && <div className="text-[11px] text-stone-400 mt-0.5">{sub}</div>}
    </div>
  );
}

function BatchesTable({
  rows,
}: {
  rows: { batch: { id: string; productId: string; batchNo: string; expiryDate: Date; qtyInStock: number; costPrice: unknown; product: { name: string; unit: string } }; status: ExpiryStatus; days: number }[];
}) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
          <tr>
            <th className="text-left  font-semibold px-4 py-3">Product</th>
            <th className="text-left  font-semibold px-4 py-3">Batch no</th>
            <th className="text-left  font-semibold px-4 py-3">Expiry</th>
            <th className="text-left  font-semibold px-4 py-3">Status</th>
            <th className="text-right font-semibold px-4 py-3">Qty</th>
            <th className="text-right font-semibold px-4 py-3">Cost</th>
            <th className="text-right font-semibold px-4 py-3">Line value</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {rows.length === 0 && (
            <tr><td colSpan={7} className="px-4 py-12 text-center text-stone-400">No batches match this view.</td></tr>
          )}
          {rows.map(({ batch: b, status, days }) => {
            const lineValue = b.qtyInStock * Number(b.costPrice);
            return (
              <tr key={b.id} className="hover:bg-stone-50">
                <td className="px-4 py-3">
                  <Link href={`/products/${b.productId}`} className="font-medium text-stone-900 hover:text-brand-700">
                    {b.product.name}
                  </Link>
                  <div className="text-xs text-stone-400">{b.product.unit}</div>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-stone-900">{b.batchNo}</td>
                <td className="px-4 py-3 text-stone-700">{formatDate(b.expiryDate)}</td>
                <td className="px-4 py-3">
                  <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded ${expiryBadgeClass(status)}`}>
                    {expiryLabel(status, days)}
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs text-stone-700">{formatInt(b.qtyInStock)}</td>
                <td className="px-4 py-3 text-right font-mono text-xs text-stone-700">{formatRs(Number(b.costPrice))}</td>
                <td className="px-4 py-3 text-right font-mono text-xs text-stone-700">{formatRs(lineValue)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function LowStockTable({
  products,
}: {
  products: { id: string; name: string; unit: string; reorderLevel: number; batches: { qtyInStock: number }[] }[];
}) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
          <tr>
            <th className="text-left  font-semibold px-4 py-3">Product</th>
            <th className="text-right font-semibold px-4 py-3">In stock</th>
            <th className="text-right font-semibold px-4 py-3">Reorder at</th>
            <th className="text-right font-semibold px-4 py-3">Short by</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {products.length === 0 && (
            <tr><td colSpan={4} className="px-4 py-12 text-center text-stone-400">All stock above reorder levels.</td></tr>
          )}
          {products.map((p) => {
            const qty = p.batches.reduce((s, b) => s + b.qtyInStock, 0);
            const short = p.reorderLevel - qty;
            return (
              <tr key={p.id} className="hover:bg-stone-50">
                <td className="px-4 py-3">
                  <Link href={`/products/${p.id}`} className="font-medium text-stone-900 hover:text-brand-700">
                    {p.name}
                  </Link>
                  <div className="text-xs text-stone-400">{p.unit}</div>
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs text-amber-700 font-semibold">{formatInt(qty)}</td>
                <td className="px-4 py-3 text-right font-mono text-xs text-stone-700">{formatInt(p.reorderLevel)}</td>
                <td className="px-4 py-3 text-right font-mono text-xs text-red-700 font-semibold">{formatInt(short)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

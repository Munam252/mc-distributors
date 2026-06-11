import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRs, formatInt, formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ManufacturerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const me = await requireRole("ADMIN", "WAREHOUSE", "ACCOUNTANT");
  const canWrite = me.activeRole === "ADMIN" || me.activeRole === "WAREHOUSE";
  const { id } = await params;

  const m = await prisma.manufacturer.findUnique({
    where: { id },
    include: {
      products: {
        where: { active: true },
        orderBy: { name: "asc" },
        include: { batches: { select: { qtyInStock: true, costPrice: true } } },
      },
    },
  });
  if (!m) notFound();

  // KPIs
  const productCount = m.products.length;
  const totalStockUnits = m.products.reduce(
    (s, p) => s + p.batches.reduce((k, b) => k + b.qtyInStock, 0), 0,
  );
  const totalStockValue = m.products.reduce(
    (s, p) => s + p.batches.reduce((k, b) => k + b.qtyInStock * Number(b.costPrice), 0), 0,
  );

  return (
    <div className="max-w-5xl mx-auto">
      {/* Breadcrumbs */}
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/manufacturers" className="hover:text-brand-700">Manufacturers</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">{m.name}</span>
      </nav>

      {/* Header */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold text-stone-900">{m.name}</h1>
            {m.code && <span className="text-xs font-mono text-stone-500 bg-stone-100 px-2 py-0.5 rounded">{m.code}</span>}
            {!m.active && (
              <span className="text-xs text-stone-500 bg-stone-100 px-2 py-0.5 rounded uppercase tracking-wide">
                Inactive
              </span>
            )}
          </div>
          <div className="mt-1 text-sm text-stone-500 space-x-3">
            {m.phone && <span className="font-mono">📞 {m.phone}</span>}
            {m.email && <span className="font-mono text-xs">✉ {m.email}</span>}
          </div>
          {m.address && <div className="text-sm text-stone-500 mt-0.5">{m.address}</div>}
        </div>
        {canWrite && (
          <Link href={`/manufacturers/${id}/edit`}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium
                           text-stone-700 hover:bg-stone-50 transition">
            Edit
          </Link>
        )}
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <Kpi label="Products"          value={formatInt(productCount)} />
        <Kpi label="Units in stock"    value={formatInt(totalStockUnits)} />
        <Kpi label="Stock value (cost)" value={formatRs(totalStockValue)} />
        <Kpi label="Payment terms"     value={`${m.paymentTermsDays} days`} />
      </div>

      {/* Regulatory */}
      <Section title="Regulatory">
        <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
          <Row label="NTN"            value={m.ntn ?? "—"} />
          <Row label="STN"            value={m.stn ?? "—"} />
          <Row label="License #"      value={m.licenseNo ?? "—"} />
          <Row label="License expiry" value={m.licenseExpiry ? formatDate(m.licenseExpiry) : "—"} />
        </dl>
        {m.notes && (
          <>
            <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold mt-4">Notes</div>
            <div className="text-sm text-stone-600 mt-1 whitespace-pre-wrap">{m.notes}</div>
          </>
        )}
      </Section>

      {/* Products */}
      <Section title={`Products (${productCount})`}>
        {productCount === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-10
                          text-center text-stone-400 text-sm">
            No products linked yet. When you add a product, you can pick this manufacturer from the dropdown.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-xs uppercase tracking-wide text-stone-500 border-b border-stone-200">
              <tr>
                <th className="text-left  font-semibold py-2">Product</th>
                <th className="text-left  font-semibold py-2">Code</th>
                <th className="text-right font-semibold py-2">Stock</th>
                <th className="text-right font-semibold py-2">Stock value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {m.products.map((p) => {
                const qty   = p.batches.reduce((s, b) => s + b.qtyInStock, 0);
                const value = p.batches.reduce((s, b) => s + b.qtyInStock * Number(b.costPrice), 0);
                return (
                  <tr key={p.id}>
                    <td className="py-2">
                      <Link href={`/products/${p.id}`} className="text-stone-900 hover:text-brand-700">
                        {p.name}
                      </Link>
                      <div className="text-xs text-stone-400">{p.unit}</div>
                    </td>
                    <td className="py-2 font-mono text-xs text-stone-700">{p.code ?? "—"}</td>
                    <td className="py-2 text-right font-mono text-xs text-stone-700">{formatInt(qty)}</td>
                    <td className="py-2 text-right font-mono text-xs text-stone-900 font-semibold">{formatRs(value)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Section>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white rounded-2xl border border-stone-200 px-4 py-3">
      <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold">{label}</div>
      <div className="text-lg font-semibold mt-0.5 font-mono text-stone-900">{value}</div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-6 bg-white rounded-2xl border border-stone-200 p-5">
      <h2 className="text-sm font-semibold text-stone-900 mb-3">{title}</h2>
      {children}
    </section>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <>
      <dt className="text-xs uppercase tracking-wide text-stone-400 font-semibold self-center">{label}</dt>
      <dd className="text-stone-900 font-mono text-sm">{value}</dd>
    </>
  );
}

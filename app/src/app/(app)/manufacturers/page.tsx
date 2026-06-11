import Link from "next/link";
import { Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatInt } from "@/lib/format";

export const dynamic = "force-dynamic";

type Search = { q?: string; inactive?: string };

export default async function ManufacturersPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const me = await requireRole("ADMIN", "WAREHOUSE", "ACCOUNTANT");
  const canWrite = me.activeRole === "ADMIN" || me.activeRole === "WAREHOUSE";
  const sp = await searchParams;

  const q = (sp.q ?? "").trim();
  const showInactive = sp.inactive === "1";

  const where: Prisma.ManufacturerWhereInput = {
    ...(showInactive ? {} : { active: true }),
    ...(q ? { OR: [
      { name: { contains: q, mode: "insensitive" } },
      { code: { contains: q, mode: "insensitive" } },
    ] } : {}),
  };

  const mfgs = await prisma.manufacturer.findMany({
    where,
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { _count: { select: { products: true } } },
  });

  return (
    <div className="max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-stone-900">Manufacturers</h1>
          <p className="text-sm text-stone-500 mt-1">
            Brand owners / suppliers we buy stock from. Counterpart to Parties (who we sell to).
          </p>
        </div>
        {canWrite && (
          <Link href="/manufacturers/new"
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white
                           hover:bg-brand-700 transition shadow-sm">
            + Add Manufacturer
          </Link>
        )}
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
        <Kpi label="Manufacturers" value={formatInt(mfgs.filter((m) => m.active).length)} />
        <Kpi label="Products linked" value={formatInt(mfgs.reduce((s, m) => s + m._count.products, 0))} />
        <Kpi label="Inactive" value={formatInt(mfgs.filter((m) => !m.active).length)} />
      </div>

      {/* Filters */}
      <form action="/manufacturers" method="get" className="flex items-center gap-3 mb-4">
        <input name="q" defaultValue={q} placeholder="Search by name or code…"
               className="flex-1 max-w-sm rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm
                          focus:outline-none focus:ring-2 focus:ring-brand-500" />
        <label className="flex items-center gap-2 text-xs text-stone-600 select-none">
          <input type="checkbox" name="inactive" value="1" defaultChecked={showInactive}
                 className="rounded border-stone-300 text-brand-700 focus:ring-brand-500" />
          Show inactive
        </label>
        <button type="submit"
                className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50">
          Apply
        </button>
      </form>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
            <tr>
              <th className="text-left  font-semibold px-4 py-3">Name</th>
              <th className="text-left  font-semibold px-4 py-3">Code</th>
              <th className="text-left  font-semibold px-4 py-3">Phone</th>
              <th className="text-left  font-semibold px-4 py-3">NTN</th>
              <th className="text-right font-semibold px-4 py-3">Products</th>
              <th className="text-left  font-semibold px-4 py-3">Status</th>
              {canWrite && <th />}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {mfgs.length === 0 && (
              <tr><td colSpan={canWrite ? 7 : 6} className="px-4 py-12 text-center text-stone-400">
                No manufacturers match these filters.
              </td></tr>
            )}
            {mfgs.map((m) => (
              <tr key={m.id} className="hover:bg-stone-50">
                <td className="px-4 py-3">
                  <Link href={`/manufacturers/${m.id}`} className="font-medium text-stone-900 hover:text-brand-700">
                    {m.name}
                  </Link>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-stone-700">{m.code ?? "—"}</td>
                <td className="px-4 py-3 font-mono text-xs text-stone-700">{m.phone ?? "—"}</td>
                <td className="px-4 py-3 font-mono text-xs text-stone-700">{m.ntn ?? "—"}</td>
                <td className="px-4 py-3 text-right font-mono text-xs text-stone-700">
                  {formatInt(m._count.products)}
                </td>
                <td className="px-4 py-3">
                  {m.active
                    ? <span className="text-xs text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">Active</span>
                    : <span className="text-xs text-stone-500 bg-stone-100 px-2 py-0.5 rounded">Inactive</span>}
                </td>
                {canWrite && (
                  <td className="px-4 py-3 text-right">
                    <Link href={`/manufacturers/${m.id}/edit`} className="text-xs font-medium text-brand-700 hover:text-brand-900">
                      Edit
                    </Link>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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

import Link from "next/link";
import { PartyType, Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRs } from "@/lib/format";
import { PartyFilters } from "./PartyFilters";

export const dynamic = "force-dynamic";

type Search = {
  q?: string;
  type?: string;     // "RETAIL" | "WHOLESALE" | "" (all)
  route?: string;
  inactive?: string; // "1" to include inactive
};

export default async function PartiesPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  await requireRole("ADMIN", "ACCOUNTANT");
  const sp = await searchParams;

  const q          = (sp.q ?? "").trim();
  const typeFilter = sp.type === "RETAIL" || sp.type === "WHOLESALE" ? (sp.type as PartyType) : undefined;
  const routeF     = (sp.route ?? "").trim();
  const showInactive = sp.inactive === "1";

  const where: Prisma.PartyWhereInput = {
    ...(showInactive ? {} : { active: true }),
    ...(typeFilter ? { type: typeFilter } : {}),
    ...(routeF     ? { route: routeF } : {}),
    ...(q ? {
      OR: [
        { name:  { contains: q, mode: "insensitive" } },
        { phone: { contains: q } },
      ],
    } : {}),
  };

  // Fetch parties + the set of routes for the filter dropdown — in parallel.
  const [parties, routesRaw, totals] = await Promise.all([
    prisma.party.findMany({
      where,
      orderBy: [{ active: "desc" }, { name: "asc" }],
      take: 200,
    }),
    prisma.party.findMany({
      where: { active: true },
      select: { route: true },
      distinct: ["route"],
    }),
    prisma.party.groupBy({
      by: ["type"],
      where: { active: true },
      _count: { _all: true },
      _sum:   { balance: true },
    }),
  ]);

  const routes = routesRaw.map((r) => r.route).filter((r): r is string => !!r).sort();
  const totalRetail    = totals.find((t) => t.type === "RETAIL");
  const totalWholesale = totals.find((t) => t.type === "WHOLESALE");

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-stone-900">Parties</h1>
          <p className="text-sm text-stone-500 mt-1">Retail walk-ins and wholesale credit customers.</p>
        </div>
        <Link
          href="/parties/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white
                     hover:bg-brand-700 transition shadow-sm"
        >
          + Add Party
        </Link>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
        <KpiCard label="Wholesale parties"  value={String(totalWholesale?._count._all ?? 0)} />
        <KpiCard label="Retail parties"     value={String(totalRetail?._count._all ?? 0)} />
        <KpiCard label="Total outstanding"  value={formatRs(Number(totalWholesale?._sum.balance ?? 0) + Number(totalRetail?._sum.balance ?? 0))} />
      </div>

      {/* Filters */}
      <PartyFilters routes={routes} initial={{ q, type: sp.type ?? "", route: routeF, inactive: showInactive }} />

      {/* Table */}
      <div className="mt-4 bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
            <tr>
              <th className="text-left  font-semibold px-4 py-3">Name</th>
              <th className="text-left  font-semibold px-4 py-3">Phone</th>
              <th className="text-left  font-semibold px-4 py-3">Type</th>
              <th className="text-left  font-semibold px-4 py-3">Route</th>
              <th className="text-right font-semibold px-4 py-3">Credit limit</th>
              <th className="text-right font-semibold px-4 py-3">Balance</th>
              <th className="text-left  font-semibold px-4 py-3">Status</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {parties.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-12 text-center text-stone-400">No parties match these filters.</td></tr>
            )}
            {parties.map((p) => {
              const balance = Number(p.balance);
              const limit   = Number(p.creditLimit);
              const overLimit = limit > 0 && balance > limit;
              return (
                <tr key={p.id} className="hover:bg-stone-50">
                  <td className="px-4 py-3">
                    <Link href={`/parties/${p.id}`} className="font-medium text-stone-900 hover:text-brand-700">
                      {p.name}
                    </Link>
                    {p.address && <div className="text-xs text-stone-400 truncate max-w-xs">{p.address}</div>}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-stone-700">{p.phone ?? "—"}</td>
                  <td className="px-4 py-3"><TypeBadge type={p.type} /></td>
                  <td className="px-4 py-3 text-stone-700">{p.route ?? "—"}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-stone-700">
                    {limit > 0 ? formatRs(limit) : "—"}
                  </td>
                  <td className={`px-4 py-3 text-right font-mono text-xs ${overLimit ? "text-red-700 font-semibold" : "text-stone-700"}`}>
                    {formatRs(balance)}
                    {overLimit && <div className="text-[10px] text-red-600 uppercase tracking-wide">over limit</div>}
                  </td>
                  <td className="px-4 py-3">
                    {p.active
                      ? <span className="text-xs text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">Active</span>
                      : <span className="text-xs text-stone-500 bg-stone-100 px-2 py-0.5 rounded">Inactive</span>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/parties/${p.id}/edit`} className="text-xs font-medium text-brand-700 hover:text-brand-900">
                      Edit
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {parties.length >= 200 && (
        <p className="mt-3 text-xs text-stone-400">Showing first 200 results. Use filters to narrow down.</p>
      )}
    </div>
  );
}

function KpiCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white rounded-2xl border border-stone-200 px-4 py-3">
      <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold">{label}</div>
      <div className="text-lg font-semibold text-stone-900 mt-0.5 font-mono">{value}</div>
    </div>
  );
}

function TypeBadge({ type }: { type: PartyType }) {
  const cls = type === "WHOLESALE"
    ? "bg-brand-100 text-brand-800"
    : "bg-amber-100 text-amber-800";
  return (
    <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded ${cls}`}>
      {type === "WHOLESALE" ? "Wholesale" : "Retail"}
    </span>
  );
}

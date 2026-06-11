import Link from "next/link";
import { ExpiryEventType } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRs, formatInt, formatDate } from "@/lib/format";
import { classifyExpiry, expiryBadgeClass, expiryLabel } from "@/lib/expiry";

export const dynamic = "force-dynamic";

export default async function ExpiryDamageReport() {
  await requireRole("ADMIN", "ACCOUNTANT");

  const now = new Date();

  const [batches, eventTotals, recentEvents] = await Promise.all([
    prisma.batch.findMany({
      where: { qtyInStock: { gt: 0 } },
      include: { product: { select: { id: true, name: true, unit: true } } },
      orderBy: { expiryDate: "asc" },
    }),
    prisma.expiryLog.groupBy({
      by: ["type"],
      _sum: { value: true, qty: true },
    }),
    prisma.expiryLog.findMany({
      include: {
        batch: { include: { product: { select: { name: true, unit: true } } } },
      },
      orderBy: { date: "desc" },
      take: 10,
    }),
  ]);

  // Near / Expired stock still in inventory
  const nearRows:    typeof batches = [];
  const expiredRows: typeof batches = [];
  let nearValue = 0, expiredValue = 0;
  for (const b of batches) {
    const { status } = classifyExpiry(b.expiryDate, now);
    const value = b.qtyInStock * Number(b.costPrice);
    if (status === "NEAR")    { nearRows.push(b);    nearValue    += value; }
    if (status === "EXPIRED") { expiredRows.push(b); expiredValue += value; }
  }

  // Aggregate event totals by type
  const byType: Record<ExpiryEventType, { value: number; qty: number }> = {
    DAMAGED:             { value: 0, qty: 0 },
    RETURNED_TO_COMPANY: { value: 0, qty: 0 },
    LOSS:                { value: 0, qty: 0 },
  };
  for (const t of eventTotals) {
    byType[t.type as ExpiryEventType] = {
      value: Number(t._sum.value ?? 0),
      qty:   t._sum.qty ?? 0,
    };
  }
  const damageValue   = byType.DAMAGED.value;
  const returnedValue = byType.RETURNED_TO_COMPANY.value;
  const lossValue     = byType.LOSS.value;
  // Remaining Loss = stock still expired in inventory + damaged + loss − recovered via returns to supplier
  const remainingLoss = expiredValue + damageValue + lossValue - returnedValue;

  return (
    <div className="max-w-6xl mx-auto">
      {/* Breadcrumbs */}
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/reports" className="hover:text-brand-700">Reports</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">Expiry / Damage Stock</span>
      </nav>

      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-stone-900">Expiry / Damage Stock</h1>
        <p className="text-sm text-stone-500 mt-1">
          Snapshot as of {formatDate(now)}. Near-expiry threshold: 6 months.
        </p>
      </div>

      {/* KPI strip — exactly the 5 lines from CLAUDE.md */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
        <Kpi label="Near Expiry Stock"   value={formatRs(nearValue)}    sub={`${formatInt(nearRows.length)} batches`}    accent={nearRows.length    > 0 ? "warn"   : "default"} />
        <Kpi label="Expired Stock"       value={formatRs(expiredValue)} sub={`${formatInt(expiredRows.length)} batches`} accent={expiredRows.length > 0 ? "danger" : "default"} />
        <Kpi label="Damage Stock"        value={formatRs(damageValue)}   sub={`${formatInt(byType.DAMAGED.qty)} units`}             accent={damageValue   > 0 ? "danger" : "default"} />
        <Kpi label="Returned To Company" value={formatRs(returnedValue)} sub={`${formatInt(byType.RETURNED_TO_COMPANY.qty)} units`} accent={returnedValue > 0 ? "info"   : "default"} />
        <Kpi label="Remaining Loss"      value={formatRs(remainingLoss)} big accent={remainingLoss > 0 ? "danger" : "default"}
             hint="Expired + Damaged + Loss − Returned to company" />
      </div>

      {/* Expired detail */}
      <Section title={`Expired batches (${expiredRows.length})`} subtitle="Past expiry but still showing stock — these need to be returned or written off.">
        {expiredRows.length === 0 ? (
          <EmptyState>No expired stock 🎉</EmptyState>
        ) : (
          <BatchTable rows={expiredRows} now={now} />
        )}
      </Section>

      {/* Near-expiry detail */}
      <Section title={`Near-expiry batches (${nearRows.length})`} subtitle="Within 6 months of expiry — prioritise selling or return to company.">
        {nearRows.length === 0 ? (
          <EmptyState>No batches in the danger zone.</EmptyState>
        ) : (
          <BatchTable rows={nearRows} now={now} />
        )}
      </Section>

      {/* Recent events */}
      {recentEvents.length > 0 && (
        <Section title={`Recent expiry / damage events (${recentEvents.length})`}>
          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
                <tr>
                  <th className="text-left  font-semibold px-4 py-3">Date</th>
                  <th className="text-left  font-semibold px-4 py-3">Product</th>
                  <th className="text-left  font-semibold px-4 py-3">Batch</th>
                  <th className="text-left  font-semibold px-4 py-3">Type</th>
                  <th className="text-right font-semibold px-4 py-3">Qty</th>
                  <th className="text-right font-semibold px-4 py-3">Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {recentEvents.map((e) => (
                  <tr key={e.id} className="hover:bg-stone-50">
                    <td className="px-4 py-3 text-stone-700 whitespace-nowrap">{formatDate(e.date)}</td>
                    <td className="px-4 py-3 text-stone-900">{e.batch.product.name}</td>
                    <td className="px-4 py-3 font-mono text-xs">{e.batch.batchNo}</td>
                    <td className="px-4 py-3 text-xs text-stone-700">{e.type.replace(/_/g, " ")}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">{formatInt(e.qty)}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold">{formatRs(Number(e.value))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-stone-400">
            Manage events at <Link href="/inventory/expiry-log" className="text-brand-700 hover:underline">Inventory → Expiry / Damage Log</Link>.
          </p>
        </Section>
      )}
    </div>
  );
}

// ── helpers ─────────────────────────────────

function BatchTable({
  rows, now,
}: {
  rows: { id: string; productId: string; batchNo: string; expiryDate: Date; qtyInStock: number; costPrice: unknown; product: { id: string; name: string; unit: string } }[];
  now: Date;
}) {
  return (
    <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
          <tr>
            <th className="text-left  font-semibold px-4 py-3">Product</th>
            <th className="text-left  font-semibold px-4 py-3">Batch</th>
            <th className="text-left  font-semibold px-4 py-3">Expiry</th>
            <th className="text-left  font-semibold px-4 py-3">Status</th>
            <th className="text-right font-semibold px-4 py-3">Qty</th>
            <th className="text-right font-semibold px-4 py-3">Cost</th>
            <th className="text-right font-semibold px-4 py-3">Line value</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {rows.map((b) => {
            const { status, daysToExpiry } = classifyExpiry(b.expiryDate, now);
            const value = b.qtyInStock * Number(b.costPrice);
            return (
              <tr key={b.id} className="hover:bg-stone-50">
                <td className="px-4 py-3">
                  <Link href={`/products/${b.product.id}`} className="text-stone-900 hover:text-brand-700">
                    {b.product.name}
                  </Link>
                  <div className="text-xs text-stone-400">{b.product.unit}</div>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-stone-900">{b.batchNo}</td>
                <td className="px-4 py-3 text-stone-700">{formatDate(b.expiryDate)}</td>
                <td className="px-4 py-3">
                  <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded ${expiryBadgeClass(status)}`}>
                    {expiryLabel(status, daysToExpiry)}
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs">{formatInt(b.qtyInStock)}</td>
                <td className="px-4 py-3 text-right font-mono text-xs">{formatRs(Number(b.costPrice))}</td>
                <td className="px-4 py-3 text-right font-mono text-xs font-semibold">{formatRs(value)}</td>
              </tr>
            );
          })}
          <tr className="bg-stone-50 border-t-2 border-stone-300">
            <td colSpan={6} className="px-4 py-3 text-right text-sm font-semibold text-stone-900">Total</td>
            <td className="px-4 py-3 text-right font-mono text-base font-bold text-brand-800">
              {formatRs(rows.reduce((s, b) => s + b.qtyInStock * Number(b.costPrice), 0))}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-10
                    text-center text-stone-400 text-sm">
      {children}
    </div>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <header className="mb-2">
        <h2 className="text-sm font-semibold text-stone-700">{title}</h2>
        {subtitle && <p className="text-xs text-stone-500 mt-0.5">{subtitle}</p>}
      </header>
      {children}
    </section>
  );
}

function Kpi({
  label, value, sub, hint, big = false, accent = "default",
}: {
  label: string; value: string; sub?: string; hint?: string;
  big?: boolean; accent?: "default" | "warn" | "danger" | "info";
}) {
  const tone =
    accent === "danger" ? "text-red-700"   :
    accent === "warn"   ? "text-amber-700" :
    accent === "info"   ? "text-sky-700"   :
                          "text-stone-900";
  return (
    <div className="bg-white rounded-2xl border border-stone-200 px-4 py-3">
      <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold">{label}</div>
      <div className={`font-semibold mt-0.5 font-mono ${big ? "text-2xl font-bold" : "text-lg"} ${tone}`}>
        {value}
      </div>
      {sub  && <div className="text-[11px] text-stone-400 mt-0.5">{sub}</div>}
      {hint && <div className="text-[10px] text-stone-400 mt-1">{hint}</div>}
    </div>
  );
}

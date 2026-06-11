import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRs, formatDate, daysBetween } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function PartyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("ADMIN", "ACCOUNTANT");
  const { id } = await params;

  const party = await prisma.party.findUnique({ where: { id } });
  if (!party) notFound();

  // Recent ledger entries (last 50)
  const ledger = await prisma.ledgerEntry.findMany({
    where: { partyId: id },
    orderBy: { date: "desc" },
    take: 50,
  });

  // Aging — credit invoices that are still open (party balance > 0 and invoice POSTED).
  // For now we treat the full invoice total as open; partial payments come with the
  // Recovery module which will then write CREDIT ledger entries we'll subtract here.
  const openInvoices = await prisma.invoice.findMany({
    where: { partyId: id, paymentMode: "CREDIT", status: "POSTED" },
    select: { id: true, date: true, total: true },
    orderBy: { date: "asc" },
  });
  const aging = bucketAging(openInvoices);

  const balance     = Number(party.balance);
  const creditLimit = Number(party.creditLimit);
  const creditUsed  = creditLimit > 0 ? Math.min(100, Math.round((balance / creditLimit) * 100)) : 0;
  const overLimit   = creditLimit > 0 && balance > creditLimit;

  return (
    <div className="max-w-5xl mx-auto">
      {/* Breadcrumbs */}
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/parties" className="hover:text-brand-700">Parties</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">{party.name}</span>
      </nav>

      {/* Header */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold text-stone-900">{party.name}</h1>
            <TypeBadge type={party.type} />
            {!party.active && (
              <span className="text-xs text-stone-500 bg-stone-100 px-2 py-0.5 rounded uppercase tracking-wide">
                Inactive
              </span>
            )}
          </div>
          <div className="mt-1 text-sm text-stone-500 space-x-3">
            {party.route && <span>📍 {party.route}</span>}
            {party.phone && <span className="font-mono text-xs">📞 {party.phone}</span>}
          </div>
          {party.address && (
            <div className="text-sm text-stone-500 mt-0.5">{party.address}</div>
          )}
        </div>
        <Link
          href={`/parties/${id}/edit`}
          className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium
                     text-stone-700 hover:bg-stone-50 transition"
        >
          Edit
        </Link>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <Kpi label="Current balance"  value={formatRs(balance)} accent={overLimit ? "danger" : "default"} />
        <Kpi label="Credit limit"     value={creditLimit > 0 ? formatRs(creditLimit) : "—"} />
        <Kpi label="Credit used"
             value={creditLimit > 0 ? `${creditUsed}%` : "—"}
             accent={overLimit ? "danger" : creditUsed > 80 ? "warn" : "default"} />
        <Kpi label="Opening balance"  value={formatRs(Number(party.openingBalance))} />
      </div>

      {/* Aging */}
      <Section title="Aging" hint="Outstanding from credit invoices, bucketed by age.">
        <table className="w-full text-sm">
          <thead className="text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="text-left  font-semibold py-2">0–30 days</th>
              <th className="text-left  font-semibold py-2">31–60 days</th>
              <th className="text-left  font-semibold py-2">61–90 days</th>
              <th className="text-left  font-semibold py-2">90+ days</th>
              <th className="text-right font-semibold py-2">Open total</th>
            </tr>
          </thead>
          <tbody>
            <tr className="font-mono">
              <td className="py-2">{formatRs(aging.b30)}</td>
              <td className="py-2">{formatRs(aging.b60)}</td>
              <td className="py-2">{formatRs(aging.b90)}</td>
              <td className={`py-2 ${aging.b90plus > 0 ? "text-red-700 font-semibold" : ""}`}>{formatRs(aging.b90plus)}</td>
              <td className="py-2 text-right font-semibold">{formatRs(aging.total)}</td>
            </tr>
          </tbody>
        </table>
        {aging.total === 0 && (
          <p className="mt-3 text-xs text-stone-400">
            No open credit invoices. Aging will populate as wholesale credit sales are posted.
          </p>
        )}
      </Section>

      {/* Ledger */}
      <Section title={`Ledger (${ledger.length})`} hint="Most recent first.">
        {ledger.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-10
                          text-center text-stone-400 text-sm">
            No ledger entries yet. They appear automatically with credit sales and payment recovery.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-xs uppercase tracking-wide text-stone-500 border-b border-stone-200">
              <tr>
                <th className="text-left  font-semibold py-2">Date</th>
                <th className="text-left  font-semibold py-2">Reference</th>
                <th className="text-right font-semibold py-2">Debit</th>
                <th className="text-right font-semibold py-2">Credit</th>
                <th className="text-right font-semibold py-2">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {ledger.map((e) => (
                <tr key={e.id}>
                  <td className="py-2 text-stone-700 whitespace-nowrap">{formatDate(e.date)}</td>
                  <td className="py-2 text-stone-700">
                    <span className="text-[10px] uppercase tracking-wide text-stone-400 mr-2">{e.refType}</span>
                    {e.notes ?? ""}
                  </td>
                  <td className="py-2 text-right font-mono text-xs">{Number(e.debit)  > 0 ? formatRs(Number(e.debit))  : "—"}</td>
                  <td className="py-2 text-right font-mono text-xs">{Number(e.credit) > 0 ? formatRs(Number(e.credit)) : "—"}</td>
                  <td className="py-2 text-right font-mono text-xs font-semibold">{formatRs(Number(e.balance))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>
    </div>
  );
}

// ── helpers ─────────────────────────────────

function bucketAging(invoices: { date: Date; total: unknown }[]) {
  let b30 = 0, b60 = 0, b90 = 0, b90plus = 0;
  const today = new Date();
  for (const inv of invoices) {
    const age = daysBetween(inv.date, today);
    const amount = Number(inv.total);
    if      (age <= 30) b30     += amount;
    else if (age <= 60) b60     += amount;
    else if (age <= 90) b90     += amount;
    else                b90plus += amount;
  }
  return { b30, b60, b90, b90plus, total: b30 + b60 + b90 + b90plus };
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

function Section({
  title, hint, children,
}: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="mb-6 bg-white rounded-2xl border border-stone-200 p-5">
      <header className="flex items-baseline justify-between mb-3">
        <h2 className="text-sm font-semibold text-stone-900">{title}</h2>
        {hint && <span className="text-xs text-stone-400">{hint}</span>}
      </header>
      {children}
    </section>
  );
}

function TypeBadge({ type }: { type: "RETAIL" | "WHOLESALE" }) {
  const cls = type === "WHOLESALE"
    ? "bg-brand-100 text-brand-800"
    : "bg-amber-100 text-amber-800";
  return (
    <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded ${cls}`}>
      {type === "WHOLESALE" ? "Wholesale" : "Retail"}
    </span>
  );
}

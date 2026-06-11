import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRs, formatDate } from "@/lib/format";
import { endOfDay, isoDate, parseLocalDate, startOfDay, startOfMonth } from "@/lib/reports";

export const dynamic = "force-dynamic";

type Search = { from?: string; to?: string };

export default async function WholesaleVsRetailReport({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  await requireRole("ADMIN", "ACCOUNTANT");
  const sp = await searchParams;

  const today = new Date();
  const fromDate = sp.from ? parseLocalDate(sp.from) : startOfMonth(today);
  const toDate   = sp.to   ? parseLocalDate(sp.to)   : today;
  const from = startOfDay(fromDate);
  const to   = endOfDay(toDate);

  // Pull invoices + items (we need item-level cost for profit), payments, and returns.
  const [invoices, payments, returns] = await Promise.all([
    prisma.invoice.findMany({
      where: { date: { gte: from, lte: to }, status: { not: "CANCELLED" } },
      include: {
        items: { select: { qty: true, rate: true, costPrice: true } },
        party: { select: { type: true } },
      },
    }),
    prisma.payment.findMany({
      where: { date: { gte: from, lte: to } },
      include: { party: { select: { type: true } } },
    }),
    prisma.salesReturn.findMany({
      where: { date: { gte: from, lte: to } },
      include: {
        items:    { select: { qty: true, rate: true, costPrice: true } },
        invoice:  { select: { type: true } },  // channel comes from the original invoice
      },
    }),
  ]);

  // Sales by channel (gross — returns subtracted below).
  let retailSales = 0,    wholesaleSales = 0;
  let retailProfit = 0,   wholesaleProfit = 0;
  for (const inv of invoices) {
    const total  = Number(inv.total);
    const profit = inv.items.reduce(
      (s, it) => s + it.qty * (Number(it.rate) - Number(it.costPrice)),
      0,
    );
    if (inv.type === "RETAIL")    { retailSales    += total; retailProfit    += profit; }
    if (inv.type === "WHOLESALE") { wholesaleSales += total; wholesaleProfit += profit; }
  }

  // Subtract returns from the channel of the ORIGINAL invoice.
  // Profit reversal uses the snapshotted cost prices in the return items.
  for (const r of returns) {
    const total  = Number(r.total);
    const profit = r.items.reduce(
      (s, it) => s + it.qty * (Number(it.rate) - Number(it.costPrice)),
      0,
    );
    if (r.invoice.type === "RETAIL")    { retailSales    -= total; retailProfit    -= profit; }
    if (r.invoice.type === "WHOLESALE") { wholesaleSales -= total; wholesaleProfit -= profit; }
  }

  // Recovery by channel (party.type at the time of payment)
  let retailRecovery = 0, wholesaleRecovery = 0;
  for (const p of payments) {
    const a = Number(p.amount);
    if (p.party.type === "RETAIL")    retailRecovery    += a;
    if (p.party.type === "WHOLESALE") wholesaleRecovery += a;
  }

  return (
    <div className="max-w-6xl mx-auto">
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/reports" className="hover:text-brand-700">Reports</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">Wholesale vs Retail</span>
      </nav>

      {/* Header + date range */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-stone-900">Wholesale vs Retail</h1>
          <p className="text-sm text-stone-500 mt-1">
            From {formatDate(fromDate)} to {formatDate(toDate)}
          </p>
        </div>
        <form action="/reports/wholesale-vs-retail" method="get" className="flex items-end gap-2">
          <label className="flex flex-col">
            <span className="text-[11px] uppercase tracking-wide text-stone-500 font-semibold">From</span>
            <input type="date" name="from" defaultValue={isoDate(fromDate)} className={inpCls} />
          </label>
          <label className="flex flex-col">
            <span className="text-[11px] uppercase tracking-wide text-stone-500 font-semibold">To</span>
            <input type="date" name="to" defaultValue={isoDate(toDate)} className={inpCls} />
          </label>
          <button type="submit"
                  className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
            Apply
          </button>
        </form>
      </div>

      {/* Two channel cards side-by-side */}
      <div className="grid lg:grid-cols-2 gap-4">
        <ChannelCard
          title="Retail"
          accent="amber"
          sales={retailSales}
          recovery={retailRecovery}
          profit={retailProfit}
        />
        <ChannelCard
          title="Wholesale"
          accent="brand"
          sales={wholesaleSales}
          recovery={wholesaleRecovery}
          profit={wholesaleProfit}
        />
      </div>

      {/* Combined totals */}
      <div className="mt-6 bg-white rounded-2xl border border-stone-200 p-5">
        <h2 className="text-sm font-semibold text-stone-700 mb-3">Combined</h2>
        <div className="grid grid-cols-3 gap-3">
          <Kpi label="Total Sales"    value={formatRs(retailSales    + wholesaleSales)} />
          <Kpi label="Total Recovery" value={formatRs(retailRecovery + wholesaleRecovery)} />
          <Kpi label="Total Profit"   value={formatRs(retailProfit   + wholesaleProfit)} big />
        </div>
      </div>

      <p className="mt-4 text-xs text-stone-400">
        Profit is computed per invoice item as <code className="font-mono">qty × (rate − cost_price_at_sale)</code>.
        Cost prices are snapshotted at the time of sale so historical profit stays accurate even if batch costs change later.
      </p>
    </div>
  );
}

// ── helpers ─────────────────────────────────

function ChannelCard({
  title, accent, sales, recovery, profit,
}: {
  title: string;
  accent: "amber" | "brand";
  sales: number;
  recovery: number;
  profit: number;
}) {
  const headerCls = accent === "brand"
    ? "bg-brand-100 text-brand-800"
    : "bg-amber-100 text-amber-800";
  return (
    <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
      <div className={`px-5 py-3 border-b border-stone-100 ${headerCls}`}>
        <div className="text-sm font-bold uppercase tracking-wide">{title}</div>
      </div>
      <div className="p-5 space-y-3">
        <Row label={`${title} Sales`}    value={formatRs(sales)} />
        <Row label={`${title} Recovery`} value={formatRs(recovery)} />
        <div className="border-t border-stone-200 pt-3">
          <Row label={`${title} Profit`} value={formatRs(profit)} big />
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, big = false }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="flex items-baseline justify-between">
      <span className="text-xs uppercase tracking-wide text-stone-500 font-semibold">{label}</span>
      <span className={`font-mono ${big ? "text-xl text-brand-800 font-bold" : "text-base text-stone-900 font-semibold"}`}>
        {value}
      </span>
    </div>
  );
}

function Kpi({ label, value, big = false }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="bg-stone-50 rounded-2xl border border-stone-200 px-4 py-3">
      <div className="text-[11px] uppercase tracking-wide text-stone-400 font-semibold">{label}</div>
      <div className={`font-semibold mt-0.5 font-mono ${big ? "text-2xl text-brand-800 font-bold" : "text-lg text-stone-900"}`}>
        {value}
      </div>
    </div>
  );
}

const inpCls = "rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500";

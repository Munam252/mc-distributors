import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRs, formatInt, formatDate } from "@/lib/format";
import { classifyExpiry } from "@/lib/expiry";
import { endOfDay, startOfDay } from "@/lib/reports";
import { SalesTrendChart } from "./SalesTrendChart";
import { PAYMENT_LABEL } from "@/lib/sales";
import type { PaymentMode, RecoveryMode } from "@prisma/client";

const RECOVERY_LABEL: Record<RecoveryMode, string> = {
  CASH:   "Cash",
  ONLINE: "Online",
  CHEQUE: "Cheque",
};

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const me = await requireRole("ADMIN", "ACCOUNTANT");

  const now = new Date();
  const today = startOfDay(now);
  const endToday = endOfDay(now);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const fourteenDaysAgo = startOfDay(new Date(now.getTime() - 13 * 24 * 60 * 60 * 1000));

  // ── PARALLEL DATA FETCHES ──────────────────
  const [
    invoicesToday,
    paymentsToday,
    monthInvoices,
    monthPayments,
    parties,
    batches,
    products,
    recentInvoices,
    recentPayments,
    recentReturns,
    trendInvoices,
    pendingOrders,
  ] = await Promise.all([
    prisma.invoice.findMany({
      where: { date: { gte: today, lte: endToday }, status: { not: "CANCELLED" } },
      select: { type: true, total: true, paymentMode: true },
    }),
    prisma.payment.findMany({
      where: { date: { gte: today, lte: endToday } },
      select: { amount: true, mode: true },
    }),
    prisma.invoice.findMany({
      where: { date: { gte: monthStart, lte: endToday }, status: { not: "CANCELLED" } },
      select: { items: { select: { qty: true, rate: true, costPrice: true } } },
    }),
    prisma.payment.findMany({
      where: { date: { gte: monthStart, lte: endToday } },
      select: { amount: true },
    }),
    prisma.party.findMany({
      where: { active: true },
      select: { id: true, name: true, balance: true, creditLimit: true, type: true },
    }),
    prisma.batch.findMany({
      where: { qtyInStock: { gt: 0 } },
      include: { product: { select: { id: true, name: true, reorderLevel: true } } },
    }),
    prisma.product.findMany({
      where: { active: true },
      include: { batches: { select: { qtyInStock: true } } },
    }),
    prisma.invoice.findMany({
      take: 6, orderBy: { date: "desc" },
      include: { party: { select: { name: true } } },
    }),
    prisma.payment.findMany({
      take: 6, orderBy: { date: "desc" },
      include: { party: { select: { name: true } } },
    }),
    prisma.salesReturn.findMany({
      take: 4, orderBy: { date: "desc" },
      include: { party: { select: { name: true } } },
    }),
    prisma.invoice.findMany({
      where: { date: { gte: fourteenDaysAgo, lte: endToday }, status: { not: "CANCELLED" } },
      select: { date: true, type: true, total: true },
      orderBy: { date: "asc" },
    }),
    prisma.order.groupBy({
      by: ["status"],
      where: { status: { in: ["BOOKED", "APPROVED"] } },
      _count: { _all: true },
    }),
  ]);

  // ── KPIs ───────────────────────────────────
  const todaySales        = invoicesToday.reduce((s, i) => s + Number(i.total), 0);
  const todayInvoiceCount = invoicesToday.length;
  const todayRecovery     = paymentsToday.reduce((s, p) => s + Number(p.amount), 0);
  const mtdProfit         = monthInvoices.reduce(
    (s, inv) => s + inv.items.reduce(
      (k, it) => k + it.qty * (Number(it.rate) - Number(it.costPrice)), 0,
    ), 0,
  );
  const mtdSales          = monthInvoices.reduce(
    (s, inv) => s + inv.items.reduce((k, it) => k + it.qty * Number(it.rate), 0),
    0,
  );
  const mtdRecovery       = monthPayments.reduce((s, p) => s + Number(p.amount), 0);
  const totalReceivables  = parties.reduce((s, p) => s + Number(p.balance), 0);

  // Orders awaiting attention
  const booked   = pendingOrders.find((o) => o.status === "BOOKED")?._count._all   ?? 0;
  const approved = pendingOrders.find((o) => o.status === "APPROVED")?._count._all ?? 0;
  const pendingOrderCount = booked + approved;

  // Near-expiry / expired value
  let nearValue = 0, expiredValue = 0, expiredCount = 0, nearCount = 0;
  for (const b of batches) {
    const { status } = classifyExpiry(b.expiryDate, now);
    const v = b.qtyInStock * Number(b.costPrice);
    if (status === "NEAR")    { nearValue    += v; nearCount++; }
    if (status === "EXPIRED") { expiredValue += v; expiredCount++; }
  }

  // ── Alerts ─────────────────────────────────
  const overLimit = parties.filter(
    (p) => Number(p.creditLimit) > 0 && Number(p.balance) > Number(p.creditLimit),
  );
  const lowStock = products
    .map((p) => ({ id: p.id, name: p.name, reorderLevel: p.reorderLevel, total: p.batches.reduce((s, b) => s + b.qtyInStock, 0) }))
    .filter((p) => p.reorderLevel > 0 && p.total < p.reorderLevel);

  // ── Trend (last 14 days) ───────────────────
  const trend = buildTrend(fourteenDaysAgo, 14, trendInvoices);

  // ── Recent activity (merge + sort + slice) ─
  type Event = { kind: "INVOICE" | "PAYMENT" | "RETURN"; id: string; date: Date; party: string; amount: number; tag?: string; href: string };
  const events: Event[] = [
    ...recentInvoices.map<Event>((i) => ({
      kind: "INVOICE", id: i.id, date: i.date, party: i.party.name,
      amount: Number(i.total), tag: PAYMENT_LABEL[i.paymentMode as PaymentMode],
      href: `/sales/${i.id}`,
    })),
    ...recentPayments.map<Event>((p) => ({
      kind: "PAYMENT", id: p.id, date: p.date, party: p.party.name,
      amount: Number(p.amount), tag: RECOVERY_LABEL[p.mode as RecoveryMode],
      href: `/recovery`,
    })),
    ...recentReturns.map<Event>((r) => ({
      kind: "RETURN", id: r.id, date: r.date, party: r.party.name,
      amount: Number(r.total),
      href: `/sales/${r.invoiceId}`,
    })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, 8);

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-stone-900">Welcome back, {me.name.split(" ")[0]}</h1>
        <p className="text-sm text-stone-500 mt-1">
          Snapshot for {formatDate(now)} · {todayInvoiceCount} {todayInvoiceCount === 1 ? "invoice" : "invoices"} so far today.
        </p>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 mb-6">
        <Kpi label="Today's sales"     value={formatRs(todaySales)}    sub={`${todayInvoiceCount} invoices`} />
        <Kpi label="Today's recovery"  value={formatRs(todayRecovery)} />
        <Kpi label="MTD profit"        value={formatRs(mtdProfit)}     sub={`from ${formatRs(mtdSales)} sales`} />
        <Kpi label="Outstanding"       value={formatRs(totalReceivables)} sub={`${parties.filter((p) => Number(p.balance) > 0).length} parties owe`} />
        <Kpi label="Pending orders"    value={formatInt(pendingOrderCount)} sub={`${booked} booked · ${approved} approved`}
             accent={pendingOrderCount > 0 ? "warn" : "default"} />
        <Kpi label="Near-expiry value" value={formatRs(nearValue)}     sub={`${formatInt(nearCount)} batches`} accent={nearCount > 0 ? "warn" : "default"} />
      </div>

      {/* Trend chart */}
      <Section title="Sales — last 14 days" subtitle="Daily totals, stacked by channel.">
        <div className="bg-white rounded-2xl border border-stone-200 p-5">
          <SalesTrendChart days={trend} />
        </div>
      </Section>

      {/* Two-column: alerts | activity */}
      <div className="grid lg:grid-cols-2 gap-6 mt-6">
        {/* Alerts */}
        <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
          <header className="px-5 py-3 border-b border-stone-100 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-stone-900">Alerts</h2>
            <span className="text-xs text-stone-400">Things needing attention</span>
          </header>
          <div className="divide-y divide-stone-100">
            <AlertGroup
              kind="danger"
              title={`${overLimit.length} ${overLimit.length === 1 ? "party is" : "parties are"} over their credit limit`}
              empty="All parties within their credit limits."
              items={overLimit.slice(0, 4).map((p) => ({
                href:   `/parties/${p.id}`,
                label:  p.name,
                value:  `${formatRs(Number(p.balance))} / ${formatRs(Number(p.creditLimit))}`,
              }))}
              link={overLimit.length > 4 ? { href: "/parties", label: `+ ${overLimit.length - 4} more` } : undefined}
            />
            <AlertGroup
              kind="warn"
              title={`${expiredCount} expired ${expiredCount === 1 ? "batch is" : "batches are"} still in stock`}
              empty="No expired batches sitting in inventory."
              items={[]}
              valueText={expiredCount > 0 ? formatRs(expiredValue) : undefined}
              link={expiredCount > 0 ? { href: "/reports/expiry-damage", label: "View report" } : undefined}
            />
            <AlertGroup
              kind="warn"
              title={`${lowStock.length} ${lowStock.length === 1 ? "SKU is" : "SKUs are"} below reorder level`}
              empty="All stock above reorder levels."
              items={lowStock.slice(0, 4).map((p) => ({
                href:  `/products/${p.id}`,
                label: p.name,
                value: `${formatInt(p.total)} / ${formatInt(p.reorderLevel)}`,
              }))}
              link={lowStock.length > 4 ? { href: "/inventory?tab=LOW", label: `+ ${lowStock.length - 4} more` } : undefined}
            />
          </div>
        </div>

        {/* Recent activity */}
        <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
          <header className="px-5 py-3 border-b border-stone-100 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-stone-900">Recent activity</h2>
            <span className="text-xs text-stone-400">Latest 8 events</span>
          </header>
          {events.length === 0 ? (
            <div className="p-10 text-center text-stone-400 text-sm">
              No activity yet. Start with a new invoice or payment.
            </div>
          ) : (
            <ul className="divide-y divide-stone-100">
              {events.map((e, i) => (
                <li key={`${e.kind}-${e.id}-${i}`}>
                  <Link href={e.href} className="flex items-center gap-3 px-5 py-3 hover:bg-stone-50">
                    <EventTag kind={e.kind} />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm text-stone-900 truncate">{e.party}</div>
                      <div className="text-xs text-stone-500">
                        {formatDate(e.date)}{e.tag && <> · {e.tag}</>}
                      </div>
                    </div>
                    <span className={`font-mono text-xs font-semibold whitespace-nowrap
                      ${e.kind === "PAYMENT" ? "text-emerald-700"
                       : e.kind === "RETURN" ? "text-amber-700"
                                              : "text-stone-900"}`}>
                      {e.kind === "PAYMENT" ? "+ " : e.kind === "RETURN" ? "– " : ""}
                      {formatRs(e.amount)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Quick links to reports */}
      <div className="mt-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <QuickLink href="/reports/daily-sales"          n="4" label="Daily Sales" />
        <QuickLink href="/reports/daily-recovery"       n="3" label="Daily Recovery" />
        <QuickLink href="/reports/wholesale-vs-retail"  n="1" label="Wholesale vs Retail" />
        <QuickLink href="/reports/expiry-damage"        n="2" label="Expiry / Damage" />
      </div>

      {/* MTD recap */}
      <p className="mt-6 text-xs text-stone-400">
        Month to date · Sales {formatRs(mtdSales)} · Recovery {formatRs(mtdRecovery)} · Profit {formatRs(mtdProfit)}.
      </p>
    </div>
  );
}

// ── helpers ─────────────────────────────────

function buildTrend(
  start: Date,
  numDays: number,
  invoices: { date: Date; type: string; total: unknown }[],
): { date: Date; retail: number; wholesale: number }[] {
  // Build buckets keyed by YYYY-MM-DD in local time.
  const out: { date: Date; retail: number; wholesale: number }[] = [];
  const bucket = new Map<string, { retail: number; wholesale: number }>();
  const keyOf = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  for (let i = 0; i < numDays; i++) {
    const d = new Date(start.getTime() + i * 24 * 60 * 60 * 1000);
    bucket.set(keyOf(d), { retail: 0, wholesale: 0 });
    out.push({ date: d, retail: 0, wholesale: 0 });
  }
  for (const inv of invoices) {
    const k = keyOf(new Date(inv.date));
    const b = bucket.get(k);
    if (!b) continue;
    const t = Number(inv.total);
    if (inv.type === "RETAIL")    b.retail    += t;
    if (inv.type === "WHOLESALE") b.wholesale += t;
  }
  // Merge back to ordered array
  for (const row of out) {
    const b = bucket.get(keyOf(row.date))!;
    row.retail    = b.retail;
    row.wholesale = b.wholesale;
  }
  return out;
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="mb-2">
      <header className="mb-2">
        <h2 className="text-sm font-semibold text-stone-700">{title}</h2>
        {subtitle && <p className="text-xs text-stone-500 mt-0.5">{subtitle}</p>}
      </header>
      {children}
    </section>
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

function AlertGroup({
  kind, title, empty, items, link, valueText,
}: {
  kind: "danger" | "warn";
  title: string;
  empty: string;
  items: { href: string; label: string; value: string }[];
  link?: { href: string; label: string };
  valueText?: string;
}) {
  const dot = kind === "danger" ? "bg-red-500" : "bg-amber-500";
  const isEmpty = items.length === 0 && !valueText;
  return (
    <div className="px-5 py-4">
      <div className="flex items-start gap-2">
        <span className={`inline-block h-2 w-2 rounded-full mt-1.5 ${isEmpty ? "bg-stone-200" : dot}`} />
        <div className="flex-1">
          <div className={`text-sm ${isEmpty ? "text-stone-500" : "text-stone-900 font-medium"}`}>
            {isEmpty ? empty : title}
          </div>
          {valueText && !isEmpty && (
            <div className="mt-1 text-xs text-stone-500 font-mono">{valueText}</div>
          )}
          {items.length > 0 && (
            <ul className="mt-2 space-y-1">
              {items.map((it) => (
                <li key={it.label}>
                  <Link href={it.href} className="flex items-center justify-between text-xs hover:text-brand-700">
                    <span className="truncate text-stone-700">{it.label}</span>
                    <span className="font-mono text-stone-500 ml-3">{it.value}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {link && (
            <Link href={link.href} className="mt-2 inline-block text-xs font-medium text-brand-700 hover:text-brand-900">
              {link.label} →
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

function EventTag({ kind }: { kind: "INVOICE" | "PAYMENT" | "RETURN" }) {
  const cls =
    kind === "PAYMENT" ? "bg-emerald-100 text-emerald-800" :
    kind === "RETURN"  ? "bg-amber-100   text-amber-800"   :
                         "bg-brand-100   text-brand-800";
  return (
    <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded ${cls} shrink-0`}>
      {kind === "PAYMENT" ? "Pay" : kind === "RETURN" ? "Ret" : "Inv"}
    </span>
  );
}

function QuickLink({ href, n, label }: { href: string; n: string; label: string }) {
  return (
    <Link
      href={href}
      className="bg-white rounded-2xl border border-stone-200 p-4 flex items-center gap-3
                 hover:border-brand-400 hover:shadow-sm transition group"
    >
      <div className="h-9 w-9 rounded-lg bg-brand-100 text-brand-800
                      grid place-items-center font-bold font-mono text-sm">{n}</div>
      <div className="text-sm font-medium text-stone-900 group-hover:text-brand-700">{label}</div>
      <span className="ml-auto text-stone-400 group-hover:text-brand-700">→</span>
    </Link>
  );
}


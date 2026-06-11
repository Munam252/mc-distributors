import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { COMPANY } from "@/lib/company";
import { formatRs, formatInt, formatDate } from "@/lib/format";
import {
  endOfDay,
  isoDate,
  parseLocalDate,
  startOfDay,
  startOfMonth,
} from "@/lib/reports";
import { computeStatsForSalesman, getCommissionConfig } from "../../queries";
import { PrintButton } from "@/app/(app)/sales/[id]/print/PrintButton";

export const dynamic = "force-dynamic";

type Search = { from?: string; to?: string };

export default async function SalesmanPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Search>;
}) {
  await requireRole("ADMIN");
  const { id } = await params;
  const sp = await searchParams;

  const today = new Date();
  const fromDate = sp.from ? parseLocalDate(sp.from) : startOfMonth(today);
  const toDate   = sp.to   ? parseLocalDate(sp.to)   : today;
  const from = startOfDay(fromDate);
  const to   = endOfDay(toDate);

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || !user.roles.includes("SALESMAN")) notFound();

  const config = await getCommissionConfig();
  const stats  = await computeStatsForSalesman({ user, from, to, config });

  // All invoice items the salesman contributed to in the period — these power
  // the detail table AND the per-product roll-up. We join up to the parent
  // invoice for date/party/no/payment mode.
  const items = await prisma.invoiceItem.findMany({
    where: {
      salesmanId: id,
      invoice:    { date: { gte: from, lte: to }, status: { not: "CANCELLED" } },
    },
    include: {
      product: { select: { name: true, unit: true, code: true } },
      batch:   { select: { batchNo: true } },
      invoice: {
        select: {
          id: true, invoiceNo: true, date: true, paymentMode: true, type: true,
          party: { select: { name: true } },
        },
      },
    },
    orderBy: [{ invoice: { date: "asc" } }],
  });

  // Group by invoice for the detail table (multi-line invoices condense well).
  type InvGroup = {
    id: string; no: string; date: Date; partyName: string;
    paymentMode: string; type: string;
    lines: typeof items;
    total: number;
  };
  const grouped = new Map<string, InvGroup>();
  for (const it of items) {
    let g = grouped.get(it.invoice.id);
    if (!g) {
      g = {
        id:          it.invoice.id,
        no:          it.invoice.invoiceNo,
        date:        it.invoice.date,
        partyName:   it.invoice.party.name,
        paymentMode: it.invoice.paymentMode,
        type:        it.invoice.type,
        lines:       [] as unknown as typeof items,
        total:       0,
      };
      grouped.set(it.invoice.id, g);
    }
    g.lines.push(it);
    g.total += Number(it.amount);
  }
  const invoiceGroups = [...grouped.values()];

  // Per-product roll-up — top sellers for this salesman in the period
  const byProduct = new Map<string, { name: string; unit: string; qty: number; amount: number }>();
  for (const it of items) {
    const key = it.productId;
    if (!byProduct.has(key)) {
      byProduct.set(key, { name: it.product.name, unit: it.product.unit, qty: 0, amount: 0 });
    }
    const row = byProduct.get(key)!;
    row.qty    += it.qty;
    row.amount += Number(it.amount);
  }
  const productRows = [...byProduct.values()].sort((a, b) => b.amount - a.amount);

  return (
    <>
      {/* Top toolbar — hidden when printing */}
      <div data-print-hide className="max-w-5xl mx-auto flex items-center justify-between mb-4">
        <Link href={`/salesmen/${id}?from=${isoDate(fromDate)}&to=${isoDate(toDate)}`}
              className="inline-flex items-center gap-1 text-sm text-stone-500 hover:text-brand-700">
          ← Back to salesman page
        </Link>
        <PrintButton />
      </div>

      {/* PRINT AREA */}
      <article
        className="mx-auto bg-white text-stone-900
                   shadow border border-stone-200 p-8 text-[11px] leading-tight
                   max-w-5xl print:shadow-none print:border-0 print:p-0 print:max-w-none"
        style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
      >
        {/* HEADER */}
        <header className="border-b-2 border-stone-900 pb-3 mb-3 grid grid-cols-[80px_1fr_180px] gap-4 items-start">
          <div className="border border-stone-300 h-20 w-20 grid place-items-center">
            <span className="text-[28px] font-extrabold tracking-tight">
              <span className="text-stone-900">M</span>
              <span className="text-emerald-600">&amp;</span>
              <span className="text-stone-900">C</span>
            </span>
          </div>
          <div className="text-center">
            <h1 className="text-[22px] font-extrabold tracking-tight leading-none">{COMPANY.name}</h1>
            <div className="text-[10px] text-stone-600 mt-1">{COMPANY.address}</div>
            <div className="text-[11px] font-semibold mt-2">Phone# {COMPANY.phone}</div>
            <div className="mt-2 inline-block border border-stone-900 px-6 py-0.5 text-sm font-bold">
              Salesman Sales Report
            </div>
          </div>
          <div className="text-[10px] text-right space-y-0.5">
            <div>DSL: <span className="font-semibold">{COMPANY.dsl}</span></div>
            <div>STN: <span className="font-semibold">{COMPANY.stn}</span></div>
            <div>NTN: <span className="font-semibold">{COMPANY.ntn}</span></div>
          </div>
        </header>

        {/* Salesman + period */}
        <section className="grid grid-cols-[1fr_1fr] gap-4 mb-4 text-[11px] border-b border-stone-300 pb-3">
          <div>
            <div className="text-[10px] uppercase tracking-wide text-stone-500 font-semibold">Salesman</div>
            <div className="text-base font-semibold text-stone-900">{user.name}</div>
            <div className="text-stone-600">Route: <strong className="text-stone-800">{user.route ?? "—"}</strong></div>
            {user.email && <div className="text-stone-500 font-mono text-[10px]">{user.email}</div>}
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wide text-stone-500 font-semibold">Period</div>
            <div className="text-base font-semibold text-stone-900">
              {formatDate(fromDate)} — {formatDate(toDate)}
            </div>
            <div className="text-stone-500">
              {daysBetween(fromDate, toDate)} days · Report generated {formatDate(today)}
            </div>
          </div>
        </section>

        {/* KPI strip */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
          <KpiBox label="Orders booked"    value={formatInt(stats.ordersBooked)} sub={`${stats.ordersDispatched} dispatched`} />
          <KpiBox label="Net sales"        value={formatRs(stats.netSales)} />
          <KpiBox label="Recovery"         value={formatRs(stats.recovery)} />
          <KpiBox label={stats.target > 0 ? "Achievement" : "Target"}
                  value={stats.target > 0 ? `${stats.achievementPct.toFixed(0)}%` : "—"}
                  sub={stats.target > 0 ? `vs ${formatRs(stats.target)}` : "no target set"} />
        </section>

        {/* Detail — invoices */}
        <section className="mb-4">
          <h2 className="text-sm font-semibold text-stone-900 mb-2">
            Invoices in period ({invoiceGroups.length})
          </h2>
          {invoiceGroups.length === 0 ? (
            <div className="rounded-lg border border-dashed border-stone-300 p-6 text-center text-stone-400 text-xs">
              No sales attributed to this salesman in the selected period.
            </div>
          ) : (
            <table className="w-full text-[10.5px] border-collapse">
              <thead className="border-b-2 border-stone-900">
                <tr className="text-left">
                  <th className="py-1 pr-2 w-20">Invoice</th>
                  <th className="py-1 pr-2 w-20">Date</th>
                  <th className="py-1 pr-2">Party</th>
                  <th className="py-1 pr-2">Product (batch)</th>
                  <th className="py-1 px-1 text-right w-12">Qty</th>
                  <th className="py-1 px-1 text-right w-16">Rate</th>
                  <th className="py-1 pl-1 text-right w-20">Amount</th>
                </tr>
              </thead>
              <tbody>
                {invoiceGroups.map((g) => (
                  <InvoiceBlock key={g.id} g={g} />
                ))}
                {/* Grand total */}
                <tr className="border-t-2 border-stone-900">
                  <td colSpan={5} className="py-2 pr-2 text-right font-semibold">
                    Total ({invoiceGroups.length} invoice{invoiceGroups.length === 1 ? "" : "s"})
                  </td>
                  <td></td>
                  <td className="py-2 pl-1 text-right font-mono text-[12px] font-bold">{fmtN(stats.netSales)}</td>
                </tr>
              </tbody>
            </table>
          )}
        </section>

        {/* Per-product summary */}
        {productRows.length > 0 && (
          <section className="mb-4">
            <h2 className="text-sm font-semibold text-stone-900 mb-2">
              Product summary ({productRows.length} {productRows.length === 1 ? "product" : "products"})
            </h2>
            <table className="w-full text-[10.5px] border-collapse">
              <thead className="border-b-2 border-stone-900">
                <tr className="text-left">
                  <th className="py-1 pr-2 w-10">#</th>
                  <th className="py-1 pr-2">Product</th>
                  <th className="py-1 px-1 text-right w-16">Units sold</th>
                  <th className="py-1 pl-1 text-right w-24">Total value</th>
                </tr>
              </thead>
              <tbody>
                {productRows.map((p, i) => (
                  <tr key={p.name}>
                    <td className="py-1 pr-2 text-stone-500 font-mono text-[10px]">{i + 1}</td>
                    <td className="py-1 pr-2">{p.name} <span className="text-stone-500">({p.unit})</span></td>
                    <td className="py-1 px-1 text-right font-mono">{formatInt(p.qty)}</td>
                    <td className="py-1 pl-1 text-right font-mono font-semibold">{fmtN(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* Signature block */}
        <footer className="mt-6 pt-3 border-t border-stone-300 grid grid-cols-2 gap-12 text-[10px]">
          <div>
            <div className="h-10 border-b border-stone-400" />
            <div className="mt-1 text-stone-700">Salesman signature ({user.name})</div>
          </div>
          <div>
            <div className="h-10 border-b border-stone-400" />
            <div className="mt-1 text-stone-700">Authorised signatory (For {COMPANY.name})</div>
          </div>
        </footer>

        {/* Print credits */}
        <div className="mt-6 border-t border-stone-300 pt-2 flex justify-between text-[8.5px] text-stone-500">
          <div>
            <div>Powered By: {COMPANY.footerPoweredBy}</div>
          </div>
          <div className="text-right">
            <div>Generated: {formatDate(today)} {today.toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit", hour12: true })}</div>
          </div>
        </div>
      </article>
    </>
  );
}

// ── helpers ─────────────────────────────────

function InvoiceBlock({
  g,
}: {
  g: {
    id: string; no: string; date: Date; partyName: string; paymentMode: string; type: string;
    lines: { id: string; qty: number; rate: unknown; amount: unknown;
      product: { name: string; unit: string; code: string | null };
      batch:   { batchNo: string };
    }[];
    total: number;
  };
}) {
  return (
    <>
      {g.lines.map((ln, i) => (
        <tr key={ln.id} className={i === 0 ? "border-t border-stone-200" : ""}>
          <td className="py-1 pr-2 font-mono text-[10px]">{i === 0 ? g.no : ""}</td>
          <td className="py-1 pr-2 text-stone-700">{i === 0 ? fmtDdMmYyyy(g.date) : ""}</td>
          <td className="py-1 pr-2">{i === 0 ? g.partyName : ""}{i === 0 && (
            <div className="text-[9px] text-stone-400">
              {g.type} · {g.paymentMode}
            </div>
          )}</td>
          <td className="py-1 pr-2">
            {ln.product.code && <span className="font-mono text-[9px] text-stone-500 mr-1">{ln.product.code}</span>}
            {ln.product.name}
            <span className="text-stone-500"> ({ln.batch.batchNo})</span>
          </td>
          <td className="py-1 px-1 text-right font-mono">{ln.qty}</td>
          <td className="py-1 px-1 text-right font-mono">{fmtN(Number(ln.rate))}</td>
          <td className="py-1 pl-1 text-right font-mono">{fmtN(Number(ln.amount))}</td>
        </tr>
      ))}
      <tr>
        <td colSpan={6} className="py-1 pr-2 text-right text-stone-600 italic text-[10px]">
          Subtotal for {g.no}
        </td>
        <td className="py-1 pl-1 text-right font-mono font-semibold text-[10.5px] border-t border-stone-200">
          {fmtN(g.total)}
        </td>
      </tr>
    </>
  );
}

function KpiBox({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="border border-stone-300 rounded p-2">
      <div className="text-[9px] uppercase tracking-wide text-stone-500 font-semibold">{label}</div>
      <div className="text-[14px] font-bold font-mono text-stone-900 mt-0.5">{value}</div>
      {sub && <div className="text-[9px] text-stone-500 mt-0.5">{sub}</div>}
    </div>
  );
}

function fmtN(n: number): string {
  return n.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtDdMmYyyy(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function daysBetween(a: Date, b: Date): number {
  return Math.max(1, Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24)) + 1);
}

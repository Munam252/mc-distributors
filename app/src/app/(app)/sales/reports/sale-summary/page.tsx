import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { COMPANY } from "@/lib/company";
import { formatInt, formatDate } from "@/lib/format";
import { endOfDay, isoDate, parseLocalDate, startOfDay } from "@/lib/reports";
import { PrintButton } from "@/app/(app)/sales/[id]/print/PrintButton";

export const dynamic = "force-dynamic";

type Search = { salesman?: string; date?: string };

/**
 * SL003 — Sale Summary Report.
 *
 * Operational report (NOT financial): given a salesman + a date, lists all
 * products + total qty across their non-cancelled orders for that date.
 * Warehouse uses this as a single pick list — pull all stock in one trip,
 * then bag into individual deliveries per chemist (per-chemist breakdown is
 * intentionally not in this report).
 */
export default async function SaleSummaryPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  await requireRole("ADMIN", "ACCOUNTANT", "WAREHOUSE");
  const sp = await searchParams;

  const today = new Date();
  const date  = sp.date ? parseLocalDate(sp.date) : today;
  const from  = startOfDay(date);
  const to    = endOfDay(date);

  // Salesmen for the filter dropdown
  const salesmen = await prisma.user.findMany({
    where: { active: true, roles: { has: "SALESMAN" } },
    select: { id: true, name: true, route: true },
    orderBy: { name: "asc" },
  });

  // Only render the report body when a salesman is picked.
  const salesmanId = sp.salesman ?? "";
  const selectedSalesman = salesmanId ? salesmen.find((s) => s.id === salesmanId) : null;

  // ── Aggregate the report data ──────────────
  // Pull every order_item from this salesman's orders booked on this date,
  // excluding cancelled orders. Group by product, sum qty.
  type ProductRow = { productId: string; code: string | null; name: string; unit: string; qty: number };
  let rows: ProductRow[] = [];
  let chemistCount = 0;

  if (selectedSalesman) {
    const orders = await prisma.order.findMany({
      where: {
        salesmanId: selectedSalesman.id,
        bookedAt:   { gte: from, lte: to },
        status:     { not: "CANCELLED" },
      },
      select: {
        id: true,
        partyId: true,
        items: {
          select: {
            qty: true,
            product: { select: { id: true, name: true, unit: true, code: true } },
          },
        },
      },
    });

    chemistCount = new Set(orders.map((o) => o.partyId)).size;

    const byProduct = new Map<string, ProductRow>();
    for (const o of orders) {
      for (const it of o.items) {
        const key = it.product.id;
        if (!byProduct.has(key)) {
          byProduct.set(key, {
            productId: it.product.id,
            code:      it.product.code,
            name:      it.product.name,
            unit:      it.product.unit,
            qty:       0,
          });
        }
        byProduct.get(key)!.qty += it.qty;
      }
    }
    rows = [...byProduct.values()].sort((a, b) => {
      // Sort by code first (numeric where possible), fallback to name
      if (a.code && b.code) return a.code.localeCompare(b.code, "en", { numeric: true });
      return a.name.localeCompare(b.name);
    });
  }

  const totalUnits = rows.reduce((s, r) => s + r.qty, 0);

  return (
    <>
      {/* Top toolbar — hidden when printing */}
      <div data-print-hide className="max-w-5xl mx-auto mb-4">
        <nav className="text-sm text-stone-500 mb-2">
          <Link href="/sales" className="hover:text-brand-700">Sales</Link>
          <span className="mx-2">/</span>
          <Link href="/sales/reports" className="hover:text-brand-700">Reports</Link>
          <span className="mx-2">/</span>
          <span className="text-stone-700">SL003 Sale Summary</span>
        </nav>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
          <div>
            <h1 className="text-2xl font-semibold text-stone-900">SL003 — Sale Summary Report</h1>
            <p className="text-sm text-stone-500 mt-1">
              Consolidated pick list. Pick a salesman and a day, then print or save as PDF.
            </p>
          </div>
          {selectedSalesman && rows.length > 0 && <PrintButton />}
        </div>

        {/* Filter form */}
        <form action="/sales/reports/sale-summary" method="get"
              className="flex flex-wrap items-end gap-3 bg-white rounded-2xl border border-stone-200 p-3">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] uppercase tracking-wide text-stone-500 font-semibold">Salesman</span>
            <select name="salesman" defaultValue={salesmanId} className={inpCls + " min-w-[200px]"} required>
              <option value="">— pick salesman —</option>
              {salesmen.map((s) => (
                <option key={s.id} value={s.id}>{s.name}{s.route ? ` · ${s.route}` : ""}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] uppercase tracking-wide text-stone-500 font-semibold">Date</span>
            <input type="date" name="date" defaultValue={isoDate(date)} className={inpCls} required />
          </label>
          <button type="submit"
                  className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
            Generate
          </button>
        </form>
      </div>

      {/* If no salesman picked, stop here */}
      {!selectedSalesman ? (
        <div data-print-hide className="max-w-5xl mx-auto">
          <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 p-10 text-center text-stone-400 text-sm">
            Pick a salesman + date above and click Generate.
          </div>
        </div>
      ) : (
        // PRINT AREA
        <article
          className="mx-auto bg-white text-stone-900
                     shadow border border-stone-200 p-8 text-[11px] leading-tight
                     max-w-5xl print:shadow-none print:border-0 print:p-0 print:max-w-none"
          style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
        >
          {/* M&C header */}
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
                Sale Summary Report
              </div>
            </div>
            <div className="text-[10px] text-right space-y-0.5">
              <div>DSL: <span className="font-semibold">{COMPANY.dsl}</span></div>
              <div>STN: <span className="font-semibold">{COMPANY.stn}</span></div>
              <div>NTN: <span className="font-semibold">{COMPANY.ntn}</span></div>
              <div className="mt-2 inline-block border border-stone-900 px-3 py-0.5 text-[11px] font-bold">
                SL003
              </div>
            </div>
          </header>

          {/* Salesman + date block */}
          <section className="grid grid-cols-[1fr_1fr] gap-4 mb-3 text-[11px] border-b border-stone-300 pb-3">
            <div>
              <div className="text-[10px] uppercase tracking-wide text-stone-500 font-semibold">Salesman</div>
              <div className="text-base font-semibold text-stone-900">{selectedSalesman.name}</div>
              <div className="text-stone-600">Route: <strong className="text-stone-800">{selectedSalesman.route ?? "—"}</strong></div>
            </div>
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wide text-stone-500 font-semibold">Date</div>
              <div className="text-base font-semibold text-stone-900">{formatDate(date)}</div>
              <div className="text-stone-500">
                Orders from <strong className="text-stone-700">{chemistCount}</strong> chem{chemistCount === 1 ? "ist" : "ists"}
              </div>
            </div>
          </section>

          {/* PICK LIST */}
          <h2 className="text-sm font-semibold text-stone-900 mb-2">
            Pick list (consolidated stock to pull)
          </h2>
          {rows.length === 0 ? (
            <div className="rounded-lg border border-dashed border-stone-300 p-6 text-center text-stone-400 text-xs">
              No orders booked by {selectedSalesman.name} on {formatDate(date)}.
            </div>
          ) : (
            <table className="w-full text-[11px] border-collapse">
              <thead className="border-b-2 border-stone-900">
                <tr className="text-left">
                  <th className="py-1 pr-2 w-10">#</th>
                  <th className="py-1 pr-2 w-16">Code</th>
                  <th className="py-1 pr-2">Product</th>
                  <th className="py-1 pr-2 w-20">Unit</th>
                  <th className="py-1 pl-1 text-right w-24">Total Qty</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.productId} className="border-b border-stone-100">
                    <td className="py-1.5 pr-2 text-stone-500 font-mono text-[10px]">{i + 1}</td>
                    <td className="py-1.5 pr-2 font-mono text-[10px]">{r.code ?? "—"}</td>
                    <td className="py-1.5 pr-2 font-semibold">{r.name}</td>
                    <td className="py-1.5 pr-2 text-stone-600">{r.unit}</td>
                    <td className="py-1.5 pl-1 text-right font-mono font-bold text-[13px]">{formatInt(r.qty)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-stone-900">
                  <td colSpan={4} className="py-2 pr-2 text-right font-semibold">
                    Total ({rows.length} {rows.length === 1 ? "product" : "products"})
                  </td>
                  <td className="py-2 pl-1 text-right font-mono font-bold text-[14px]">{formatInt(totalUnits)}</td>
                </tr>
              </tbody>
            </table>
          )}

          {/* Signature */}
          <footer className="mt-8 pt-3 border-t border-stone-300 grid grid-cols-2 gap-12 text-[10px]">
            <div>
              <div className="h-10 border-b border-stone-400" />
              <div className="mt-1 text-stone-700">Picked by (Warehouse)</div>
            </div>
            <div>
              <div className="h-10 border-b border-stone-400" />
              <div className="mt-1 text-stone-700">Verified by (For {COMPANY.name})</div>
            </div>
          </footer>

          <div className="mt-6 border-t border-stone-300 pt-2 flex justify-between text-[8.5px] text-stone-500">
            <div>Powered By: {COMPANY.footerPoweredBy}</div>
            <div className="text-right">
              Generated: {formatDate(today)} {today.toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit", hour12: true })}
            </div>
          </div>
        </article>
      )}
    </>
  );
}

const inpCls = "rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500";

import Link from "next/link";
import { Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { COMPANY } from "@/lib/company";
import { formatRs, formatInt, formatDate } from "@/lib/format";
import { endOfDay, isoDate, parseLocalDate, startOfDay, startOfMonth } from "@/lib/reports";
import { PrintButton } from "@/app/(app)/sales/[id]/print/PrintButton";
import { EmailButton } from "./EmailButton";

export const dynamic = "force-dynamic";

type Search = {
  from?:        string;
  to?:          string;
  manufacturer?: string;     // required (acts as the report's "Company")
  rateType?:    string;       // "CURRENT" | "TRADE"
  sortBy?:      string;       // "NAME" | "CODE" | "GROUP"
  zeroSales?:   string;       // "INCLUDE" | "EXCLUDE"
  freeGoods?:   string;       // "INCLUDE" | "EXCLUDE"
};

/**
 * SL009 — Sales & Stock Report.
 * Layout matches the standard pharma distributor "Sale And Stock Report"
 * (one company at a time, grouped by Product Group within that company,
 * 15 data columns including Purchase / Sale / Closing sub-sections).
 */
export default async function SSRPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  await requireRole("ADMIN", "ACCOUNTANT", "WAREHOUSE");
  const sp = await searchParams;

  const today    = new Date();
  const fromDate = sp.from ? parseLocalDate(sp.from) : startOfMonth(today);
  const toDate   = sp.to   ? parseLocalDate(sp.to)   : today;
  const from     = startOfDay(fromDate);
  const to       = endOfDay(toDate);
  const todayStart = startOfDay(today);
  const todayEnd   = endOfDay(today);

  // Filter options
  const rateType  = (sp.rateType  === "TRADE")    ? "TRADE"    : "CURRENT";
  const sortBy    = (["NAME", "CODE", "GROUP"] as const).includes(sp.sortBy as "NAME") ? sp.sortBy as "NAME"|"CODE"|"GROUP" : "NAME";
  const zeroSales = (sp.zeroSales === "EXCLUDE")  ? "EXCLUDE"  : "INCLUDE";
  const freeGoods = (sp.freeGoods === "EXCLUDE")  ? "EXCLUDE"  : "INCLUDE";

  // Manufacturer (= Company) — single selector
  const manufacturers = await prisma.manufacturer.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, code: true, email: true },
  });
  const selectedMfgId  = sp.manufacturer ?? "";
  const selectedMfgRow = selectedMfgId ? manufacturers.find((m) => m.id === selectedMfgId) ?? null : null;

  // ── Load products for the selected manufacturer ──
  const productFilter: Prisma.ProductWhereInput = {
    active: true,
    ...(selectedMfgId ? { manufacturerId: selectedMfgId } : {}),
  };

  const products = selectedMfgId ? await prisma.product.findMany({
    where: productFilter,
    orderBy: [{ groupCode: "asc" }, { code: "asc" }, { name: "asc" }],
    select: {
      id: true, code: true, name: true, unit: true, pack: true,
      groupName: true, groupCode: true,
      retailPrice: true, wholesalePrice: true, tradePrice: true,
      batches: { select: { id: true, qtyInStock: true, costPrice: true, createdAt: true } },
      invoiceItems: {
        where: { invoice: { date: { gte: from, lte: to }, status: { not: "CANCELLED" } } },
        select: { qty: true, rate: true },
      },
      returnItems: {
        where: { return: { date: { gte: from, lte: to } } },
        select: { qty: true, rate: true },
      },
    },
  }) : [];

  // Today's sales / returns per product (running counters)
  const todayItems = selectedMfgId ? await prisma.invoiceItem.findMany({
    where: {
      product: productFilter,
      invoice: { date: { gte: todayStart, lte: todayEnd }, status: { not: "CANCELLED" } },
    },
    select: { qty: true, productId: true },
  }) : [];
  const todaySalesByProduct = new Map<string, number>();
  for (const it of todayItems) {
    todaySalesByProduct.set(it.productId, (todaySalesByProduct.get(it.productId) ?? 0) + it.qty);
  }
  const todayReturnRows = selectedMfgId ? await prisma.salesReturnItem.findMany({
    where: {
      product: productFilter,
      return: { date: { gte: todayStart, lte: todayEnd } },
    },
    select: { qty: true, productId: true },
  }) : [];
  const todayReturnsByProduct = new Map<string, number>();
  for (const it of todayReturnRows) {
    todayReturnsByProduct.set(it.productId, (todayReturnsByProduct.get(it.productId) ?? 0) + it.qty);
  }

  // ExpiryLog (= Adjustment in this report) per product in period
  const expiryRows = selectedMfgId ? await prisma.expiryLog.findMany({
    where: { date: { gte: from, lte: to }, batch: { product: productFilter } },
    select: { qty: true, batch: { select: { productId: true } } },
  }) : [];
  const adjustmentByProduct = new Map<string, number>();
  for (const e of expiryRows) {
    const k = e.batch.productId;
    adjustmentByProduct.set(k, (adjustmentByProduct.get(k) ?? 0) + e.qty);
  }

  // Received-in-period reconstruction — same approach as before, batch by batch
  const batchIdsInPeriod = products.flatMap((p) =>
    p.batches.filter((b) => b.createdAt >= from && b.createdAt <= to).map((b) => b.id),
  );
  const [lifetimeSold, lifetimeReturned, lifetimeDamaged] = batchIdsInPeriod.length > 0
    ? await Promise.all([
        prisma.invoiceItem.groupBy({
          by: ["batchId"],
          where: { batchId: { in: batchIdsInPeriod }, invoice: { date: { lte: to } } },
          _sum: { qty: true },
        }),
        prisma.salesReturnItem.groupBy({
          by: ["batchId"],
          where: { batchId: { in: batchIdsInPeriod }, return: { date: { lte: to } } },
          _sum: { qty: true },
        }),
        prisma.expiryLog.groupBy({
          by: ["batchId"],
          where: { batchId: { in: batchIdsInPeriod }, date: { lte: to } },
          _sum: { qty: true },
        }),
      ])
    : [[] as { batchId: string; _sum: { qty: number | null } }[],
       [] as { batchId: string; _sum: { qty: number | null } }[],
       [] as { batchId: string; _sum: { qty: number | null } }[]];

  const lifetimeSoldByBatch     = new Map(lifetimeSold.map((r)     => [r.batchId, r._sum.qty ?? 0]));
  const lifetimeReturnedByBatch = new Map(lifetimeReturned.map((r) => [r.batchId, r._sum.qty ?? 0]));
  const lifetimeDamagedByBatch  = new Map(lifetimeDamaged.map((r)  => [r.batchId, r._sum.qty ?? 0]));

  // ── Per-product row build ──
  type Row = {
    productId:   string;
    code:        string | null;
    name:        string;
    rate:        number;        // "rate" column based on rateType
    pack:        string | null;
    groupCode:   string | null;
    groupName:   string | null;
    opening:     number;
    purchaseQty: number | null;     // null = no data source yet
    purchaseRet: number | null;
    purchaseTot: number | null;
    netSales:    number;
    bonus:       number | null;
    saleValue:   number;            // qty × rate
    adjustment:  number;
    closingBal:  number;
    closingVal:  number;
    todaySale:   number;
    todayReturn: number;
  };

  const rows: Row[] = products.map((p) => {
    const closingBal = p.batches.reduce((s, b) => s + b.qtyInStock, 0);
    const closingVal = p.batches.reduce((s, b) => s + b.qtyInStock * Number(b.costPrice), 0);
    const netSales   = p.invoiceItems.reduce((s, i) => s + i.qty, 0);
    const saleValue  = p.invoiceItems.reduce((s, i) => s + i.qty * Number(i.rate), 0);
    const returned   = p.returnItems.reduce((s, i) => s + i.qty, 0);
    const adjustment = adjustmentByProduct.get(p.id) ?? 0;

    // Received = original-qty of batches created in period
    const received = p.batches
      .filter((b) => b.createdAt >= from && b.createdAt <= to)
      .reduce((s, b) => {
        const sold      = lifetimeSoldByBatch.get(b.id)     ?? 0;
        const damaged   = lifetimeDamagedByBatch.get(b.id)  ?? 0;
        const returnedB = lifetimeReturnedByBatch.get(b.id) ?? 0;
        return s + b.qtyInStock + sold + damaged - returnedB;
      }, 0);

    // Opening derived: Closing − Received + Sold − Returned + Damaged
    const opening = closingBal - received + netSales - returned + adjustment;

    // Rate column: TRADE = product.tradePrice if set, else 0; CURRENT = wholesalePrice
    const rate = rateType === "TRADE"
      ? Number(p.tradePrice ?? 0)
      : Number(p.wholesalePrice);

    return {
      productId:   p.id,
      code:        p.code,
      name:        p.name,
      rate,
      pack:        p.pack,
      groupCode:   p.groupCode,
      groupName:   p.groupName,
      opening,
      purchaseQty: null,                  // no Purchases module yet
      purchaseRet: null,
      purchaseTot: null,
      netSales,
      bonus:       null,                  // no Bonus tracking yet
      saleValue,
      adjustment,
      closingBal,
      closingVal,
      todaySale:   todaySalesByProduct.get(p.id) ?? 0,
      todayReturn: todayReturnsByProduct.get(p.id) ?? 0,
    };
  });

  // Filters: zero sales / free goods
  const filtered = rows.filter((r) => {
    if (zeroSales === "EXCLUDE" && r.netSales === 0) return false;
    // Free goods filter is moot until we track bonus — leave as no-op for now
    return true;
  });

  // Sort
  filtered.sort((a, b) => {
    if (sortBy === "CODE")  return (a.code ?? "").localeCompare(b.code ?? "", "en", { numeric: true });
    if (sortBy === "GROUP") return (a.groupCode ?? a.groupName ?? "").localeCompare(b.groupCode ?? b.groupName ?? "");
    return a.name.localeCompare(b.name);
  });

  // Group by group code+name
  type Group = { key: string; code: string | null; name: string; rows: Row[] };
  const groupMap = new Map<string, Group>();
  for (const r of filtered) {
    const key = `${r.groupCode ?? ""}|${r.groupName ?? "(Ungrouped)"}`;
    if (!groupMap.has(key)) {
      groupMap.set(key, { key, code: r.groupCode, name: r.groupName ?? "(Ungrouped)", rows: [] });
    }
    groupMap.get(key)!.rows.push(r);
  }
  const groups = Array.from(groupMap.values());

  // Group + grand totals
  function subtotal(rs: Row[]) {
    return rs.reduce(
      (a, r) => ({
        opening:     a.opening     + r.opening,
        netSales:    a.netSales    + r.netSales,
        saleValue:   a.saleValue   + r.saleValue,
        adjustment:  a.adjustment  + r.adjustment,
        closingBal:  a.closingBal  + r.closingBal,
        closingVal:  a.closingVal  + r.closingVal,
        todaySale:   a.todaySale   + r.todaySale,
        todayReturn: a.todayReturn + r.todayReturn,
      }),
      { opening: 0, netSales: 0, saleValue: 0, adjustment: 0, closingBal: 0, closingVal: 0, todaySale: 0, todayReturn: 0 },
    );
  }
  const grand = subtotal(filtered);

  return (
    <>
      {/* Force landscape orientation in print */}
      <style>{`@media print { @page { size: A4 landscape; margin: 8mm; } }`}</style>

      {/* Top toolbar — hidden when printing */}
      <div data-print-hide className="max-w-7xl mx-auto mb-4">
        <nav className="text-sm text-stone-500 mb-2">
          <Link href="/sales" className="hover:text-brand-700">Sales</Link>
          <span className="mx-2">/</span>
          <Link href="/sales/reports" className="hover:text-brand-700">Reports</Link>
          <span className="mx-2">/</span>
          <span className="text-stone-700">SL009 SSR</span>
        </nav>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
          <div>
            <h1 className="text-2xl font-semibold text-stone-900">SL009 — Sales &amp; Stock Report</h1>
            <p className="text-sm text-stone-500 mt-1">
              Per-company, per-group product movement: opening, purchase, sale, adjustment, closing.
            </p>
          </div>
          {selectedMfgRow && (
            <div className="flex items-center gap-2">
              <EmailButton
                manufacturerId={selectedMfgRow.id}
                manufacturerName={selectedMfgRow.name}
                manufacturerEmail={selectedMfgRow.email ?? null}
                from={isoDate(fromDate)}
                to={isoDate(toDate)}
                rateType={rateType}
                sortBy={sortBy}
                zeroSales={zeroSales}
                freeGoods={freeGoods}
              />
              <PrintButton />
            </div>
          )}
        </div>

        {/* Filters */}
        <form action="/sales/reports/ssr" method="get"
              className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 bg-white rounded-2xl border border-stone-200 p-3">
          <FilterField label="Company (Manufacturer)" required>
            <select name="manufacturer" defaultValue={selectedMfgId} className={inpCls} required>
              <option value="">— pick a company —</option>
              {manufacturers.map((m) => (
                <option key={m.id} value={m.id}>{m.code ? `${m.code} · ${m.name}` : m.name}</option>
              ))}
            </select>
          </FilterField>
          <FilterField label="Date From">
            <input type="date" name="from" defaultValue={isoDate(fromDate)} className={inpCls} />
          </FilterField>
          <FilterField label="Date To">
            <input type="date" name="to" defaultValue={isoDate(toDate)} className={inpCls} />
          </FilterField>

          <FilterField label="Rate Type">
            <select name="rateType" defaultValue={rateType} className={inpCls}>
              <option value="CURRENT">Current Rate (wholesale)</option>
              <option value="TRADE">Trade Price (MRP)</option>
            </select>
          </FilterField>
          <FilterField label="Sort By">
            <select name="sortBy" defaultValue={sortBy} className={inpCls}>
              <option value="NAME">Item Name</option>
              <option value="CODE">Item Code</option>
              <option value="GROUP">Group</option>
            </select>
          </FilterField>
          <div className="grid grid-cols-2 gap-2">
            <FilterField label="Zero Sales">
              <select name="zeroSales" defaultValue={zeroSales} className={inpCls}>
                <option value="INCLUDE">Include</option>
                <option value="EXCLUDE">Exclude</option>
              </select>
            </FilterField>
            <FilterField label="Free Goods">
              <select name="freeGoods" defaultValue={freeGoods} className={inpCls}>
                <option value="INCLUDE">Include</option>
                <option value="EXCLUDE">Exclude</option>
              </select>
            </FilterField>
          </div>

          <div className="sm:col-span-2 lg:col-span-3 flex items-center gap-3">
            <button type="submit"
                    className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
              Generate
            </button>
            <Link href="/sales/reports/ssr" className="text-xs text-stone-500 hover:text-stone-800">Reset</Link>
          </div>
        </form>
      </div>

      {/* No manufacturer picked → stop */}
      {!selectedMfgRow ? (
        <div data-print-hide className="max-w-7xl mx-auto">
          <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 p-10 text-center text-stone-400 text-sm">
            Pick a Company (Manufacturer) above and click <strong>Generate</strong> to run the report.
          </div>
        </div>
      ) : (
        // PRINT AREA — wide table, landscape A4
        <article
          className="mx-auto bg-white text-stone-900
                     shadow border border-stone-200 p-6 text-[10px] leading-tight
                     print:shadow-none print:border-0 print:p-0"
          style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
        >
          {/* Compact header */}
          <header className="mb-3">
            <div className="text-[14px] font-extrabold tracking-tight">{COMPANY.name} - RAWALPINDI</div>
            <div className="text-[13px] font-bold">Sale And Stock Report</div>
            <div className="text-[10px] text-stone-700 mt-1 space-y-0.5">
              <div>Date From: <strong>{fmtDDMMYYYY(fromDate)}</strong> To: <strong>{fmtDDMMYYYY(toDate)}</strong></div>
              <div>Company: <strong>{selectedMfgRow.code ? `${selectedMfgRow.code} / ${selectedMfgRow.name}` : selectedMfgRow.name}</strong></div>
              <div>Rate Type: <strong>{rateType === "TRADE" ? "Trade Price" : "Current Rate"}</strong>, Sort By: <strong>{sortLabel(sortBy)}</strong></div>
              <div>Zero Sales: <strong>{zeroSales === "EXCLUDE" ? "Exclude" : "Include"}</strong>, Free Goods: <strong>{freeGoods === "EXCLUDE" ? "Exclude" : "Include"}</strong></div>
            </div>
          </header>

          {/* Table */}
          <table className="w-full text-[9px] border-collapse">
            <thead>
              <tr className="border-b border-stone-900 align-bottom">
                <Th rowSpan={2} className="w-[18%] text-left">Item Description</Th>
                <Th rowSpan={2} className="w-[5%] text-right">Rate</Th>
                <Th rowSpan={2} className="w-[5%] text-left">Pack</Th>
                <Th rowSpan={2} className="w-[6%] text-right">Opening Balance</Th>
                <Th colSpan={3} className="text-center border-x border-stone-300 bg-stone-50">PURCHASE</Th>
                <Th colSpan={3} className="text-center border-x border-stone-300 bg-stone-50">SALE</Th>
                <Th rowSpan={2} className="w-[5%] text-right">Adjustment</Th>
                <Th colSpan={2} className="text-center border-x border-stone-300 bg-stone-50">CLOSING</Th>
                <Th rowSpan={2} className="w-[5%] text-right">Today Sale</Th>
                <Th rowSpan={2} className="w-[5%] text-right">Today Return</Th>
              </tr>
              <tr className="border-b-2 border-stone-900 align-bottom">
                {/* Purchase */}
                <Th className="text-right w-[4%] border-l border-stone-300">Purchase</Th>
                <Th className="text-right w-[4%]">Return</Th>
                <Th className="text-right w-[4%] border-r border-stone-300">Total</Th>
                {/* Sale */}
                <Th className="text-right w-[5%] border-l border-stone-300">Net Sales</Th>
                <Th className="text-right w-[4%]">Bonus</Th>
                <Th className="text-right w-[7%] border-r border-stone-300">Value</Th>
                {/* Closing */}
                <Th className="text-right w-[5%] border-l border-stone-300">Balance</Th>
                <Th className="text-right w-[7%] border-r border-stone-300">Value</Th>
              </tr>
            </thead>
            <tbody>
              {/* Company header row */}
              <tr>
                <td colSpan={15} className="pt-2 pb-1 text-[10px] font-bold">
                  Company: {selectedMfgRow.code ? `${selectedMfgRow.code} / ${selectedMfgRow.name}` : selectedMfgRow.name}
                </td>
              </tr>

              {groups.length === 0 ? (
                <tr>
                  <td colSpan={15} className="py-6 text-center text-stone-400 italic">
                    No products match these filters.
                  </td>
                </tr>
              ) : groups.map((g) => {
                const sub = subtotal(g.rows);
                return (
                  <GroupBlock key={g.key} group={g} subtotal={sub} />
                );
              })}

              {/* Grand total */}
              {groups.length > 0 && (
                <tr className="border-t-2 border-stone-900 font-bold bg-stone-100">
                  <td colSpan={3} className="py-1 px-1 text-right">Grand Total ({filtered.length} items)</td>
                  <td className="py-1 px-1 text-right font-mono">{formatInt(grand.opening)}</td>
                  <td className="py-1 px-1 text-right text-stone-400">—</td>
                  <td className="py-1 px-1 text-right text-stone-400">—</td>
                  <td className="py-1 px-1 text-right text-stone-400">—</td>
                  <td className="py-1 px-1 text-right font-mono">{formatInt(grand.netSales)}</td>
                  <td className="py-1 px-1 text-right text-stone-400">—</td>
                  <td className="py-1 px-1 text-right font-mono">{formatInt(Math.round(grand.saleValue))}</td>
                  <td className="py-1 px-1 text-right font-mono">{grand.adjustment ? formatInt(grand.adjustment) : "—"}</td>
                  <td className="py-1 px-1 text-right font-mono">{formatInt(grand.closingBal)}</td>
                  <td className="py-1 px-1 text-right font-mono">{formatInt(Math.round(grand.closingVal))}</td>
                  <td className="py-1 px-1 text-right font-mono">{grand.todaySale   ? formatInt(grand.todaySale)   : "—"}</td>
                  <td className="py-1 px-1 text-right font-mono">{grand.todayReturn ? formatInt(grand.todayReturn) : "—"}</td>
                </tr>
              )}
            </tbody>
          </table>

          <p className="mt-3 text-[8px] text-stone-500 italic">
            Note: Purchase / Return / Bonus columns will populate once the Purchases module is built. Other figures
            are live. Opening balance is derived from current stock and movement in the period.
          </p>

          {/* Print footer credit */}
          <div className="mt-4 flex justify-between text-[8px] text-stone-500 border-t border-stone-300 pt-2">
            <div>Powered By: {COMPANY.footerPoweredBy}</div>
            <div className="text-right">
              [SL009] - Print On: {fmtDDMMYYYY(today)} {today.toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit", hour12: true })}
            </div>
          </div>
        </article>
      )}
    </>
  );
}

// ── helpers ─────────────────────────────────

function GroupBlock({
  group, subtotal: sub,
}: {
  group: { code: string | null; name: string; rows: ReturnType<typeof rowsType> };
  subtotal: { opening: number; netSales: number; saleValue: number; adjustment: number;
              closingBal: number; closingVal: number; todaySale: number; todayReturn: number };
}) {
  return (
    <>
      <tr>
        <td colSpan={15} className="pt-2 pb-0.5 text-[9px] font-semibold text-stone-800">
          Group: {group.code ? `${group.code} / ${group.name}` : group.name}
        </td>
      </tr>
      {group.rows.map((r) => (
        <tr key={r.productId} className="border-b border-stone-100">
          <td className="py-0.5 px-1">
            <span className="font-mono text-[8.5px] text-stone-600 mr-1">{r.code ?? "—"}</span>
            {r.name}
          </td>
          <td className="py-0.5 px-1 text-right font-mono">{r.rate ? fmtN(r.rate) : "—"}</td>
          <td className="py-0.5 px-1 font-mono text-[8.5px]">{r.pack ?? "—"}</td>
          <td className="py-0.5 px-1 text-right font-mono">{formatInt(r.opening)}</td>
          {/* Purchase */}
          <td className="py-0.5 px-1 text-right text-stone-400">—</td>
          <td className="py-0.5 px-1 text-right text-stone-400">—</td>
          <td className="py-0.5 px-1 text-right text-stone-400">—</td>
          {/* Sale */}
          <td className="py-0.5 px-1 text-right font-mono">{r.netSales || "—"}</td>
          <td className="py-0.5 px-1 text-right text-stone-400">—</td>
          <td className="py-0.5 px-1 text-right font-mono">{r.saleValue ? fmtN(r.saleValue) : "—"}</td>
          {/* Adjustment */}
          <td className="py-0.5 px-1 text-right font-mono">{r.adjustment || "—"}</td>
          {/* Closing */}
          <td className="py-0.5 px-1 text-right font-mono">{formatInt(r.closingBal)}</td>
          <td className="py-0.5 px-1 text-right font-mono">{r.closingVal ? fmtN(r.closingVal) : "—"}</td>
          {/* Today */}
          <td className="py-0.5 px-1 text-right font-mono">{r.todaySale   || "—"}</td>
          <td className="py-0.5 px-1 text-right font-mono">{r.todayReturn || "—"}</td>
        </tr>
      ))}
      <tr className="border-t border-stone-700 font-bold">
        <td colSpan={3} className="py-1 px-1 text-right italic">
          Total For Group: {group.code ?? group.name}
        </td>
        <td className="py-1 px-1 text-right font-mono">{formatInt(sub.opening)}</td>
        <td className="py-1 px-1 text-right text-stone-400">—</td>
        <td className="py-1 px-1 text-right text-stone-400">—</td>
        <td className="py-1 px-1 text-right text-stone-400">—</td>
        <td className="py-1 px-1 text-right font-mono">{formatInt(sub.netSales)}</td>
        <td className="py-1 px-1 text-right text-stone-400">—</td>
        <td className="py-1 px-1 text-right font-mono">{formatInt(Math.round(sub.saleValue))}</td>
        <td className="py-1 px-1 text-right font-mono">{sub.adjustment ? formatInt(sub.adjustment) : "—"}</td>
        <td className="py-1 px-1 text-right font-mono">{formatInt(sub.closingBal)}</td>
        <td className="py-1 px-1 text-right font-mono">{formatInt(Math.round(sub.closingVal))}</td>
        <td className="py-1 px-1 text-right font-mono">{sub.todaySale   ? formatInt(sub.todaySale)   : "—"}</td>
        <td className="py-1 px-1 text-right font-mono">{sub.todayReturn ? formatInt(sub.todayReturn) : "—"}</td>
      </tr>
    </>
  );
}

// dummy type helper so TypeScript knows what rowsType returns
function rowsType() {
  return [] as Array<{
    productId: string;
    code: string | null;
    name: string;
    rate: number;
    pack: string | null;
    opening: number;
    netSales: number;
    saleValue: number;
    adjustment: number;
    closingBal: number;
    closingVal: number;
    todaySale: number;
    todayReturn: number;
  }>;
}

function Th({
  children, className = "", colSpan, rowSpan,
}: { children: React.ReactNode; className?: string; colSpan?: number; rowSpan?: number }) {
  return (
    <th colSpan={colSpan} rowSpan={rowSpan}
        className={`py-0.5 px-1 text-[9px] font-semibold uppercase tracking-wide ${className}`}>
      {children}
    </th>
  );
}

function FilterField({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] uppercase tracking-wide text-stone-500 font-semibold">
        {label}{required && <span className="text-red-500"> *</span>}
      </span>
      {children}
    </label>
  );
}

function fmtN(n: number): string {
  return n.toLocaleString("en-PK", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function fmtDDMMYYYY(d: Date): string {
  const dd   = String(d.getDate()).padStart(2, "0");
  const mm   = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function sortLabel(s: "NAME"|"CODE"|"GROUP"): string {
  return s === "NAME" ? "Item Name" : s === "CODE" ? "Item Code" : "Group";
}

const inpCls = "rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500";
// keep formatRs/formatDate imported in case future tweaks need them
void formatRs; void formatDate;

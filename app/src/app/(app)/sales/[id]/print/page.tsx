import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { COMPANY } from "@/lib/company";
import { amountInWords } from "@/lib/numberToWords";
import { PrintButton } from "./PrintButton";

export const dynamic = "force-dynamic";

/**
 * Print-ready invoice view that mirrors the client's existing PDF format.
 * Lives inside the (app) layout so the user has navigation, but @media print
 * rules in globals.css hide the sidebar/topbar and the on-page action buttons.
 */
export default async function PrintInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("ADMIN", "ACCOUNTANT");
  const { id } = await params;

  const inv = await prisma.invoice.findUnique({
    where: { id },
    include: {
      party:     true,
      createdBy: { select: { name: true } },
      salesman:  { select: { name: true } },
      items: {
        include: {
          product:  { include: { manufacturer: true } },
          batch:    { select: { batchNo: true, expiryDate: true } },
          salesman: { select: { name: true } },
        },
      },
    },
  });
  if (!inv) notFound();

  // Per-salesman attribution (only meaningful when sourced from one or more orders)
  const valuePerSalesman = new Map<string, number>();
  for (const it of inv.items) {
    const sname = it.salesman?.name;
    if (!sname) continue;
    valuePerSalesman.set(sname, (valuePerSalesman.get(sname) ?? 0) + Number(it.amount));
  }
  const multiSalesman = valuePerSalesman.size > 1;

  // ── Computed values ───────────────────────
  const totalQty = inv.items.reduce((s, it) => s + it.qty, 0);
  const gross    = Number(inv.subtotal);
  const discount = Number(inv.discount);
  const tax      = Number(inv.taxAmount);
  const credit   = 0;             // Credit Note — not tracked yet
  const invoiceTotal = gross - discount + tax;
  const totalAmount  = invoiceTotal - credit;

  const dateStr   = fmtDdMmYyyy(inv.date);
  const dueStr    = inv.dueDate ? fmtDdMmYyyy(inv.dueDate) : "—";
  const genStr    = fmtDdMmYyyyHm(inv.createdAt);
  const statusTxt = inv.status === "POSTED"
    ? "Posted"
    : inv.status === "RETURNED" ? "Returned" : "Cancelled";

  // Group items by manufacturer (stable order, "—" bucket for products with no manufacturer)
  const groups = groupByManufacturer(inv.items);

  // Pretty customer label: "<NAME> / <license#>" if license available, else just name
  const customerHeader = inv.party.licenseNo
    ? `${inv.party.name} / ${inv.party.licenseNo}`
    : inv.party.name;

  return (
    <>
      {/* Top toolbar — hidden when printing */}
      <div data-print-hide className="max-w-5xl mx-auto flex items-center justify-between mb-4">
        <Link
          href={`/sales/${id}`}
          className="inline-flex items-center gap-1 text-sm text-stone-500 hover:text-brand-700"
        >
          ← Back to invoice
        </Link>
        <PrintButton />
      </div>

      {/* PRINT AREA */}
      <article
        className="invoice-print mx-auto bg-white text-stone-900
                   shadow border border-stone-200 p-8 text-[11px] leading-tight
                   max-w-5xl print:shadow-none print:border-0 print:p-0 print:max-w-none"
        style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
      >
        {/* HEADER BAND */}
        <header className="border-b-2 border-stone-900 pb-3 mb-3 grid grid-cols-[80px_1fr_180px] gap-4 items-start">
          {/* Logo */}
          <div className="border border-stone-300 h-20 w-20 grid place-items-center">
            <span className="text-[28px] font-extrabold tracking-tight">
              <span className="text-stone-900">M</span>
              <span className="text-emerald-600">&amp;</span>
              <span className="text-stone-900">C</span>
            </span>
          </div>

          {/* Company name + address */}
          <div className="text-center">
            <h1 className="text-[22px] font-extrabold tracking-tight leading-none">{COMPANY.name}</h1>
            <div className="text-[10px] text-stone-600 mt-1">{COMPANY.address}</div>
            <div className="text-[11px] font-semibold mt-2">Phone# {COMPANY.phone}</div>
            <div className="mt-2 inline-block border border-stone-900 px-6 py-0.5 text-sm font-bold">
              Sale Invoice
            </div>
          </div>

          {/* Regulatory IDs + status */}
          <div className="text-[10px] text-right space-y-0.5">
            <div>DSL: <span className="font-semibold">{COMPANY.dsl}</span></div>
            <div>STN: <span className="font-semibold">{COMPANY.stn}</span></div>
            <div>NTN: <span className="font-semibold">{COMPANY.ntn}</span></div>
            <div className="mt-2 inline-block border border-stone-900 px-3 py-0.5 text-[11px] font-bold">
              {statusTxt}
            </div>
          </div>
        </header>

        {/* INVOICE META GRID */}
        <section className="grid grid-cols-[1fr_1fr_220px] gap-x-4 text-[11px] border-b border-stone-300 pb-2 mb-2">
          {/* Left column */}
          <dl className="space-y-0.5">
            <MetaRow label="Invoice #"   value={<strong>{inv.invoiceNo}</strong>} />
            <MetaRow label="Sale Order #" value="—" />
            <MetaRow label="DSS Id"       value="—" />
            <MetaRow label="Refrence No"  value="—" />
            <MetaRow label="Booking Man"  value={(inv.salesman?.name ?? "—").toUpperCase()} />
            <MetaRow label="Ship To"      value="—" />
          </dl>

          {/* Middle column */}
          <dl className="space-y-0.5">
            <MetaRow label="Invoice Date"     value={<strong>{dateStr}</strong>} />
            <MetaRow label="Sale Order Type"  value="REGULAR" />
            <MetaRow label="Due Date"         value={<strong>{dueStr}</strong>} />
            <MetaRow label="Refrence Date"    value="—" />
            <MetaRow label="Delivery Man"     value={(inv.salesman?.name ?? "—").toUpperCase()} />
            <MetaRow label="Remarks"          value={inv.notes ?? "—"} />

            {/* Customer block */}
            <div className="mt-2 pt-1 border-t border-stone-200 space-y-0.5">
              <MetaRow label="Customer" value={<strong>{customerHeader}</strong>} />
              <MetaRow label="Region"   value={(inv.party.region ?? inv.party.route ?? "—").toUpperCase()} />
              <MetaRow label="Phone"    value={inv.party.phone ?? "—"} />
              <MetaRow label="Address"  value={inv.party.address ?? "—"} />
              <MetaRow label="NIC"      value={inv.party.nic ?? "—"} />
              {inv.party.filer && (
                <div className="text-[12px] font-bold mt-1">FILER</div>
              )}
            </div>
          </dl>

          {/* Right column */}
          <dl className="space-y-0.5">
            <MetaRow label="License #"  value={inv.party.licenseNo ?? "—"} />
            <MetaRow label="Expiry"     value={inv.party.licenseExpiry ? fmtDdMmYyyy(inv.party.licenseExpiry) : "—"} />
            <MetaRow label="NTN #"      value={inv.party.ntn ?? "—"} />
            <MetaRow label="GST #"      value={inv.party.gst ?? "—"} />
            <MetaRow label="User"       value={inv.createdBy.name.toUpperCase()} />
            <MetaRow label="Gen. Date"  value={<strong>{genStr}</strong>} />
          </dl>
        </section>

        {/* ITEMS TABLE */}
        <table className="w-full text-[10.5px] border-collapse">
          <thead className="border-b-2 border-stone-900">
            <tr className="text-left">
              <th className="py-1 pr-2 w-14">Item Code</th>
              <th className="py-1 pr-2">Item Name</th>
              <th className="py-1 px-1 w-16">Batch No.</th>
              <th className="py-1 px-1 w-16">Expiry Date</th>
              <th className="py-1 px-1 w-12 text-right">Quantity</th>
              <th className="py-1 px-1 w-10 text-right">Bonus</th>
              <th className="py-1 px-1 w-14 text-right">Rate</th>
              <th className="py-1 px-1 w-16 text-right">Gross</th>
              <th className="py-1 px-1 w-10 text-right">Disc %</th>
              <th className="py-1 px-1 w-14 text-right">Disc Amount</th>
              <th className="py-1 px-1 w-10 text-right">Tax</th>
              <th className="py-1 pl-1 w-16 text-right">Net Amount</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g, gi) => (
              <ItemGroup key={gi} group={g} invoiceNo={inv.invoiceNo} />
            ))}

            {/* Grand totals */}
            <tr className="border-t-2 border-stone-900">
              <td colSpan={4} className="py-1 pr-2 font-semibold">
                Total Items : {inv.items.length}
                <span className="ml-6 text-stone-700">Total For Invoice {inv.invoiceNo}:</span>
              </td>
              <td className="py-1 px-1 text-right font-mono font-bold">{totalQty}</td>
              <td className="py-1 px-1 text-right text-stone-400">-</td>
              <td className="py-1 px-1"></td>
              <td className="py-1 px-1 text-right font-mono font-bold">{fmtN(gross)}</td>
              <td className="py-1 px-1 text-right font-mono">0.00</td>
              <td className="py-1 px-1 text-right font-mono">{fmtN(discount)}</td>
              <td className="py-1 px-1 text-right text-stone-400">-</td>
              <td className="py-1 pl-1 text-right font-mono font-bold">{fmtN(gross - discount)}</td>
            </tr>
          </tbody>
        </table>

        {/* TOTALS BLOCK */}
        <section className="mt-2 bg-stone-100 border border-stone-300 grid grid-cols-[1fr_280px_140px] text-[12px]">
          <div className="p-3">
            <div className="text-[12px] font-bold text-emerald-700">Page 1 of 1</div>
          </div>
          <div className="p-3 text-right space-y-1 border-l border-stone-300">
            <div><strong>Gross Amount :</strong></div>
            <div><strong>Discount Amount :</strong></div>
            <div><strong>Advance Tax Under Section 236H @ {COMPANY.withholdingTaxRatePct.toFixed(2)}:</strong></div>
            <div className="pt-1 border-t border-stone-400"><strong>Invoice Total :</strong></div>
            <div><strong>Credit Note:</strong></div>
            <div className="pt-1 border-t-2 border-stone-700"><strong>Total Amount:</strong></div>
          </div>
          <div className="p-3 text-right font-mono space-y-1 border-l border-stone-300">
            <div>={fmtN(gross)}</div>
            <div>={fmtN(discount)}</div>
            <div>={fmtN(tax)}</div>
            <div className="pt-1 border-t border-stone-400 font-bold">{fmtN(invoiceTotal)}</div>
            <div>{fmtN(credit)}</div>
            <div className="pt-1 border-t-2 border-stone-700 font-bold text-[14px]">{fmtN(totalAmount)}</div>
          </div>
        </section>

        {/* Amount in words */}
        <div className="mt-2 text-right text-[12px] italic font-semibold">
          {amountInWords(totalAmount)}
        </div>

        {/* Per-salesman attribution — printed only when multiple salesmen contributed */}
        {multiSalesman && (
          <div className="mt-3 border-t border-stone-300 pt-2 text-[10px]">
            <div className="font-bold mb-1">Booked by:</div>
            <div className="flex flex-wrap gap-x-4 gap-y-0.5">
              {[...valuePerSalesman.entries()]
                .sort((a, b) => b[1] - a[1])
                .map(([name, val]) => (
                  <div key={name}>
                    <span className="text-stone-700">{name}</span>
                    {" — "}
                    <span className="font-mono">{fmtN(val)}</span>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* WARRANTY FOOTER */}
        <footer className="mt-8 text-[9.5px] leading-snug text-stone-800 space-y-3 border-t border-stone-300 pt-3">
          <div>
            <div className="font-bold underline">FORM 2A (See rules 19 and 30):</div>
            <div className="font-bold mt-1">Warranty under Section 23(I)(i) of the Drugs Act, 1976:</div>
            <p className="mt-1">
              I {COMPANY.name === "M&C DISTRIBUTOR" ? "MUHAMMAD KAMRAN" : ""} being a person resident in Pakistan
              carrying on business at the aforesaid {COMPANY.address} under the name of {COMPANY.name} and being
              authorized Distributors of the Manufacturers / Principals, do hereby give this warranty that the drugs
              here above described as sold by me and contained in this invoice describing the goods referred to herein
              do not contravene in any way the provision of Section 23 of the Drug Act 1976.
            </p>
          </div>

          <div>
            <div className="font-bold">
              Warranty under Alternative Medicines and Health Products (Enlistment) Rules 2014 [See Rules 10 (3) and (5)]
            </div>
            <p className="mt-1">
              We, as the authorized distributors/agents and on behalf of the Principals/Manufacturers/Importers hereby
              give warranty that the supplied alternative medicines and health products mentioned herein do not
              contravene any provision of the prevailing DRAP Act and rules framed thereunder.
            </p>
          </div>

          <ol className="list-decimal pl-5 space-y-0.5">
            <li>This warranty does not apply to unani, homeopathic, bio-chemic, herbal and general items including syringes, medical disposables if any mentioned in this invoice.</li>
            <li>For Near Expiry Items we must be informed 6 months prior to expiry.</li>
            <li>Ensure that you have received the stock according to printed quantities and values.</li>
            <li>In case of any discrepancy, please inform us immediately otherwise we don&apos;t accept any responsibility afterward.</li>
          </ol>

          {/* Signature row */}
          <div className="grid grid-cols-[1fr_180px] items-end pt-4">
            <div />
            <div className="text-right">
              <div className="h-12 border-b border-stone-400" />
              <div className="font-bold mt-1 text-[10px]">For {COMPANY.name}</div>
            </div>
          </div>

          {/* Print credits */}
          <div className="border-t border-stone-300 pt-2 flex justify-between text-[8.5px] text-stone-500">
            <div>
              <div>Powered By: {COMPANY.footerPoweredBy}</div>
              {COMPANY.footerContact && <div>{COMPANY.footerContact}</div>}
            </div>
            <div className="text-right">
              <div>Print Date: {genStr}</div>
              <div>Page 1 of 1</div>
            </div>
          </div>
        </footer>
      </article>
    </>
  );
}

// ── helpers ─────────────────────────────────

type LineItem = {
  id: string;
  qty: number;
  rate: unknown;
  amount: unknown;
  batch: { batchNo: string; expiryDate: Date };
  product: {
    code: string | null;
    tradePrice: unknown | null;
    name: string;
    manufacturer: { name: string; code: string | null } | null;
  };
};

type Group = {
  key:   string;  // e.g. "RASCO PHARMA / 30"
  label: string;
  items: LineItem[];
};

function groupByManufacturer(items: LineItem[]): Group[] {
  const map = new Map<string, Group>();
  for (const it of items) {
    const name = it.product.manufacturer?.name ?? "Unbranded";
    const code = it.product.manufacturer?.code ?? null;
    const label = code ? `${code} / ${name}` : name;
    const key = label;
    if (!map.has(key)) map.set(key, { key, label, items: [] });
    map.get(key)!.items.push(it);
  }
  return Array.from(map.values());
}

function ItemGroup({ group, invoiceNo }: { group: Group; invoiceNo: string }) {
  void invoiceNo; // not used in subtotal row, but kept for future
  const qty   = group.items.reduce((s, i) => s + i.qty, 0);
  const gross = group.items.reduce((s, i) => s + i.qty * Number(i.rate), 0);
  const net   = group.items.reduce((s, i) => s + Number(i.amount), 0);

  return (
    <>
      {/* Manufacturer header row */}
      <tr>
        <td colSpan={12} className="pt-2 pb-0.5 font-semibold text-emerald-700 text-[10.5px]">
          {group.label}
        </td>
      </tr>

      {/* Line items */}
      {group.items.map((it) => (
        <tr key={it.id} className="align-top">
          <td className="py-1 pr-2 font-mono text-[10px]">
            {it.product.code ?? "—"}
            {it.product.tradePrice ? (
              <div className="text-[9px] text-stone-500">{fmtN(Number(it.product.tradePrice))}</div>
            ) : null}
          </td>
          <td className="py-1 pr-2">{it.product.name.toUpperCase()}</td>
          <td className="py-1 px-1 font-mono">{it.batch.batchNo}</td>
          <td className="py-1 px-1 font-mono">{fmtDdMmYyyy(it.batch.expiryDate)}</td>
          <td className="py-1 px-1 text-right font-mono font-semibold">{it.qty}</td>
          <td className="py-1 px-1 text-right text-stone-400">-</td>
          <td className="py-1 px-1 text-right font-mono">{fmtN(Number(it.rate))}</td>
          <td className="py-1 px-1 text-right font-mono">{fmtN(it.qty * Number(it.rate))}</td>
          <td className="py-1 px-1 text-right font-mono">0.00</td>
          <td className="py-1 px-1 text-right text-stone-400">-</td>
          <td className="py-1 px-1 text-right text-stone-400">-</td>
          <td className="py-1 pl-1 text-right font-mono">{fmtN(Number(it.amount))}</td>
        </tr>
      ))}

      {/* Subtotal row */}
      <tr className="border-t border-stone-300">
        <td colSpan={4} className="py-1 pr-2 italic text-stone-700">
          Total For {group.label} :
        </td>
        <td className="py-1 px-1 text-right font-mono italic">{qty}</td>
        <td className="py-1 px-1 text-right text-stone-400">-</td>
        <td className="py-1 px-1"></td>
        <td className="py-1 px-1 text-right font-mono italic">{fmtN(gross)}</td>
        <td className="py-1 px-1 text-right font-mono italic">0.00</td>
        <td className="py-1 px-1 text-right font-mono italic">{fmtN(gross - net)}</td>
        <td className="py-1 px-1 text-right text-stone-400">-</td>
        <td className="py-1 pl-1 text-right font-mono italic">{fmtN(net)}</td>
      </tr>
    </>
  );
}

function MetaRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_1fr] gap-1">
      <dt className="text-stone-600">{label} :</dt>
      <dd>{value}</dd>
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

function fmtDdMmYyyyHm(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  const time = date.toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit", hour12: true });
  return `${fmtDdMmYyyy(date)} ${time}`;
}

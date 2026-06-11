import Link from "next/link";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

const REPORTS = [
  {
    code: "SL003",
    title: "Sale Summary Report",
    desc: "Consolidated pick list by salesman for a day — totals per product across all their orders. Used by warehouse to pull stock.",
    href: "/sales/reports/sale-summary",
    built: true,
  },
  // Placeholders — we'll flip these to built one at a time per the client's list.
  { code: "SL004", title: "Sale Detail Report",            desc: "Long-form sales register.",                          built: false },
  { code: "SL009", title: "Sales & Stock Report (SSR)",    desc: "Per-product movement: opening, sold, received, closing.", href: "/sales/reports/ssr", built: true },
  { code: "SL012", title: "SPO / Brick wise Report",       desc: "Sales by salesman territory.",                       built: false },
  { code: "SL029", title: "Customer wise Sale Report",     desc: "Sales grouped by customer/party.",                   built: false },
  { code: "SL031", title: "Customer Net Sale Report",      desc: "Customer sales net of returns.",                     built: false },
];

export default async function SalesReportsIndex() {
  await requireRole("ADMIN", "ACCOUNTANT", "WAREHOUSE");

  return (
    <div className="max-w-5xl mx-auto">
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/sales" className="hover:text-brand-700">Sales</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">Reports</span>
      </nav>
      <h1 className="text-2xl font-semibold text-stone-900">Sales Reports</h1>
      <p className="text-sm text-stone-500 mt-1 mb-6">
        Operational + analytical reports for sales. Each is printable / saveable as PDF.
      </p>

      <div className="grid sm:grid-cols-2 gap-4">
        {REPORTS.map((r) => {
          const isBuilt = r.built && r.href;
          const inner = (
            <>
              <div className="flex items-start gap-3">
                <div className="h-10 w-14 rounded-lg bg-brand-100 text-brand-800
                                grid place-items-center font-bold font-mono text-xs">
                  {r.code}
                </div>
                <div className="flex-1">
                  <div className="text-base font-semibold text-stone-900 group-hover:text-brand-700">
                    {r.title}
                  </div>
                  <p className="text-xs text-stone-500 mt-1 leading-relaxed">{r.desc}</p>
                </div>
                {isBuilt
                  ? <span className="text-stone-400 group-hover:text-brand-700">→</span>
                  : <span className="text-[9px] uppercase tracking-wide bg-stone-200 text-stone-500 px-1.5 py-0.5 rounded shrink-0">soon</span>}
              </div>
            </>
          );

          return isBuilt ? (
            <Link key={r.code} href={r.href!}
                  className="block bg-white rounded-2xl border border-stone-200 p-5
                             hover:border-brand-400 hover:shadow-md transition group">
              {inner}
            </Link>
          ) : (
            <div key={r.code}
                 className="block bg-white rounded-2xl border border-stone-200 p-5 opacity-70 cursor-not-allowed">
              {inner}
            </div>
          );
        })}
      </div>
    </div>
  );
}

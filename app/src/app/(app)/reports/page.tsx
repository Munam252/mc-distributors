import Link from "next/link";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

const REPORTS = [
  {
    href:  "/reports/daily-sales",
    title: "Daily Sales",
    desc:  "Retail vs Wholesale, payment mode breakdown, returns and net sale for any day.",
    n: "4",
  },
  {
    href:  "/reports/daily-recovery",
    title: "Daily Recovery",
    desc:  "Today vs Old recovery split, with cash / online / cheque totals.",
    n: "3",
  },
  {
    href:  "/reports/wholesale-vs-retail",
    title: "Wholesale vs Retail",
    desc:  "Sales, recovery and profit split by channel over a custom date range.",
    n: "1",
  },
  {
    href:  "/reports/expiry-damage",
    title: "Expiry / Damage Stock",
    desc:  "Near-expiry, expired, damaged batches. Returns to company and remaining loss.",
    n: "2",
  },
];

export default async function ReportsIndex() {
  await requireRole("ADMIN", "ACCOUNTANT");

  return (
    <div className="max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-stone-900">Reports</h1>
        <p className="text-sm text-stone-500 mt-1">
          The four core reports requested by the business owner.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        {REPORTS.map((r) => (
          <Link
            key={r.href}
            href={r.href}
            className="block bg-white rounded-2xl border border-stone-200 p-5
                       hover:border-brand-400 hover:shadow-md transition group"
          >
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-lg bg-brand-100 text-brand-800
                              grid place-items-center font-bold font-mono">
                {r.n}
              </div>
              <div className="flex-1">
                <div className="text-base font-semibold text-stone-900 group-hover:text-brand-700">
                  {r.title}
                </div>
                <p className="text-xs text-stone-500 mt-1 leading-relaxed">{r.desc}</p>
              </div>
              <span className="text-stone-400 group-hover:text-brand-700">→</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

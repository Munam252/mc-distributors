import Link from "next/link";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

const ENTRIES = [
  {
    href:  "/settings/users",
    title: "Users & access",
    desc:  "Manage staff accounts, assign roles, set sales targets.",
    icon:  "👥",
  },
  // Commission engine intentionally hidden for now — owner decided to skip
  // salesman commission. Page still works via direct URL if needed.
];

export default async function SettingsIndex() {
  await requireRole("ADMIN");

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-stone-900">Settings</h1>
        <p className="text-sm text-stone-500 mt-1">
          Admin-only configuration. More settings (business profile, expiry alert thresholds) coming later.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        {ENTRIES.map((e) => (
          <Link key={e.href} href={e.href}
                className="block bg-white rounded-2xl border border-stone-200 p-5
                           hover:border-brand-400 hover:shadow-md transition group">
            <div className="flex items-start gap-3">
              <div className="text-2xl">{e.icon}</div>
              <div className="flex-1">
                <div className="text-base font-semibold text-stone-900 group-hover:text-brand-700">
                  {e.title}
                </div>
                <p className="text-xs text-stone-500 mt-1 leading-relaxed">{e.desc}</p>
              </div>
              <span className="text-stone-400 group-hover:text-brand-700">→</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

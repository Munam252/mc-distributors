import Link from "next/link";
import { getCurrentUser, landingPathForRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ForbiddenPage() {
  const me = await getCurrentUser();
  const backHref = me ? landingPathForRole(me.activeRole) : "/login";

  return (
    <main className="min-h-screen grid place-items-center px-4 bg-stone-50">
      <div className="text-center max-w-md">
        <div className="inline-block px-3 py-1 rounded-full bg-amber-100 text-amber-800
                        text-xs font-semibold uppercase tracking-wide mb-3">
          Access denied
        </div>
        <h1 className="text-2xl font-semibold text-stone-900">You don&apos;t have access to this page.</h1>
        <p className="text-sm text-stone-500 mt-2">
          Your role doesn&apos;t permit viewing this section. If this is unexpected, ask the admin.
        </p>
        <Link
          href={backHref}
          className="inline-block mt-6 rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white
                     hover:bg-brand-700 transition"
        >
          Back to my dashboard
        </Link>
      </div>
    </main>
  );
}

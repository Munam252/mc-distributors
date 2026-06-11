import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import { ROLE_LABEL } from "@/lib/auth-shared";
import type { UserRole } from "@prisma/client";
import { ChangeMyPasswordForm } from "./ChangeMyPasswordForm";

export const dynamic = "force-dynamic";

const ROLE_BADGE: Record<UserRole, string> = {
  ADMIN:      "bg-brand-100  text-brand-800",
  SALESMAN:   "bg-amber-100  text-amber-800",
  ACCOUNTANT: "bg-sky-100    text-sky-800",
  WAREHOUSE:  "bg-violet-100 text-violet-800",
};

export default async function AccountPage() {
  const me = await requireUser();
  const user = await prisma.user.findUnique({ where: { id: me.sub } });
  if (!user) notFound();

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-2xl font-semibold text-stone-900 mb-1">My account</h1>
      <p className="text-sm text-stone-500 mb-6">
        Your profile and password. Only an admin can change your name, email or roles.
      </p>

      {/* Profile (read-only) */}
      <section className="bg-white rounded-2xl border border-stone-200 p-5 mb-6">
        <h2 className="text-sm font-semibold text-stone-900 mb-3">Profile</h2>
        <dl className="text-sm space-y-2">
          <Row label="Name"  value={user.name} />
          <Row label="Email" value={<span className="font-mono text-xs">{user.email}</span>} />
          <Row
            label="Roles"
            value={
              <div className="flex flex-wrap gap-1">
                {user.roles.map((r) => (
                  <span key={r}
                        className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded ${ROLE_BADGE[r]}`}>
                    {ROLE_LABEL[r]}
                  </span>
                ))}
              </div>
            }
          />
          {user.route && <Row label="Route" value={user.route} />}
        </dl>
        <p className="mt-3 text-xs text-stone-400">
          Need a profile change? Ask an admin to update it under Settings → Users.
        </p>
      </section>

      {/* Change password */}
      <section className="bg-white rounded-2xl border border-stone-200 p-5">
        <h2 className="text-sm font-semibold text-stone-900">Change password</h2>
        <p className="text-xs text-stone-500 mt-1 mb-4">
          You&apos;ll need to enter your current password to confirm it&apos;s you.
        </p>
        <ChangeMyPasswordForm />
      </section>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-3">
      <dt className="w-24 shrink-0 text-[11px] uppercase tracking-wide text-stone-400 font-semibold">{label}</dt>
      <dd className="text-stone-900">{value}</dd>
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { UserForm } from "../../UserForm";
import { setUserActiveAction, updateUserAction } from "../../actions";
import { ChangePasswordForm } from "./ChangePasswordForm";
import { ConfirmButton } from "@/components/ConfirmButton";

export const dynamic = "force-dynamic";

export default async function EditUserPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("ADMIN");
  const me = await getCurrentUser();
  const { id } = await params;

  const [user, partyRoutes, userRoutes] = await Promise.all([
    prisma.user.findUnique({ where: { id } }),
    prisma.party.findMany({ where: { active: true, route: { not: null } }, distinct: ["route"], select: { route: true } }),
    prisma.user.findMany({  where: { active: true, route: { not: null } }, distinct: ["route"], select: { route: true } }),
  ]);
  if (!user) notFound();

  const knownRoutes = Array.from(new Set([
    ...partyRoutes.map((r) => r.route!),
    ...userRoutes.map((r)  => r.route!),
  ])).sort();

  const isSelf = me?.sub === id;

  return (
    <div className="max-w-2xl mx-auto">
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/settings/users" className="hover:text-brand-700">Users</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">{user.name}</span>
        {isSelf && <span className="ml-2 text-[10px] uppercase tracking-wide text-brand-700 bg-brand-50 px-1.5 py-0.5 rounded">you</span>}
      </nav>
      <h1 className="text-2xl font-semibold text-stone-900 mb-1">Edit user</h1>
      <p className="text-sm text-stone-500 mb-6">Update profile, roles, password and account status.</p>

      {/* Profile / roles */}
      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6">
        <UserForm
          action={updateUserAction}
          hiddenId={id}
          submitLabel="Save changes"
          showPassword={false}
          knownRoutes={knownRoutes}
          defaults={{
            id:            user.id,
            name:          user.name,
            email:         user.email,
            roles:         user.roles,
            route:         user.route,
            monthlyTarget: user.monthlyTarget ? Number(user.monthlyTarget) : null,
          }}
        />
        {isSelf && (
          <p className="mt-4 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            ⚠ You&apos;re editing your own account. You can&apos;t remove your Admin role or deactivate yourself
            (the system prevents it).
          </p>
        )}
      </div>

      {/* Change password */}
      <div className="mt-6 bg-white rounded-2xl border border-stone-200 p-5">
        <h2 className="text-sm font-semibold text-stone-900">Change password</h2>
        <p className="text-xs text-stone-500 mt-1 mb-3">
          Sets a new password for this user immediately. Use a separate strong password and share it with them.
        </p>
        <ChangePasswordForm userId={id} />
      </div>

      {/* Activate / Deactivate */}
      <div className="mt-6 bg-white rounded-2xl border border-stone-200 p-5">
        <h2 className="text-sm font-semibold text-stone-900">Account status</h2>
        <p className="text-xs text-stone-500 mt-1">
          {user.active
            ? "Deactivating prevents the user from logging in. Their history is preserved."
            : "This user is inactive and cannot log in."}
        </p>
        {isSelf ? (
          <p className="mt-3 text-xs text-stone-500 italic">
            You cannot deactivate your own account.
          </p>
        ) : (
          <form action={setUserActiveAction} className="mt-3">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="active" value={user.active ? "0" : "1"} />
            {user.active ? (
              <ConfirmButton
                message={`Deactivate ${user.name}? They won't be able to log in. You can reactivate any time.`}
                className="text-xs font-semibold uppercase tracking-wide px-3 py-1.5 rounded-lg transition
                           bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
              >
                Deactivate user
              </ConfirmButton>
            ) : (
              <button
                type="submit"
                className="text-xs font-semibold uppercase tracking-wide px-3 py-1.5 rounded-lg transition
                           bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
              >
                Reactivate user
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}

import Link from "next/link";
import { Prisma, UserRole } from "@prisma/client";
import { requireRole, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ROLE_LABEL } from "@/lib/auth-shared";

export const dynamic = "force-dynamic";

type Search = { q?: string; inactive?: string };

const ROLE_BADGE: Record<UserRole, string> = {
  ADMIN:      "bg-brand-100  text-brand-800",
  SALESMAN:   "bg-amber-100  text-amber-800",
  ACCOUNTANT: "bg-sky-100    text-sky-800",
  WAREHOUSE:  "bg-violet-100 text-violet-800",
};

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  await requireRole("ADMIN");
  const me = await getCurrentUser();
  const sp = await searchParams;

  const q = (sp.q ?? "").trim();
  const showInactive = sp.inactive === "1";

  const where: Prisma.UserWhereInput = {
    ...(showInactive ? {} : { active: true }),
    ...(q ? {
      OR: [
        { name:  { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
      ],
    } : {}),
  };

  const users = await prisma.user.findMany({
    where,
    orderBy: [{ active: "desc" }, { name: "asc" }],
  });

  return (
    <div className="max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <nav className="text-sm text-stone-500 mb-2">
            <span className="text-stone-700">Settings</span>
            <span className="mx-2">/</span>
            <span className="text-stone-700">Users</span>
          </nav>
          <h1 className="text-2xl font-semibold text-stone-900">Users &amp; access</h1>
          <p className="text-sm text-stone-500 mt-1">
            Staff accounts. Each user holds one or more roles, controlling what they can see in the app.
          </p>
        </div>
        <Link
          href="/settings/users/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white
                     hover:bg-brand-700 transition shadow-sm"
        >
          + Add User
        </Link>
      </div>

      {/* Filters */}
      <form action="/settings/users" method="get" className="flex items-center gap-3 mb-4">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search by name or email…"
          className="flex-1 max-w-sm rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm
                     focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
        <label className="flex items-center gap-2 text-xs text-stone-600 select-none">
          <input
            type="checkbox" name="inactive" value="1" defaultChecked={showInactive}
            className="rounded border-stone-300 text-brand-700 focus:ring-brand-500"
          />
          Show inactive
        </label>
        <button type="submit"
                className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50">
          Apply
        </button>
      </form>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wide">
            <tr>
              <th className="text-left  font-semibold px-4 py-3">Name</th>
              <th className="text-left  font-semibold px-4 py-3">Email</th>
              <th className="text-left  font-semibold px-4 py-3">Roles</th>
              <th className="text-left  font-semibold px-4 py-3">Route</th>
              <th className="text-left  font-semibold px-4 py-3">Status</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {users.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-12 text-center text-stone-400">No users match these filters.</td></tr>
            )}
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-stone-50">
                <td className="px-4 py-3">
                  <Link href={`/settings/users/${u.id}/edit`} className="font-medium text-stone-900 hover:text-brand-700">
                    {u.name}
                  </Link>
                  {u.id === me?.sub && (
                    <span className="ml-2 text-[10px] uppercase tracking-wide text-brand-700 bg-brand-50 px-1.5 py-0.5 rounded">
                      you
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-stone-700">{u.email}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    {u.roles.map((r) => (
                      <span key={r}
                            className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded ${ROLE_BADGE[r]}`}>
                        {ROLE_LABEL[r]}
                      </span>
                    ))}
                    {u.roles.length === 0 && <span className="text-xs text-red-600">No roles!</span>}
                  </div>
                </td>
                <td className="px-4 py-3 text-stone-700">{u.route ?? "—"}</td>
                <td className="px-4 py-3">
                  {u.active
                    ? <span className="text-xs text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">Active</span>
                    : <span className="text-xs text-stone-500 bg-stone-100 px-2 py-0.5 rounded">Inactive</span>}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link href={`/settings/users/${u.id}/edit`} className="text-xs font-medium text-brand-700 hover:text-brand-900">
                    Edit
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

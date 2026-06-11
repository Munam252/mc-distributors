import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { UserForm } from "../UserForm";
import { createUserAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function NewUserPage() {
  await requireRole("ADMIN");

  // Reuse routes already in use on either parties or users for the autocomplete.
  const [partyRoutes, userRoutes] = await Promise.all([
    prisma.party.findMany({ where: { active: true, route: { not: null } }, distinct: ["route"], select: { route: true } }),
    prisma.user.findMany({  where: { active: true, route: { not: null } }, distinct: ["route"], select: { route: true } }),
  ]);
  const knownRoutes = Array.from(new Set([
    ...partyRoutes.map((r) => r.route!),
    ...userRoutes.map((r)  => r.route!),
  ])).sort();

  return (
    <div className="max-w-2xl mx-auto">
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/settings/users" className="hover:text-brand-700">Users</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">New</span>
      </nav>
      <h1 className="text-2xl font-semibold text-stone-900 mb-1">Add user</h1>
      <p className="text-sm text-stone-500 mb-6">Create a staff account with one or more roles.</p>

      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6">
        <UserForm
          action={createUserAction}
          submitLabel="Create user"
          showPassword
          knownRoutes={knownRoutes}
        />
      </div>
    </div>
  );
}

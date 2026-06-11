import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PartyForm } from "../PartyForm";
import { createPartyAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function NewPartyPage() {
  await requireRole("ADMIN", "ACCOUNTANT");

  const existingRoutes = await prisma.party.findMany({
    where: { active: true, route: { not: null } },
    distinct: ["route"],
    select: { route: true },
  });
  const knownRoutes = existingRoutes.map((r) => r.route!).sort();

  return (
    <div className="max-w-2xl mx-auto">
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/parties" className="hover:text-brand-700">Parties</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">New</span>
      </nav>
      <h1 className="text-2xl font-semibold text-stone-900 mb-1">Add party</h1>
      <p className="text-sm text-stone-500 mb-6">Create a new retail or wholesale customer.</p>

      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6">
        <PartyForm
          action={createPartyAction}
          knownRoutes={knownRoutes}
          submitLabel="Create party"
        />
      </div>
    </div>
  );
}

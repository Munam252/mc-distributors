import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PartyForm } from "../../PartyForm";
import { updatePartyAction } from "../../actions";
import { deactivateById, reactivateById } from "./actions";
import { ConfirmButton } from "@/components/ConfirmButton";

export const dynamic = "force-dynamic";

export default async function EditPartyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("ADMIN", "ACCOUNTANT");
  const { id } = await params;

  const [party, routesRaw] = await Promise.all([
    prisma.party.findUnique({ where: { id } }),
    prisma.party.findMany({
      where: { active: true, route: { not: null } },
      distinct: ["route"],
      select: { route: true },
    }),
  ]);
  if (!party) notFound();
  const knownRoutes = routesRaw.map((r) => r.route!).sort();

  return (
    <div className="max-w-2xl mx-auto">
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/parties" className="hover:text-brand-700">Parties</Link>
        <span className="mx-2">/</span>
        <Link href={`/parties/${id}`} className="hover:text-brand-700">{party.name}</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">Edit</span>
      </nav>
      <h1 className="text-2xl font-semibold text-stone-900 mb-1">Edit party</h1>
      <p className="text-sm text-stone-500 mb-6">Update party details.</p>

      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6">
        <PartyForm
          action={updatePartyAction}
          hiddenId={id}
          knownRoutes={knownRoutes}
          submitLabel="Save changes"
          defaults={{
            name:           party.name,
            phone:          party.phone,
            address:        party.address,
            type:           party.type,
            route:          party.route,
            region:         party.region,
            licenseNo:      party.licenseNo,
            licenseExpiry:  party.licenseExpiry ? party.licenseExpiry.toISOString().slice(0, 10) : null,
            ntn:            party.ntn,
            nic:            party.nic,
            gst:            party.gst,
            filer:          party.filer,
            creditLimit:    Number(party.creditLimit),
            openingBalance: Number(party.openingBalance),
          }}
        />
      </div>

      {/* Danger zone */}
      <div className="mt-6 bg-white rounded-2xl border border-stone-200 p-5">
        <h2 className="text-sm font-semibold text-stone-900">Account status</h2>
        <p className="text-xs text-stone-500 mt-1">
          {party.active
            ? "Deactivating hides this party from default lists. Their history is preserved."
            : "This party is currently inactive and hidden from default lists."}
        </p>
        <form action={party.active ? deactivateById : reactivateById} className="mt-3">
          <input type="hidden" name="id" value={id} />
          {party.active ? (
            <ConfirmButton
              message={`Deactivate "${party.name}"? They will be hidden from default lists. You can reactivate any time.`}
              className="text-xs font-semibold uppercase tracking-wide px-3 py-1.5 rounded-lg transition
                         bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
            >
              Deactivate party
            </ConfirmButton>
          ) : (
            <button
              type="submit"
              className="text-xs font-semibold uppercase tracking-wide px-3 py-1.5 rounded-lg transition
                         bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
            >
              Reactivate party
            </button>
          )}
        </form>
      </div>
    </div>
  );
}

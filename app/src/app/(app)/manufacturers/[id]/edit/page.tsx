import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ManufacturerForm } from "../../ManufacturerForm";
import {
  deactivateManufacturerAction,
  reactivateManufacturerAction,
  updateManufacturerAction,
} from "../../actions";
import { ConfirmButton } from "@/components/ConfirmButton";

export const dynamic = "force-dynamic";

export default async function EditManufacturerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("ADMIN", "WAREHOUSE");
  const { id } = await params;

  const m = await prisma.manufacturer.findUnique({ where: { id } });
  if (!m) notFound();

  return (
    <div className="max-w-3xl mx-auto">
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/manufacturers" className="hover:text-brand-700">Manufacturers</Link>
        <span className="mx-2">/</span>
        <Link href={`/manufacturers/${id}`} className="hover:text-brand-700">{m.name}</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">Edit</span>
      </nav>
      <h1 className="text-2xl font-semibold text-stone-900 mb-1">Edit manufacturer</h1>
      <p className="text-sm text-stone-500 mb-6">Update manufacturer details.</p>

      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6">
        <ManufacturerForm
          action={updateManufacturerAction}
          hiddenId={id}
          submitLabel="Save changes"
          defaults={{
            name:             m.name,
            code:             m.code,
            phone:            m.phone,
            email:            m.email,
            address:          m.address,
            ntn:              m.ntn,
            stn:              m.stn,
            licenseNo:        m.licenseNo,
            licenseExpiry:    m.licenseExpiry ? m.licenseExpiry.toISOString().slice(0, 10) : null,
            paymentTermsDays: m.paymentTermsDays,
            notes:            m.notes,
          }}
        />
      </div>

      {/* Danger zone */}
      <div className="mt-6 bg-white rounded-2xl border border-stone-200 p-5">
        <h2 className="text-sm font-semibold text-stone-900">Manufacturer status</h2>
        <p className="text-xs text-stone-500 mt-1">
          {m.active
            ? "Deactivating hides this manufacturer from product dropdowns. Linked products keep their reference."
            : "This manufacturer is inactive and hidden from new product creation."}
        </p>
        <form action={m.active ? deactivateManufacturerAction : reactivateManufacturerAction} className="mt-3">
          <input type="hidden" name="id" value={id} />
          {m.active ? (
            <ConfirmButton
              message={`Deactivate "${m.name}"? Products linked to them stay linked; they're just hidden from the dropdown.`}
              className="text-xs font-semibold uppercase tracking-wide px-3 py-1.5 rounded-lg transition
                         bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
            >
              Deactivate manufacturer
            </ConfirmButton>
          ) : (
            <button type="submit"
                    className="text-xs font-semibold uppercase tracking-wide px-3 py-1.5 rounded-lg transition
                               bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100">
              Reactivate manufacturer
            </button>
          )}
        </form>
      </div>
    </div>
  );
}

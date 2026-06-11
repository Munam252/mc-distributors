import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { ManufacturerForm } from "../ManufacturerForm";
import { createManufacturerAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function NewManufacturerPage() {
  await requireRole("ADMIN", "WAREHOUSE");

  return (
    <div className="max-w-3xl mx-auto">
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/manufacturers" className="hover:text-brand-700">Manufacturers</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">New</span>
      </nav>
      <h1 className="text-2xl font-semibold text-stone-900 mb-1">Add manufacturer</h1>
      <p className="text-sm text-stone-500 mb-6">A brand owner / supplier we buy stock from.</p>

      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6">
        <ManufacturerForm action={createManufacturerAction} submitLabel="Create manufacturer" />
      </div>
    </div>
  );
}

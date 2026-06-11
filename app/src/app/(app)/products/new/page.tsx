import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ProductForm } from "../ProductForm";
import { createProductAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function NewProductPage() {
  await requireRole("ADMIN", "WAREHOUSE");
  const manufacturers = await prisma.manufacturer.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, code: true },
  });

  return (
    <div className="max-w-2xl mx-auto">
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/products" className="hover:text-brand-700">Products</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">New</span>
      </nav>
      <h1 className="text-2xl font-semibold text-stone-900 mb-1">Add product</h1>
      <p className="text-sm text-stone-500 mb-6">Create a new SKU. Stock and batches are added separately.</p>

      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6">
        <ProductForm
          action={createProductAction}
          submitLabel="Create product"
          manufacturers={manufacturers}
        />
      </div>
    </div>
  );
}

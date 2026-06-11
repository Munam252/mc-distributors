import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ProductForm } from "../../ProductForm";
import { updateProductAction, deactivateProductAction, reactivateProductAction } from "../../actions";
import { ConfirmButton } from "@/components/ConfirmButton";

export const dynamic = "force-dynamic";

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("ADMIN", "WAREHOUSE");
  const { id } = await params;

  const [product, manufacturers] = await Promise.all([
    prisma.product.findUnique({ where: { id } }),
    prisma.manufacturer.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true },
    }),
  ]);
  if (!product) notFound();

  return (
    <div className="max-w-2xl mx-auto">
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/products" className="hover:text-brand-700">Products</Link>
        <span className="mx-2">/</span>
        <Link href={`/products/${id}`} className="hover:text-brand-700">{product.name}</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">Edit</span>
      </nav>
      <h1 className="text-2xl font-semibold text-stone-900 mb-1">Edit product</h1>
      <p className="text-sm text-stone-500 mb-6">Update product details.</p>

      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6">
        <ProductForm
          action={updateProductAction}
          hiddenId={id}
          submitLabel="Save changes"
          manufacturers={manufacturers}
          defaults={{
            name:           product.name,
            unit:           product.unit,
            code:           product.code,
            pack:           product.pack,
            tradePrice:     product.tradePrice ? Number(product.tradePrice) : null,
            manufacturerId: product.manufacturerId,
            groupName:      product.groupName,
            groupCode:      product.groupCode,
            retailPrice:    Number(product.retailPrice),
            wholesalePrice: Number(product.wholesalePrice),
            reorderLevel:   product.reorderLevel,
          }}
        />
      </div>

      <div className="mt-6 bg-white rounded-2xl border border-stone-200 p-5">
        <h2 className="text-sm font-semibold text-stone-900">Product status</h2>
        <p className="text-xs text-stone-500 mt-1">
          {product.active
            ? "Deactivating hides this product from new sales but keeps its history."
            : "This product is currently inactive."}
        </p>
        <form action={product.active ? deactivateProductAction : reactivateProductAction} className="mt-3">
          <input type="hidden" name="id" value={id} />
          {product.active ? (
            <ConfirmButton
              message={`Deactivate "${product.name}"? It will be hidden from new sales but past invoices stay intact.`}
              className="text-xs font-semibold uppercase tracking-wide px-3 py-1.5 rounded-lg transition
                         bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
            >
              Deactivate product
            </ConfirmButton>
          ) : (
            <button
              type="submit"
              className="text-xs font-semibold uppercase tracking-wide px-3 py-1.5 rounded-lg transition
                         bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
            >
              Reactivate product
            </button>
          )}
        </form>
      </div>
    </div>
  );
}

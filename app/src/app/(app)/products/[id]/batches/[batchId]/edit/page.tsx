import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { BatchForm } from "../../BatchForm";
import { deleteBatchAction } from "../../actions";
import { ConfirmButton } from "@/components/ConfirmButton";

export const dynamic = "force-dynamic";

export default async function EditBatchPage({
  params,
}: {
  params: Promise<{ id: string; batchId: string }>;
}) {
  await requireRole("ADMIN", "WAREHOUSE");
  const { id, batchId } = await params;

  const [product, batch] = await Promise.all([
    prisma.product.findUnique({ where: { id } }),
    prisma.batch.findUnique({ where: { id: batchId } }),
  ]);
  if (!product || !batch || batch.productId !== id) notFound();

  return (
    <div className="max-w-2xl mx-auto">
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/products" className="hover:text-brand-700">Products</Link>
        <span className="mx-2">/</span>
        <Link href={`/products/${id}`} className="hover:text-brand-700">{product.name}</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">Edit batch {batch.batchNo}</span>
      </nav>
      <h1 className="text-2xl font-semibold text-stone-900 mb-1">
        Edit batch — <span className="font-mono text-xl">{batch.batchNo}</span>
      </h1>
      <p className="text-sm text-stone-500 mb-6">
        Update batch details. Be careful with stock quantity — once Sales is built it will be locked here.
      </p>

      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6">
        <BatchForm
          mode={{
            kind:      "edit",
            batchId,
            productId: id,
            defaults: {
              batchNo:    batch.batchNo,
              expiryDate: batch.expiryDate.toISOString().slice(0, 10),
              qtyInStock: batch.qtyInStock,
              costPrice:  Number(batch.costPrice),
            },
          }}
        />
      </div>

      {/* Danger zone — delete */}
      <div className="mt-6 bg-white rounded-2xl border border-red-200 p-5">
        <h2 className="text-sm font-semibold text-red-700">Delete batch</h2>
        <p className="text-xs text-stone-500 mt-1">
          Permanently removes this batch. Only safe before sales activity exists for it.
          Once the Sales module is built, deletion will be blocked if any invoice references this batch.
        </p>
        <form action={deleteBatchAction} className="mt-3">
          <input type="hidden" name="batchId" value={batchId} />
          <ConfirmButton
            message={`Permanently delete batch ${batch.batchNo}? This cannot be undone.`}
            className="text-xs font-semibold uppercase tracking-wide px-3 py-1.5 rounded-lg transition
                       bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
          >
            Delete batch
          </ConfirmButton>
        </form>
      </div>
    </div>
  );
}

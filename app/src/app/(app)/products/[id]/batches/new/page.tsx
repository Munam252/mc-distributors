import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { BatchForm } from "../BatchForm";

export const dynamic = "force-dynamic";

export default async function NewBatchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("ADMIN", "WAREHOUSE");
  const { id } = await params;

  const product = await prisma.product.findUnique({ where: { id } });
  if (!product) notFound();

  return (
    <div className="max-w-2xl mx-auto">
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/products" className="hover:text-brand-700">Products</Link>
        <span className="mx-2">/</span>
        <Link href={`/products/${id}`} className="hover:text-brand-700">{product.name}</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">Add batch</span>
      </nav>
      <h1 className="text-2xl font-semibold text-stone-900 mb-1">Add batch — {product.name}</h1>
      <p className="text-sm text-stone-500 mb-6">Record incoming stock with its batch number and expiry date.</p>

      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6">
        <BatchForm mode={{ kind: "create", productId: id }} />
      </div>
    </div>
  );
}

import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ExpiryEventForm } from "./ExpiryEventForm";

export const dynamic = "force-dynamic";

export default async function NewExpiryEventPage() {
  await requireRole("ADMIN", "WAREHOUSE");

  // Pull all in-stock batches with their product. Typical pharma distributor
  // has a few thousand batches max; fits comfortably in memory.
  const batches = await prisma.batch.findMany({
    where: { qtyInStock: { gt: 0 } },
    orderBy: { expiryDate: "asc" },
    include: { product: { select: { name: true, unit: true } } },
  });

  const batchesLite = batches.map((b) => ({
    id:         b.id,
    productName: b.product.name,
    unit:        b.product.unit,
    batchNo:     b.batchNo,
    expiryDate:  b.expiryDate.toISOString(),
    qtyInStock:  b.qtyInStock,
    costPrice:   Number(b.costPrice),
  }));

  return (
    <div className="max-w-3xl mx-auto">
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/inventory" className="hover:text-brand-700">Inventory</Link>
        <span className="mx-2">/</span>
        <Link href="/inventory/expiry-log" className="hover:text-brand-700">Expiry / Damage Log</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">Record event</span>
      </nav>
      <h1 className="text-2xl font-semibold text-stone-900 mb-1">Record expiry / damage event</h1>
      <p className="text-sm text-stone-500 mb-6">
        Mark stock as damaged, returned to the supplier, or written off as loss.
        Stock will be decremented automatically.
      </p>

      <ExpiryEventForm batches={batchesLite} />
    </div>
  );
}

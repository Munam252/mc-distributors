import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ReturnForm } from "./ReturnForm";

export const dynamic = "force-dynamic";

export default async function NewReturnPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("ADMIN", "ACCOUNTANT");
  const { id } = await params;

  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: {
      party: true,
      items: {
        include: {
          product: { select: { name: true, unit: true } },
          batch:   { select: { batchNo: true } },
        },
      },
      returns: { include: { items: { select: { batchId: true, qty: true } } } },
    },
  });
  if (!invoice) notFound();

  // Compute already-returned per batchId (matches the action's logic)
  const alreadyReturned = new Map<string, number>();
  for (const r of invoice.returns) {
    for (const it of r.items) {
      alreadyReturned.set(it.batchId, (alreadyReturned.get(it.batchId) ?? 0) + it.qty);
    }
  }

  const lines = invoice.items.map((it) => ({
    id:          it.id,
    productName: it.product.name,
    unit:        it.product.unit,
    batchNo:     it.batch.batchNo,
    rate:        Number(it.rate),
    originalQty: it.qty,
    returnedQty: alreadyReturned.get(it.batchId) ?? 0,
  }));

  const allReturned = lines.every((l) => l.originalQty - l.returnedQty <= 0);

  return (
    <div className="max-w-4xl mx-auto">
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/sales" className="hover:text-brand-700">Sales</Link>
        <span className="mx-2">/</span>
        <Link href={`/sales/${id}`} className="hover:text-brand-700 font-mono text-xs">{invoice.invoiceNo}</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">Return items</span>
      </nav>
      <h1 className="text-2xl font-semibold text-stone-900 mb-1">Return items</h1>
      <p className="text-sm text-stone-500 mb-6">
        Against invoice <span className="font-mono">{invoice.invoiceNo}</span>, party <strong>{invoice.party.name}</strong>.
      </p>

      {allReturned ? (
        <div className="rounded-2xl border border-stone-300 bg-stone-50 p-10 text-center">
          <p className="text-sm text-stone-500">
            All items on this invoice have already been returned. Nothing to do here.
          </p>
        </div>
      ) : (
        <ReturnForm invoiceId={id} lines={lines} />
      )}
    </div>
  );
}

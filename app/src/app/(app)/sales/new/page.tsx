import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NewInvoiceForm } from "./NewInvoiceForm";

export const dynamic = "force-dynamic";

/**
 * Loads the inputs the new-invoice form needs:
 *   - parties (active only)
 *   - products (active only) with their non-expired in-stock batches
 *
 * We hand the full list to the client so the product picker and batch
 * selection can run snappily. For typical distributor data sizes
 * (hundreds of SKUs, thousands of batches) this is fine.
 */
export default async function NewInvoicePage() {
  await requireRole("ADMIN", "ACCOUNTANT");

  const [parties, products] = await Promise.all([
    prisma.party.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: {
        id: true, name: true, type: true, phone: true, route: true,
        creditLimit: true, balance: true,
      },
    }),
    prisma.product.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: {
        id: true, name: true, unit: true,
        retailPrice: true, wholesalePrice: true,
        batches: {
          where: { qtyInStock: { gt: 0 } },
          orderBy: { expiryDate: "asc" }, // FIFO
          select: { id: true, batchNo: true, expiryDate: true, qtyInStock: true },
        },
      },
    }),
  ]);

  // Strip Decimal types — client component needs plain numbers
  const partiesLite = parties.map((p) => ({
    id: p.id, name: p.name, type: p.type, phone: p.phone, route: p.route,
    creditLimit: Number(p.creditLimit),
    balance:     Number(p.balance),
  }));
  const productsLite = products.map((p) => ({
    id: p.id, name: p.name, unit: p.unit,
    retailPrice:    Number(p.retailPrice),
    wholesalePrice: Number(p.wholesalePrice),
    batches: p.batches.map((b) => ({
      id: b.id, batchNo: b.batchNo,
      expiryDate: b.expiryDate.toISOString(),
      qtyInStock: b.qtyInStock,
    })),
  }));

  return (
    <div className="max-w-6xl mx-auto">
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/sales" className="hover:text-brand-700">Sales</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">New invoice</span>
      </nav>
      <h1 className="text-2xl font-semibold text-stone-900 mb-1">New invoice</h1>
      <p className="text-sm text-stone-500 mb-6">Pick a party, add products line-by-line. Inventory updates automatically on save.</p>

      <NewInvoiceForm parties={partiesLite} products={productsLite} />
    </div>
  );
}

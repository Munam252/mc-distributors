import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DispatchForm } from "./DispatchForm";

export const dynamic = "force-dynamic";

/**
 * Multi-order dispatch. Accepts ?orders=id1,id2,id3 — orders must all be
 * APPROVED and for the same party. Single-order dispatch is just N=1.
 */
export default async function DispatchPage({
  searchParams,
}: {
  searchParams: Promise<{ orders?: string }>;
}) {
  await requireRole("ADMIN", "WAREHOUSE");
  const sp = await searchParams;

  const orderIds = (sp.orders ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (orderIds.length === 0) redirect("/orders");

  const orders = await prisma.order.findMany({
    where: { id: { in: orderIds } },
    include: {
      party:    true,
      salesman: { select: { id: true, name: true } },
      items: {
        include: {
          product: {
            select: {
              id: true, name: true, unit: true,
              batches: {
                where: { qtyInStock: { gt: 0 } },
                orderBy: { expiryDate: "asc" },
                select: { id: true, batchNo: true, expiryDate: true, qtyInStock: true },
              },
            },
          },
        },
      },
    },
  });

  if (orders.length === 0) notFound();
  if (orders.length !== orderIds.length) {
    // Some IDs didn't resolve — bounce back
    redirect("/orders");
  }
  // All must be APPROVED + same party
  if (!orders.every((o) => o.status === "APPROVED")) redirect("/orders");
  const partyId = orders[0].partyId;
  if (!orders.every((o) => o.partyId === partyId))  redirect("/orders");

  const party = orders[0].party;

  // Flatten lines from every order into a single list the warehouse sees
  const linesLite = orders.flatMap((o) => o.items.map((it) => ({
    orderId:     o.id,
    orderNo:     o.orderNo,
    salesmanName: o.salesman.name,
    orderItemId: it.id,
    productId:   it.product.id,
    productName: it.product.name,
    unit:        it.product.unit,
    qty:         it.qty,
    rate:        Number(it.rate),
    batches:     it.product.batches.map((b) => ({
      id: b.id,
      batchNo: b.batchNo,
      expiryDate: b.expiryDate.toISOString(),
      qtyInStock: b.qtyInStock,
    })),
  })));

  const ordersLite = orders.map((o) => ({
    id: o.id, orderNo: o.orderNo, salesmanName: o.salesman.name,
  }));

  return (
    <div className="max-w-5xl mx-auto">
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/orders" className="hover:text-brand-700">Orders</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">
          Dispatch {orders.length === 1 ? orders[0].orderNo : `${orders.length} orders`}
        </span>
      </nav>
      <h1 className="text-2xl font-semibold text-stone-900 mb-1">
        Dispatch{orders.length > 1 ? " together" : ""}
      </h1>
      <p className="text-sm text-stone-500 mb-6">
        {orders.length === 1
          ? "Pick the batches you're sending from for each line, then set the payment mode."
          : `Merging ${orders.length} approved orders for ${party.name} into one invoice. Each line keeps its booking-salesman attribution.`}
      </p>

      <DispatchForm
        orders={ordersLite}
        partyName={party.name}
        partyType={party.type}
        partyBalance={Number(party.balance)}
        partyCreditLimit={Number(party.creditLimit)}
        lines={linesLite}
      />
    </div>
  );
}

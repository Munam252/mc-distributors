import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NewOrderForm } from "./NewOrderForm";

export const dynamic = "force-dynamic";

export default async function NewOrderPage() {
  const me = await requireRole("SALESMAN", "ADMIN");

  // Load my own user record for route info — salesmen typically book for parties on their route.
  const meUser = await prisma.user.findUnique({ where: { id: me.sub }, select: { route: true } });

  // Parties: salesmen see all active parties; we soft-prioritise their own route at the top.
  const parties = await prisma.party.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, phone: true, type: true, route: true, region: true, balance: true, creditLimit: true },
  });

  // Products: all active. No batch picking here — that happens at dispatch.
  const products = await prisma.product.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, unit: true, retailPrice: true, wholesalePrice: true },
  });

  const partiesLite = parties.map((p) => ({
    id: p.id, name: p.name, phone: p.phone, type: p.type, route: p.route, region: p.region,
    balance: Number(p.balance), creditLimit: Number(p.creditLimit),
  }));
  const productsLite = products.map((p) => ({
    id: p.id, name: p.name, unit: p.unit,
    retailPrice: Number(p.retailPrice), wholesalePrice: Number(p.wholesalePrice),
  }));

  return (
    <div className="max-w-5xl mx-auto">
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/my-orders" className="hover:text-brand-700">My Orders</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">New booking</span>
      </nav>
      <h1 className="text-2xl font-semibold text-stone-900 mb-1">Book new order</h1>
      <p className="text-sm text-stone-500 mb-6">
        Pick a party and the items you&apos;re ordering. The warehouse will pick batches at dispatch.
      </p>

      <NewOrderForm parties={partiesLite} products={productsLite} myRoute={meUser?.route ?? null} />
    </div>
  );
}

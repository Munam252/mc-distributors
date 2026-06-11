import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Salesman's own order detail page redirects to the shared /orders/[id] view —
// one place to maintain the layout. /orders/[id] enforces visibility rules.
export default async function MyOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const me = await requireRole("SALESMAN", "ADMIN");
  const { id } = await params;

  const order = await prisma.order.findUnique({ where: { id }, select: { id: true, salesmanId: true } });
  if (!order) notFound();
  if (order.salesmanId !== me.sub && !me.roles.includes("ADMIN")) redirect("/forbidden");

  redirect(`/orders/${id}`);
}

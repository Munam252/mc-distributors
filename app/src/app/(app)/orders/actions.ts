"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { OrderStatus, Prisma, UserRole } from "@prisma/client";
import { requireRole, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// ─────────────────────────────────────────────
// Booking (Salesman / Admin)
// ─────────────────────────────────────────────

const itemSchema = z.object({
  productId: z.string().min(1),
  qty:       z.number().int().positive(),
  rate:      z.number().min(0),
});

const orderSchema = z.object({
  partyId: z.string().min(1, "Pick a party"),
  notes:   z.string().max(500).optional(),
  items:   z.array(itemSchema).min(1, "Add at least one item"),
});

export type OrderFormState = {
  error?:       string;
  fieldErrors?: Record<string, string>;
};

async function nextOrderNo(tx: Prisma.TransactionClient, date: Date): Promise<string> {
  const year = date.getFullYear();
  const key  = `order-${year}`;
  const c = await tx.counter.upsert({
    where:  { key },
    create: { key, value: 1 },
    update: { value: { increment: 1 } },
  });
  return `ORD-${year}-${String(c.value).padStart(4, "0")}`;
}

/**
 * Book a new order. SALESMAN books for themselves; ADMIN can also book on
 * a salesman's behalf — for simplicity, when ADMIN books we set them as the
 * salesman on the record.
 */
export async function createOrderAction(
  _prev: OrderFormState,
  formData: FormData,
): Promise<OrderFormState> {
  const me = await requireRole("SALESMAN", "ADMIN");

  let items: unknown;
  try { items = JSON.parse(String(formData.get("items") ?? "[]")); }
  catch { return { error: "Invalid line items payload." }; }

  const parsed = orderSchema.safeParse({
    partyId: String(formData.get("partyId") ?? ""),
    notes:   String(formData.get("notes") ?? "") || undefined,
    items,
  });
  if (!parsed.success) {
    const fe: Record<string, string> = {};
    for (const i of parsed.error.issues) {
      const k = i.path[0]?.toString();
      if (k && !fe[k]) fe[k] = i.message;
    }
    return { error: "Please fix the highlighted fields.", fieldErrors: fe };
  }
  const d = parsed.data;

  let newOrderId: string;
  try {
    newOrderId = await prisma.$transaction(async (tx) => {
      const party = await tx.party.findUnique({ where: { id: d.partyId } });
      if (!party)        throw new Error("Party not found.");
      if (!party.active) throw new Error("Party is inactive.");

      const orderNo = await nextOrderNo(tx, new Date());

      const order = await tx.order.create({
        data: {
          orderNo,
          partyId:    party.id,
          salesmanId: me.sub,
          status:     OrderStatus.BOOKED,
          notes:      d.notes,
          items: {
            create: d.items.map((it) => ({
              productId: it.productId,
              qty:       it.qty,
              rate:      it.rate,
            })),
          },
        },
      });
      return order.id;
    });
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : "Failed to book order." };
  }

  revalidatePath("/my-orders");
  revalidatePath("/orders");
  revalidatePath("/dashboard");
  // Salesman lands on /my-orders/[id]; admin booking lands the same.
  redirect(`/my-orders/${newOrderId}`);
}

// ─────────────────────────────────────────────
// Lifecycle transitions (admin / accountant / warehouse / owner-salesman)
// ─────────────────────────────────────────────

async function loadOrderForTransition(id: string) {
  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) throw new Error("Order not found.");
  return order;
}

function canManageAs(roles: UserRole[], allowed: UserRole[]): boolean {
  return allowed.some((r) => roles.includes(r));
}

export async function approveOrderAction(formData: FormData): Promise<void> {
  const me = await requireRole("ADMIN", "ACCOUNTANT");
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const order = await loadOrderForTransition(id);
  if (order.status !== "BOOKED") throw new Error(`Cannot approve an order that is ${order.status}.`);

  await prisma.order.update({
    where: { id },
    data:  {
      status:       OrderStatus.APPROVED,
      approvedAt:   new Date(),
      approvedById: me.sub,
    },
  });
  revalidatePath("/orders");
  revalidatePath(`/orders/${id}`);
  revalidatePath("/dashboard");
}

export async function cancelOrderAction(formData: FormData): Promise<void> {
  const me = await requireUser();
  const id     = String(formData.get("id") ?? "");
  const reason = String(formData.get("reason") ?? "") || null;
  if (!id) return;

  const order = await loadOrderForTransition(id);
  if (order.status === "DISPATCHED" || order.status === "DELIVERED" || order.status === "CANCELLED") {
    throw new Error(`Cannot cancel an order that is ${order.status}.`);
  }

  // Admin/Accountant can cancel anything; salesman can cancel only their own.
  const isAdminOrAcc = canManageAs(me.roles, ["ADMIN", "ACCOUNTANT"]);
  if (!isAdminOrAcc && !(me.roles.includes("SALESMAN") && order.salesmanId === me.sub)) {
    throw new Error("You don't have permission to cancel this order.");
  }

  await prisma.order.update({
    where: { id },
    data: {
      status:        OrderStatus.CANCELLED,
      cancelledAt:   new Date(),
      cancelledById: me.sub,
      cancelReason:  reason,
    },
  });
  revalidatePath("/orders");
  revalidatePath(`/orders/${id}`);
  revalidatePath("/my-orders");
  revalidatePath("/dashboard");
}

export async function markDeliveredAction(formData: FormData): Promise<void> {
  const me = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const order = await loadOrderForTransition(id);
  if (order.status !== "DISPATCHED") {
    throw new Error(`Cannot mark delivered — order is ${order.status}.`);
  }

  // Admin or the order's own salesman.
  const isAdmin = me.roles.includes("ADMIN");
  if (!isAdmin && !(me.roles.includes("SALESMAN") && order.salesmanId === me.sub)) {
    throw new Error("You don't have permission to mark this order delivered.");
  }

  await prisma.order.update({
    where: { id },
    data:  { status: OrderStatus.DELIVERED, deliveredAt: new Date() },
  });
  revalidatePath("/orders");
  revalidatePath(`/orders/${id}`);
  revalidatePath("/my-orders");
}

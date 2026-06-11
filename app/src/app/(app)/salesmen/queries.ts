// Shared queries for salesman performance.
// Used by both /salesmen (leaderboard) and /salesmen/[id] (per-salesman).

import { prisma } from "@/lib/prisma";
import {
  achievementPct,
  computeCommission,
  type CommissionResult,
} from "@/lib/commission";
import type { CommissionConfig, User } from "@prisma/client";

export type SalesmanStats = {
  user: Pick<User, "id" | "name" | "route">;
  target:           number;
  netSales:         number;
  recovery:         number;
  ordersBooked:     number;
  ordersDispatched: number;
  achievementPct:   number;
  commission:       CommissionResult;
};

/**
 * Compute performance for one salesman over a date range.
 * - netSales:        sum of invoice_item.amount where salesman_id = X and invoice in range
 * - recovery:        sum of payment.amount from parties whose route matches the salesman's
 * - ordersBooked:    count of orders booked by this salesman in range
 * - ordersDispatched count of those that have already shipped
 *
 * Note: returns subtraction is not yet wired through. When it is, we'll subtract
 * sales_return_items.amount whose source invoice_item.salesman_id was this user.
 */
export async function computeStatsForSalesman(opts: {
  user:   Pick<User, "id" | "name" | "route" | "monthlyTarget">;
  from:   Date;
  to:     Date;
  config: CommissionConfig;
}): Promise<SalesmanStats> {
  const { user, from, to, config } = opts;
  const target = user.monthlyTarget ? Number(user.monthlyTarget) : 0;

  const [salesAgg, recoveryAgg, ordersAgg, dispatchedAgg] = await Promise.all([
    prisma.invoiceItem.aggregate({
      where: {
        salesmanId: user.id,
        invoice:    { date: { gte: from, lte: to }, status: { not: "CANCELLED" } },
      },
      _sum: { amount: true },
    }),
    user.route
      ? prisma.payment.aggregate({
          where: {
            date: { gte: from, lte: to },
            party: { route: user.route },
          },
          _sum: { amount: true },
        })
      : Promise.resolve({ _sum: { amount: null } as { amount: number | null } }),
    prisma.order.count({
      where: { salesmanId: user.id, bookedAt: { gte: from, lte: to } },
    }),
    prisma.order.count({
      where: {
        salesmanId: user.id,
        bookedAt:   { gte: from, lte: to },
        status:     { in: ["DISPATCHED", "DELIVERED"] },
      },
    }),
  ]);

  const netSales = Number(salesAgg._sum.amount ?? 0);
  const recovery = Number(recoveryAgg._sum.amount ?? 0);

  return {
    user:             { id: user.id, name: user.name, route: user.route },
    target,
    netSales,
    recovery,
    ordersBooked:     ordersAgg,
    ordersDispatched: dispatchedAgg,
    achievementPct:   achievementPct({ netSales, target }),
    commission:       computeCommission(config, { netSales, recovery, target }),
  };
}

/** Get the singleton commission config row, creating defaults if missing. */
export async function getCommissionConfig(): Promise<CommissionConfig> {
  return await prisma.commissionConfig.upsert({
    where:  { id: 1 },
    create: { id: 1 },
    update: {},
  });
}

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CommissionModel } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  activeModel:       z.nativeEnum(CommissionModel),
  flatPct:           z.coerce.number().min(0).max(100),
  tier1MinPct:       z.coerce.number().min(0).max(1000),
  tier1Pct:          z.coerce.number().min(0).max(100),
  tier2MinPct:       z.coerce.number().min(0).max(1000),
  tier2Pct:          z.coerce.number().min(0).max(100),
  tier3MinPct:       z.coerce.number().min(0).max(1000),
  tier3Pct:          z.coerce.number().min(0).max(100),
  hybridSalesPct:    z.coerce.number().min(0).max(100),
  hybridRecoveryPct: z.coerce.number().min(0).max(100),
  hybridBonusAmount: z.coerce.number().min(0).max(99_999_999),
  hybridBonusMinPct: z.coerce.number().min(0).max(1000),
}).refine((d) => d.tier1MinPct < d.tier2MinPct && d.tier2MinPct < d.tier3MinPct, {
  message: "Tiered thresholds must be strictly increasing (T1 < T2 < T3).",
  path: ["tier2MinPct"],
});

export type CommissionConfigState = {
  error?:       string;
  fieldErrors?: Record<string, string>;
  ok?:          string;
};

export async function updateCommissionConfigAction(
  _prev: CommissionConfigState,
  formData: FormData,
): Promise<CommissionConfigState> {
  await requireRole("ADMIN");

  const parsed = schema.safeParse({
    activeModel:       String(formData.get("activeModel") ?? ""),
    flatPct:           String(formData.get("flatPct") ?? "0"),
    tier1MinPct:       String(formData.get("tier1MinPct") ?? "0"),
    tier1Pct:          String(formData.get("tier1Pct") ?? "0"),
    tier2MinPct:       String(formData.get("tier2MinPct") ?? "0"),
    tier2Pct:          String(formData.get("tier2Pct") ?? "0"),
    tier3MinPct:       String(formData.get("tier3MinPct") ?? "0"),
    tier3Pct:          String(formData.get("tier3Pct") ?? "0"),
    hybridSalesPct:    String(formData.get("hybridSalesPct") ?? "0"),
    hybridRecoveryPct: String(formData.get("hybridRecoveryPct") ?? "0"),
    hybridBonusAmount: String(formData.get("hybridBonusAmount") ?? "0"),
    hybridBonusMinPct: String(formData.get("hybridBonusMinPct") ?? "0"),
  });
  if (!parsed.success) {
    const fe: Record<string, string> = {};
    for (const i of parsed.error.issues) {
      const k = i.path[0]?.toString();
      if (k && !fe[k]) fe[k] = i.message;
    }
    return { error: "Please fix the highlighted fields.", fieldErrors: fe };
  }

  await prisma.commissionConfig.upsert({
    where:  { id: 1 },
    create: { id: 1, ...parsed.data },
    update: parsed.data,
  });

  revalidatePath("/settings/commission");
  revalidatePath("/salesmen");
  return { ok: "Saved. Commission for every salesman recalculates from now on." };
}

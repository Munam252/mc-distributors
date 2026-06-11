import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getCommissionConfig } from "@/app/(app)/salesmen/queries";
import { CommissionConfigForm } from "./CommissionConfigForm";

export const dynamic = "force-dynamic";

export default async function CommissionConfigPage() {
  await requireRole("ADMIN");
  const config = await getCommissionConfig();

  return (
    <div className="max-w-3xl mx-auto">
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/settings" className="hover:text-brand-700">Settings</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">Commission</span>
      </nav>
      <h1 className="text-2xl font-semibold text-stone-900 mb-1">Commission engine</h1>
      <p className="text-sm text-stone-500 mb-6">
        Pick the model used to calculate salesman commission. Rates apply to every salesman; achievement
        bonuses use each salesman&apos;s monthly target (set in Settings → Users).
      </p>

      <CommissionConfigForm
        defaults={{
          activeModel:       config.activeModel,
          flatPct:           Number(config.flatPct),
          tier1MinPct:       Number(config.tier1MinPct),
          tier1Pct:          Number(config.tier1Pct),
          tier2MinPct:       Number(config.tier2MinPct),
          tier2Pct:          Number(config.tier2Pct),
          tier3MinPct:       Number(config.tier3MinPct),
          tier3Pct:          Number(config.tier3Pct),
          hybridSalesPct:    Number(config.hybridSalesPct),
          hybridRecoveryPct: Number(config.hybridRecoveryPct),
          hybridBonusAmount: Number(config.hybridBonusAmount),
          hybridBonusMinPct: Number(config.hybridBonusMinPct),
        }}
      />
    </div>
  );
}

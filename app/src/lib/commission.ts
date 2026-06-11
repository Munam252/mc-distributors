// Commission math — pure functions, no DB access.
// Used by the salesman leaderboard, individual perf page, and the commission
// preview on /settings/commission.
//
// All three models defined in CLAUDE.md:
//   FLAT   — % of net sales
//   TIERED — % bracket based on achievement vs target
//   HYBRID — % of sales paid on dispatch + % of recovery paid on collection
//            + flat bonus if achievement ≥ threshold
//
// Returns BOTH the amount and a human-readable breakdown so the UI can
// explain how the figure was reached.

import type { CommissionConfig, CommissionModel } from "@prisma/client";

export type CommissionInput = {
  netSales: number;   // sum of invoice_item.amount attributed to this salesman, minus returns
  recovery: number;   // sum of payment.amount from parties on this salesman's route
  target:   number;   // their monthly target (0 disables tier/bonus logic)
};

export type CommissionResult = {
  amount:    number;
  model:     CommissionModel;
  parts: { label: string; value: number }[]; // breakdown rows for UI
};

function n(v: unknown): number {
  return typeof v === "number" ? v : Number(v ?? 0);
}

function pct(x: number): string {
  return `${x.toFixed(1)}%`;
}

/** Achievement % vs target. Returns 0 if no target set. */
export function achievementPct({ netSales, target }: { netSales: number; target: number }): number {
  if (!target || target <= 0) return 0;
  return (netSales / target) * 100;
}

export function computeCommission(
  config: CommissionConfig,
  input:  CommissionInput,
): CommissionResult {
  switch (config.activeModel) {
    case "FLAT":   return flat(config, input);
    case "TIERED": return tiered(config, input);
    case "HYBRID": return hybrid(config, input);
  }
}

function flat(c: CommissionConfig, i: CommissionInput): CommissionResult {
  const rate = n(c.flatPct);
  const amount = i.netSales * (rate / 100);
  return {
    amount,
    model: "FLAT",
    parts: [
      { label: `${pct(rate)} of net sales (${money(i.netSales)})`, value: amount },
    ],
  };
}

function tiered(c: CommissionConfig, i: CommissionInput): CommissionResult {
  const ach = achievementPct(i);
  const t1Min = n(c.tier1MinPct), t1 = n(c.tier1Pct);
  const t2Min = n(c.tier2MinPct), t2 = n(c.tier2Pct);
  const t3Min = n(c.tier3MinPct), t3 = n(c.tier3Pct);

  let rate = 0;
  let bracketLabel = `Below ${pct(t1Min)} achievement — no commission`;
  if (ach >= t3Min) {
    rate = t3;
    bracketLabel = `≥ ${pct(t3Min)} achievement → ${pct(t3)} of net sales`;
  } else if (ach >= t2Min) {
    rate = t2;
    bracketLabel = `${pct(t2Min)}–${pct(t3Min)} achievement → ${pct(t2)} of net sales`;
  } else if (ach >= t1Min) {
    rate = t1;
    bracketLabel = `${pct(t1Min)}–${pct(t2Min)} achievement → ${pct(t1)} of net sales`;
  }
  const amount = i.netSales * (rate / 100);
  return {
    amount,
    model: "TIERED",
    parts: [
      { label: `Achievement: ${pct(ach)} (sales ${money(i.netSales)} vs target ${money(i.target)})`, value: 0 },
      { label: bracketLabel,                                                                          value: amount },
    ],
  };
}

function hybrid(c: CommissionConfig, i: CommissionInput): CommissionResult {
  const sRate    = n(c.hybridSalesPct);
  const rRate    = n(c.hybridRecoveryPct);
  const bonusAmt = n(c.hybridBonusAmount);
  const bonusMin = n(c.hybridBonusMinPct);

  const fromSales    = i.netSales * (sRate / 100);
  const fromRecovery = i.recovery * (rRate / 100);
  const ach = achievementPct(i);
  const earnedBonus  = i.target > 0 && ach >= bonusMin ? bonusAmt : 0;

  const amount = fromSales + fromRecovery + earnedBonus;
  return {
    amount,
    model: "HYBRID",
    parts: [
      { label: `${pct(sRate)} of net sales (${money(i.netSales)}) — paid on dispatch`,     value: fromSales },
      { label: `${pct(rRate)} of recovery (${money(i.recovery)}) — paid when shop pays`, value: fromRecovery },
      ...(i.target > 0
        ? [{ label: ach >= bonusMin
              ? `Achievement bonus (≥ ${pct(bonusMin)} → +${money(bonusAmt)})`
              : `Achievement bonus not earned (${pct(ach)} < ${pct(bonusMin)})`,
            value: earnedBonus }]
        : []),
    ],
  };
}

function money(v: number): string {
  return `Rs ${v.toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}

export const COMMISSION_MODEL_LABEL: Record<CommissionModel, string> = {
  FLAT:   "Flat",
  TIERED: "Tiered",
  HYBRID: "Hybrid",
};

export const COMMISSION_MODEL_DESC: Record<CommissionModel, string> = {
  FLAT:   "Simple flat % of net sales. Easiest to understand.",
  TIERED: "Higher % the more they beat their target. Motivates over-achievement.",
  HYBRID: "Split: % on dispatch + % on recovery + bonus at target. Best for credit-heavy distribution.",
};

"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import type { CommissionModel } from "@prisma/client";
import { COMMISSION_MODEL_DESC, COMMISSION_MODEL_LABEL } from "@/lib/commission";
import { updateCommissionConfigAction, type CommissionConfigState } from "./actions";

type Defaults = {
  activeModel:       CommissionModel;
  flatPct:           number;
  tier1MinPct:       number;
  tier1Pct:          number;
  tier2MinPct:       number;
  tier2Pct:          number;
  tier3MinPct:       number;
  tier3Pct:          number;
  hybridSalesPct:    number;
  hybridRecoveryPct: number;
  hybridBonusAmount: number;
  hybridBonusMinPct: number;
};

const MODELS: CommissionModel[] = ["FLAT", "TIERED", "HYBRID"];

export function CommissionConfigForm({ defaults }: { defaults: Defaults }) {
  const [state, formAction] = useActionState<CommissionConfigState, FormData>(
    updateCommissionConfigAction, {},
  );
  const fe = state.fieldErrors ?? {};
  const [model, setModel] = useState<CommissionModel>(defaults.activeModel);

  return (
    <form action={formAction} className="space-y-6">
      {/* Active model picker */}
      <section className="bg-white rounded-2xl border border-stone-200 p-5">
        <h2 className="text-sm font-semibold text-stone-900 mb-1">Active model</h2>
        <p className="text-xs text-stone-500 mb-3">Which formula to use right now. You can switch any time.</p>
        <div className="grid sm:grid-cols-3 gap-2">
          {MODELS.map((m) => (
            <label key={m}
                   className={`text-left px-3 py-3 rounded-lg border cursor-pointer transition
                     ${model === m ? "bg-brand-50 border-brand-500 ring-2 ring-brand-400"
                                    : "bg-white border-stone-300 hover:border-stone-400"}`}>
              <input type="radio" name="activeModel" value={m} className="sr-only"
                     defaultChecked={defaults.activeModel === m}
                     onChange={() => setModel(m)} />
              <div className="text-sm font-semibold text-stone-900">{COMMISSION_MODEL_LABEL[m]}</div>
              <div className="text-[11px] text-stone-500 leading-snug mt-0.5">{COMMISSION_MODEL_DESC[m]}</div>
            </label>
          ))}
        </div>
      </section>

      {/* Flat config (always visible — easy to edit even when not active) */}
      <ModelSection title="Flat model" active={model === "FLAT"}>
        <PctField label="Flat % of net sales" name="flatPct" defaultValue={defaults.flatPct} error={fe.flatPct} />
      </ModelSection>

      {/* Tiered config */}
      <ModelSection title="Tiered model" active={model === "TIERED"} hint="Bracket = % of net sales when achievement vs target reaches each threshold.">
        <div className="grid sm:grid-cols-2 gap-4">
          <PctField label="Tier 1 starts at (% of target)" name="tier1MinPct" defaultValue={defaults.tier1MinPct} error={fe.tier1MinPct} />
          <PctField label="Tier 1 rate (% of net sales)"   name="tier1Pct"    defaultValue={defaults.tier1Pct}    error={fe.tier1Pct} />
          <PctField label="Tier 2 starts at (% of target)" name="tier2MinPct" defaultValue={defaults.tier2MinPct} error={fe.tier2MinPct} />
          <PctField label="Tier 2 rate (% of net sales)"   name="tier2Pct"    defaultValue={defaults.tier2Pct}    error={fe.tier2Pct} />
          <PctField label="Tier 3 starts at (% of target)" name="tier3MinPct" defaultValue={defaults.tier3MinPct} error={fe.tier3MinPct} />
          <PctField label="Tier 3 rate (% of net sales)"   name="tier3Pct"    defaultValue={defaults.tier3Pct}    error={fe.tier3Pct} />
        </div>
        <p className="text-[11px] text-stone-400 mt-3">
          Achievement below Tier 1 threshold → no commission.
        </p>
      </ModelSection>

      {/* Hybrid config */}
      <ModelSection title="Hybrid model" active={model === "HYBRID"} hint="Standard split for credit-heavy distribution.">
        <div className="grid sm:grid-cols-2 gap-4">
          <PctField label="% of net sales (on dispatch)"     name="hybridSalesPct"    defaultValue={defaults.hybridSalesPct}    error={fe.hybridSalesPct} />
          <PctField label="% of recovery (on collection)"   name="hybridRecoveryPct" defaultValue={defaults.hybridRecoveryPct} error={fe.hybridRecoveryPct} />
          <RsField  label="Achievement bonus (Rs)"           name="hybridBonusAmount" defaultValue={defaults.hybridBonusAmount} error={fe.hybridBonusAmount} />
          <PctField label="Bonus earned at (% of target)"   name="hybridBonusMinPct" defaultValue={defaults.hybridBonusMinPct} error={fe.hybridBonusMinPct} />
        </div>
      </ModelSection>

      {state.error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      )}
      {state.ok && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-sm text-emerald-800">
          ✓ {state.ok}
        </div>
      )}

      <div className="flex items-center gap-3">
        <SubmitBtn />
        <a href="/salesmen" className="text-sm text-stone-500 hover:text-stone-800">View leaderboard →</a>
      </div>
    </form>
  );
}

// ── helpers ─────────────────────────────────

function ModelSection({
  title, active, hint, children,
}: { title: string; active: boolean; hint?: string; children: React.ReactNode }) {
  return (
    <section className={`bg-white rounded-2xl border p-5 transition
                         ${active ? "border-brand-500 ring-1 ring-brand-300" : "border-stone-200"}`}>
      <header className="flex items-baseline justify-between mb-3">
        <h2 className="text-sm font-semibold text-stone-900">
          {title}
          {active && <span className="ml-2 text-[10px] uppercase tracking-wide bg-brand-100 text-brand-800 px-1.5 py-0.5 rounded">active</span>}
        </h2>
        {hint && <span className="text-xs text-stone-500">{hint}</span>}
      </header>
      {children}
    </section>
  );
}

function PctField({ label, name, defaultValue, error }: { label: string; name: string; defaultValue: number; error?: string }) {
  return (
    <label className="block">
      <span className="block text-xs text-stone-600 mb-1">{label}</span>
      <div className="relative">
        <input
          name={name} type="number" step="0.01" min={0} required
          defaultValue={defaultValue}
          className={`w-full rounded-lg border bg-white pl-3 pr-8 py-2 text-sm font-mono focus:outline-none focus:ring-2 transition
            ${error ? "border-red-300 focus:border-red-500 focus:ring-red-400"
                   : "border-stone-300 focus:border-brand-500 focus:ring-brand-400"}`}
        />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-stone-400">%</span>
      </div>
      {error && <span className="block text-xs text-red-600 mt-1">{error}</span>}
    </label>
  );
}

function RsField({ label, name, defaultValue, error }: { label: string; name: string; defaultValue: number; error?: string }) {
  return (
    <label className="block">
      <span className="block text-xs text-stone-600 mb-1">{label}</span>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-stone-400">Rs</span>
        <input
          name={name} type="number" step="0.01" min={0} required
          defaultValue={defaultValue}
          className={`w-full rounded-lg border bg-white pl-9 pr-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 transition
            ${error ? "border-red-300 focus:border-red-500 focus:ring-red-400"
                   : "border-stone-300 focus:border-brand-500 focus:ring-brand-400"}`}
        />
      </div>
      {error && <span className="block text-xs text-red-600 mt-1">{error}</span>}
    </label>
  );
}

function SubmitBtn() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending}
            className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white shadow-sm
                       hover:bg-brand-700 disabled:opacity-60 disabled:cursor-not-allowed transition">
      {pending ? "Saving…" : "Save commission config"}
    </button>
  );
}

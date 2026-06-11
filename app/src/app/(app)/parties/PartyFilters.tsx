"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

export function PartyFilters({
  routes,
  initial,
}: {
  routes: string[];
  initial: { q: string; type: string; route: string; inactive: boolean };
}) {
  const router = useRouter();
  const sp = useSearchParams();
  const [pending, startTransition] = useTransition();

  function update(patch: Record<string, string | null>) {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") next.delete(k);
      else                         next.set(k, v);
    }
    startTransition(() => router.push(`/parties?${next.toString()}`));
  }

  const typeBtn = (val: string, label: string) => {
    const active = (initial.type || "") === val;
    return (
      <button
        type="button"
        onClick={() => update({ type: val || null })}
        className={`px-3 py-1.5 text-xs font-semibold uppercase tracking-wide rounded-lg transition
          ${active ? "bg-brand-800 text-white" : "bg-white text-stone-600 border border-stone-200 hover:border-stone-300"}`}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
      <div className="flex gap-2">
        {typeBtn("",          "All")}
        {typeBtn("WHOLESALE", "Wholesale")}
        {typeBtn("RETAIL",    "Retail")}
      </div>

      <select
        defaultValue={initial.route}
        onChange={(e) => update({ route: e.target.value || null })}
        className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm
                   focus:outline-none focus:ring-2 focus:ring-brand-500"
      >
        <option value="">All routes</option>
        {routes.map((r) => <option key={r} value={r}>{r}</option>)}
      </select>

      <input
        defaultValue={initial.q}
        placeholder="Search name or phone…"
        onKeyDown={(e) => { if (e.key === "Enter") update({ q: (e.target as HTMLInputElement).value || null }); }}
        onBlur={(e)    => { if (e.target.value !== initial.q) update({ q: e.target.value || null }); }}
        className="flex-1 lg:max-w-xs rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm
                   focus:outline-none focus:ring-2 focus:ring-brand-500"
      />

      <label className="flex items-center gap-2 text-xs text-stone-600 select-none">
        <input
          type="checkbox"
          defaultChecked={initial.inactive}
          onChange={(e) => update({ inactive: e.target.checked ? "1" : null })}
          className="rounded border-stone-300 text-brand-700 focus:ring-brand-500"
        />
        Show inactive
      </label>

      {pending && <span className="text-xs text-stone-400">Updating…</span>}
    </div>
  );
}

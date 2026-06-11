"use client";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-1.5 rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white
                 hover:bg-brand-700 transition shadow-sm"
    >
      🖨 Print / Save as PDF
    </button>
  );
}

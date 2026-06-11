"use client";

import { useActionState, useState } from "react";
import { emailSsrAction, type EmailSsrState } from "./actions";

/**
 * Email-the-SSR button. Lives next to the Print button on the SSR page.
 * Shows a small popover with a recipient override (defaults to the
 * manufacturer's email on file) and a Send button. Disabled while sending.
 */
export function EmailButton(props: {
  manufacturerId: string;
  manufacturerName: string;
  manufacturerEmail: string | null;
  from: string;             // yyyy-mm-dd
  to:   string;
  rateType:  string;
  sortBy:    string;
  zeroSales: string;
  freeGoods: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<EmailSsrState, FormData>(
    emailSsrAction,
    {},
  );

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700
                   hover:bg-stone-50 transition"
      >
        📧 Email to Manufacturer
      </button>

      {open && (
        <div
          className="absolute right-0 z-30 mt-2 w-80 rounded-xl border border-stone-200 bg-white p-4 shadow-lg"
        >
          <div className="text-sm font-semibold text-stone-900 mb-1">
            Email SSR to {props.manufacturerName}
          </div>
          <p className="text-[11px] text-stone-500 mb-3">
            The current report (with the filters you have on screen) will be rendered as a PDF
            and emailed.
          </p>

          <form action={formAction} className="space-y-2">
            <input type="hidden" name="manufacturerId" value={props.manufacturerId} />
            <input type="hidden" name="from"      value={props.from} />
            <input type="hidden" name="to"        value={props.to} />
            <input type="hidden" name="rateType"  value={props.rateType} />
            <input type="hidden" name="sortBy"    value={props.sortBy} />
            <input type="hidden" name="zeroSales" value={props.zeroSales} />
            <input type="hidden" name="freeGoods" value={props.freeGoods} />

            <label className="block">
              <span className="text-[11px] uppercase tracking-wide text-stone-500 font-semibold">
                Recipient
              </span>
              <input
                type="email"
                name="recipient"
                defaultValue={props.manufacturerEmail ?? ""}
                placeholder={props.manufacturerEmail ? "" : "name@company.com"}
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm
                           focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
              />
              {!props.manufacturerEmail && (
                <span className="block mt-1 text-[10px] text-amber-700">
                  No email on file for this manufacturer — type one above, or add it on the Manufacturers page.
                </span>
              )}
            </label>

            {state.error && (
              <div className="rounded-md bg-red-50 border border-red-200 px-2 py-1.5 text-[11px] text-red-700">
                {state.error}
              </div>
            )}
            {state.ok && (
              <div className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-1.5 text-[11px] text-emerald-800">
                ✓ {state.ok}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-xs font-semibold text-stone-500 hover:text-stone-800 px-2 py-1"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={pending}
                className="rounded-lg bg-brand-800 px-3 py-1.5 text-xs font-semibold text-white
                           hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {pending ? "Sending…" : "Send"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

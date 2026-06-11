"use client";

import { useEffect, useRef, useState } from "react";
import type { UserRole } from "@prisma/client";
import { ROLE_LABEL } from "@/lib/auth-shared";

/**
 * Topbar "Acting as: X ▾" dropdown for multi-role users.
 *
 * Each role option is its own <form> so we can submit a Server Action with the
 * chosen role as a hidden input. The action re-signs the JWT and redirects.
 */
export function RoleSwitcher({
  activeRole,
  roles,
  action,
}: {
  activeRole: UserRole;
  roles: UserRole[];
  action: (formData: FormData) => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("click", onClick);
    return () => window.removeEventListener("click", onClick);
  }, [open]);

  return (
    <div ref={wrapRef} className="relative inline-block mt-0.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide
                   px-1.5 py-0.5 rounded bg-brand-100 text-brand-800 hover:bg-brand-200 transition"
      >
        Acting as: {ROLE_LABEL[activeRole]}
        <span aria-hidden className="text-stone-500">▾</span>
      </button>

      {open && (
        <div
          className="absolute right-0 mt-1.5 w-48 rounded-lg border border-stone-200 bg-white
                     shadow-lg z-50 overflow-hidden text-left"
        >
          <div className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wide
                          text-stone-400 border-b border-stone-100">
            Switch role
          </div>
          {roles.map((r) => (
            <form key={r} action={action}>
              <input type="hidden" name="role" value={r} />
              <button
                type="submit"
                className={`w-full text-left text-sm px-3 py-2 hover:bg-stone-50
                            ${r === activeRole ? "bg-brand-50 text-brand-800 font-medium" : "text-stone-700"}`}
              >
                {ROLE_LABEL[r]}
                {r === activeRole && (
                  <span className="ml-2 text-[10px] uppercase tracking-wide text-brand-600">current</span>
                )}
              </button>
            </form>
          ))}
        </div>
      )}
    </div>
  );
}

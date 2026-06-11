"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * Wraps the sidebar content in a mobile-only off-canvas drawer.
 *
 * Behaviour:
 * - Desktop (md+):           drawer is hidden; the regular <Sidebar> below md:flex
 *                            handles desktop. This wrapper only renders the
 *                            mobile-specific chrome (hamburger button + overlay).
 * - Mobile (below md):       hamburger in the top bar opens an overlay panel
 *                            sliding in from the left, containing the same
 *                            sidebar content.
 * - Auto-closes on route change so navigation feels right.
 * - Auto-closes on Escape.
 */
export function MobileSidebar({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  // Close on route change
  useEffect(() => { setOpen(false); }, [pathname]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Lock body scroll while drawer is open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  return (
    <>
      {/* Hamburger — visible only below md */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="md:hidden inline-flex items-center justify-center h-9 w-9 rounded-lg
                   text-stone-600 hover:bg-stone-100 transition"
        aria-label="Open navigation"
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M3 5h14M3 10h14M3 15h14" strokeLinecap="round" />
        </svg>
      </button>

      {/* Backdrop + Drawer (mobile only) */}
      {open && (
        <div className="md:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
          {/* Backdrop */}
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-stone-900/50"
          />

          {/* Panel */}
          <div className="relative w-64 max-w-[80vw] h-full bg-brand-900 text-brand-100
                          shadow-2xl flex flex-col animate-[slideIn_0.18s_ease-out]">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="absolute top-3 right-3 h-8 w-8 rounded-md text-brand-200 hover:text-white hover:bg-brand-800
                         transition flex items-center justify-center"
              aria-label="Close"
            >
              ✕
            </button>
            {children}
          </div>

          <style>{`
            @keyframes slideIn {
              from { transform: translateX(-100%); }
              to   { transform: translateX(0); }
            }
          `}</style>
        </div>
      )}
    </>
  );
}

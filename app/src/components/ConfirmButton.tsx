"use client";

import type { ReactNode } from "react";

/**
 * Submit button that asks for confirmation before submitting its parent <form>.
 * Pure native `window.confirm()` for now — no modal lib, no extra deps.
 * Drop-in replacement for a plain <button type="submit">.
 *
 * If user cancels, the form submit is prevented (server action does not fire).
 */
export function ConfirmButton({
  message,
  className,
  children,
}: {
  message: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}

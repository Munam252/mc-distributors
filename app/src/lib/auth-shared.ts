// Auth constants safe to import from BOTH edge (proxy.ts) and Node (lib/auth.ts).
// Must NOT depend on next/headers, prisma, or any Node-only API.

export const SESSION_COOKIE = "mc_session";

export type UserRoleLite = "ADMIN" | "SALESMAN" | "ACCOUNTANT" | "WAREHOUSE";

/**
 * Where to send the user immediately after login when they have exactly one role,
 * or after they pick a role on /select-role.
 */
export function landingPathForRoleLite(role: UserRoleLite | string | undefined): string {
  switch (role) {
    case "ADMIN":      return "/dashboard";
    case "SALESMAN":   return "/my-orders";
    case "ACCOUNTANT": return "/recovery";
    case "WAREHOUSE":  return "/inventory";
    default:           return "/dashboard";
  }
}

/**
 * Human-readable role label, used in the UI.
 */
export const ROLE_LABEL: Record<UserRoleLite, string> = {
  ADMIN:      "Admin",
  SALESMAN:   "Salesman",
  ACCOUNTANT: "Accountant",
  WAREHOUSE:  "Warehouse",
};

/**
 * Description shown on the /select-role chooser cards.
 */
export const ROLE_DESCRIPTION: Record<UserRoleLite, string> = {
  ADMIN:      "Full access to dashboard, parties, sales, inventory, reports, salesmen and settings.",
  SALESMAN:   "Your booked orders, route plan, and personal performance.",
  ACCOUNTANT: "Recovery, sales channels, parties and the four core reports.",
  WAREHOUSE:  "Batch-wise inventory, expiry tracking, incoming orders.",
};

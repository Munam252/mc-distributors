import Link from "next/link";
import type { UserRole } from "@prisma/client";
import { logoutAction } from "@/app/login/actions";
import { switchRoleAction } from "./actions";
import { ROLE_LABEL } from "@/lib/auth-shared";
import { RoleSwitcher } from "./RoleSwitcher";
import { MobileSidebar } from "./MobileSidebar";
import { SidebarContent } from "./Sidebar";

const roleBadgeStyles: Record<UserRole, string> = {
  ADMIN:      "bg-brand-100 text-brand-800",
  SALESMAN:   "bg-amber-100  text-amber-800",
  ACCOUNTANT: "bg-sky-100    text-sky-800",
  WAREHOUSE:  "bg-violet-100 text-violet-800",
};

export function Topbar({
  name,
  activeRole,
  allRoles,
}: {
  name: string;
  activeRole: UserRole;
  allRoles: UserRole[];
}) {
  const multi = allRoles.length > 1;

  return (
    <header className="h-16 px-4 sm:px-6 lg:px-8 border-b border-stone-200 bg-white
                       flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <MobileSidebar>
          <SidebarContent activeRole={activeRole} />
        </MobileSidebar>
        {/* Compact brand label visible only on mobile (sidebar is hidden there) */}
        <div className="md:hidden flex items-center gap-1.5 min-w-0">
          <div className="h-7 w-7 rounded-md bg-brand-800 grid place-items-center shrink-0">
            <span className="text-[10px] font-bold text-white tracking-tight">M&C</span>
          </div>
          <div className="text-sm font-semibold text-stone-900 truncate">M&amp;C Distributors</div>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="text-right leading-tight">
          <Link href="/account"
                className="text-sm font-medium text-stone-900 hover:text-brand-700 transition"
                title="My account">
            {name}
          </Link>
          {multi ? (
            <RoleSwitcher
              activeRole={activeRole}
              roles={allRoles}
              action={switchRoleAction}
            />
          ) : (
            <span className={`inline-block mt-0.5 text-[10px] font-semibold uppercase tracking-wide
                              px-1.5 py-0.5 rounded ${roleBadgeStyles[activeRole]}`}>
              {ROLE_LABEL[activeRole]}
            </span>
          )}
        </div>
        <Link href="/account"
              title="My account"
              className="h-9 w-9 rounded-full bg-brand-800 text-white
                         grid place-items-center text-sm font-semibold
                         hover:bg-brand-700 transition">
          {name.charAt(0).toUpperCase()}
        </Link>
        <form action={logoutAction}>
          <button
            type="submit"
            className="text-sm font-medium text-stone-600 hover:text-brand-800
                       hover:bg-stone-100 px-3 py-1.5 rounded-lg transition"
          >
            Sign out
          </button>
        </form>
      </div>
    </header>
  );
}

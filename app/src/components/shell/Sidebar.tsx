import Link from "next/link";
import type { UserRole } from "@prisma/client";

/**
 * Role-filtered sidebar.
 * `built: false` items show as disabled "soon" labels — keeps the IA visible
 * to the client demo without producing 404s.
 *
 * Exports:
 *   - <Sidebar />        — desktop only (hidden md:flex)
 *   - <SidebarContent /> — the inner brand+nav, reused inside the mobile drawer
 */

type NavItem = {
  href: string;
  label: string;
  roles: UserRole[];
  built?: boolean;
};

const NAV: NavItem[] = [
  { href: "/dashboard",  label: "Dashboard",   roles: ["ADMIN", "ACCOUNTANT"],              built: true  },
  { href: "/parties",       label: "Parties",       roles: ["ADMIN", "ACCOUNTANT"],              built: true  },
  { href: "/manufacturers", label: "Manufacturers", roles: ["ADMIN", "WAREHOUSE", "ACCOUNTANT"], built: true  },
  { href: "/products",      label: "Products",      roles: ["ADMIN", "WAREHOUSE", "ACCOUNTANT"], built: true  },
  { href: "/inventory",  label: "Inventory",   roles: ["ADMIN", "WAREHOUSE", "ACCOUNTANT"], built: true  },
  { href: "/sales",      label: "Sales",       roles: ["ADMIN", "ACCOUNTANT"],              built: true  },
  { href: "/recovery",   label: "Recovery",    roles: ["ADMIN", "ACCOUNTANT"],              built: true  },
  { href: "/orders",     label: "Orders",      roles: ["ADMIN", "ACCOUNTANT", "WAREHOUSE"], built: true  },
  { href: "/my-orders",  label: "My Orders",   roles: ["SALESMAN"],                         built: true  },
  { href: "/reports",    label: "Reports",     roles: ["ADMIN", "ACCOUNTANT"],              built: true  },
  { href: "/salesmen",   label: "Salesmen",    roles: ["ADMIN"],                            built: true  },
  { href: "/settings",   label: "Settings",    roles: ["ADMIN"],                            built: true  },
];

export function SidebarContent({ activeRole }: { activeRole: UserRole }) {
  const items = NAV.filter((n) => n.roles.includes(activeRole));

  return (
    <>
      <div className="h-16 px-5 flex items-center border-b border-brand-800 shrink-0">
        <div className="h-9 w-9 rounded-lg bg-white/10 ring-1 ring-white/20
                        flex items-center justify-center mr-3">
          <span className="text-sm font-bold text-white tracking-tight">M&C</span>
        </div>
        <div>
          <div className="text-white text-sm font-semibold leading-tight">M&C Distributors</div>
          <div className="text-[11px] text-brand-300 leading-tight">Management system</div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {items.map((item) => item.built ? (
          <Link
            key={item.href}
            href={item.href}
            className="block rounded-lg px-3 py-2 text-sm font-medium
                       text-brand-100 hover:text-white hover:bg-brand-800 transition"
          >
            {item.label}
          </Link>
        ) : (
          <div
            key={item.href}
            className="flex items-center justify-between rounded-lg px-3 py-2 text-sm
                       text-brand-300/60 cursor-not-allowed select-none"
            title="Coming in a later module"
          >
            <span>{item.label}</span>
            <span className="text-[9px] uppercase tracking-wide bg-brand-800/60 px-1.5 py-0.5 rounded">
              soon
            </span>
          </div>
        ))}
      </nav>

      <div className="px-5 py-3 text-[11px] text-brand-400 border-t border-brand-800 shrink-0">
        v0.1.0 · Phase 1 MVP
      </div>
    </>
  );
}

export function Sidebar({ activeRole }: { activeRole: UserRole }) {
  return (
    <aside className="hidden md:flex w-60 shrink-0 flex-col bg-brand-900 text-brand-100">
      <SidebarContent activeRole={activeRole} />
    </aside>
  );
}

import { requireUser } from "@/lib/auth";
import { Sidebar } from "@/components/shell/Sidebar";
import { Topbar } from "@/components/shell/Topbar";

export default async function AppLayout({
  children,
}: { children: React.ReactNode }) {
  const me = await requireUser();

  return (
    <div className="flex min-h-screen">
      <Sidebar activeRole={me.activeRole} />
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar name={me.name} activeRole={me.activeRole} allRoles={me.roles} />
        <main className="flex-1 p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

import { redirect } from "next/navigation";
import { getCurrentUser, getPending, landingPathForRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Index() {
  const me = await getCurrentUser();
  if (me) redirect(landingPathForRole(me.activeRole));

  const pending = await getPending();
  if (pending) redirect("/select-role");

  redirect("/login");
}

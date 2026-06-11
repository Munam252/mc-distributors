import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

// The single-order dispatch path is now a thin redirect into the unified
// multi-order route (?orders=...). Keeps existing links from the order detail
// page working.
export default async function SingleDispatchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("ADMIN", "WAREHOUSE");
  const { id } = await params;
  redirect(`/orders/dispatch?orders=${id}`);
}

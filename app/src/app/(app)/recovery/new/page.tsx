import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NewPaymentForm } from "./NewPaymentForm";

export const dynamic = "force-dynamic";

export default async function NewPaymentPage() {
  await requireRole("ADMIN", "ACCOUNTANT");

  // Sort by balance desc so parties with outstanding amounts surface first.
  const parties = await prisma.party.findMany({
    where: { active: true },
    select: { id: true, name: true, type: true, phone: true, route: true, balance: true },
    orderBy: [{ balance: "desc" }, { name: "asc" }],
  });

  const partiesLite = parties.map((p) => ({
    id: p.id, name: p.name, type: p.type, phone: p.phone, route: p.route,
    balance: Number(p.balance),
  }));

  return (
    <div className="max-w-4xl mx-auto">
      <nav className="text-sm text-stone-500 mb-2">
        <Link href="/recovery" className="hover:text-brand-700">Recovery</Link>
        <span className="mx-2">/</span>
        <span className="text-stone-700">Record payment</span>
      </nav>
      <h1 className="text-2xl font-semibold text-stone-900 mb-1">Record payment</h1>
      <p className="text-sm text-stone-500 mb-6">Capture cash, online or cheque payment received from a party.</p>

      <NewPaymentForm parties={partiesLite} />
    </div>
  );
}

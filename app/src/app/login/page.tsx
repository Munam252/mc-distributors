import { redirect } from "next/navigation";
import { getCurrentUser, landingPathForRole } from "@/lib/auth";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic"; // depends on cookies

export default async function LoginPage() {
  // If already logged in, skip the form and go to the role landing page.
  const me = await getCurrentUser();
  if (me) redirect(landingPathForRole(me.activeRole));

  return (
    <main className="min-h-screen grid place-items-center px-4
                     bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700">
      <div className="w-full max-w-md">
        {/* Brand header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center h-14 w-14 rounded-2xl
                          bg-white/10 backdrop-blur ring-1 ring-white/20 mb-4">
            <span className="text-2xl font-bold text-white tracking-tight">M&C</span>
          </div>
          <h1 className="text-2xl font-semibold text-white">M&C Distributors</h1>
          <p className="text-sm text-brand-100 mt-1">Management system</p>
        </div>

        {/* Card */}
        <div className="bg-white rounded-2xl shadow-2xl p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-stone-900 mb-1">Sign in to your account</h2>
          <p className="text-sm text-stone-500 mb-6">Use the email and password provided by your admin.</p>
          <LoginForm />
        </div>

        {/* Dev hint — remove in production */}
        <details className="mt-6 text-xs text-brand-100/80">
          <summary className="cursor-pointer select-none hover:text-white transition">
            Demo logins (dev only)
          </summary>
          <ul className="mt-2 space-y-1 font-mono">
            <li>admin@mcdistributors.com / admin123  <span className="opacity-60">(Admin + Accountant — chooser)</span></li>
            <li>asad@mcdistributors.com / asad123  <span className="opacity-60">(Salesman + Accountant — chooser)</span></li>
            <li>bilal@mcdistributors.com / bilal123  <span className="opacity-60">(Salesman only)</span></li>
            <li>faisal@mcdistributors.com / faisal123  <span className="opacity-60">(Accountant only)</span></li>
            <li>imran@mcdistributors.com / imran123  <span className="opacity-60">(Warehouse only)</span></li>
          </ul>
        </details>
      </div>
    </main>
  );
}

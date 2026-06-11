import { redirect } from "next/navigation";
import { getCurrentUser, getPending, landingPathForRole } from "@/lib/auth";
import { ROLE_DESCRIPTION, ROLE_LABEL } from "@/lib/auth-shared";
import { chooseRoleAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function SelectRolePage() {
  // If already fully logged in, skip the chooser.
  const me = await getCurrentUser();
  if (me) redirect(landingPathForRole(me.activeRole));

  // Must have a pending session — otherwise back to login.
  const pending = await getPending();
  if (!pending) redirect("/login");

  return (
    <main className="min-h-screen px-4 py-12
                     bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700">
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center h-14 w-14 rounded-2xl
                          bg-white/10 backdrop-blur ring-1 ring-white/20 mb-4">
            <span className="text-2xl font-bold text-white tracking-tight">M&C</span>
          </div>
          <h1 className="text-2xl font-semibold text-white">Welcome, {pending.name}</h1>
          <p className="text-sm text-brand-100 mt-1">
            You hold multiple roles. Which one do you want to use right now?
          </p>
          <p className="text-xs text-brand-200/80 mt-1">
            You can switch later from the top bar.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          {pending.roles.map((role) => (
            <form key={role} action={chooseRoleAction}>
              <input type="hidden" name="role" value={role} />
              <button
                type="submit"
                className="w-full text-left bg-white rounded-2xl shadow-xl p-5 group
                           hover:shadow-2xl hover:-translate-y-0.5 transition
                           ring-1 ring-stone-200 hover:ring-brand-400"
              >
                <div className="flex items-center justify-between">
                  <span className="text-lg font-semibold text-stone-900">
                    {ROLE_LABEL[role]}
                  </span>
                  <span className="text-xs font-mono text-stone-400 group-hover:text-brand-700">
                    {role}
                  </span>
                </div>
                <p className="text-sm text-stone-500 mt-2 leading-snug">
                  {ROLE_DESCRIPTION[role]}
                </p>
              </button>
            </form>
          ))}
        </div>
      </div>
    </main>
  );
}
